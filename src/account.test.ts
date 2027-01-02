import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { configFrom } from '#config'
import { ConfigError } from '#errors/config-error'
import { today } from '#markdown'
import type { Client } from '#test/client'
import {
  COMPANY,
  CONFIRMED_ID,
  EDS_PASSWORD,
  EDS_USER,
  FAULT_ID,
  OUTAGE_ID,
  UNKNOWN_ID,
  UPLOADED_ID,
} from '#test/fake-eds'
import { closeWorlds, quick, signedIn, TEST_PACE_MS, world } from '#test/world'
import { VERSION } from '#version'

afterEach(closeWorlds)

const ACCOUNT_TOOLS = [
  'vmi_eds_upload_gpm313',
  'vmi_eds_upload_fr0608',
  'vmi_eds_upload_fr0600',
  'vmi_eds_status',
]

const ACCOUNT = {
  VMI_EDS_USER: EDS_USER,
  VMI_EDS_PASSWORD: EDS_PASSWORD,
  VMI_EDS_COMPANY_CODE: COMPANY,
}

const GPM313 = {
  year: 2026,
  month: 10,
  name: 'UAB Pavyzdys',
  employmentPayouts: 1038,
  employmentTaxAfter15th: 207.6,
}

const SOURCE = `_Source: Valstybinė mokesčių inspekcija, EDS web service (deklaravimas.vmi.lt), the company's own account, read ${today()}._`

async function toolNames(client: Client): Promise<string[]> {
  const answer = await client.request('tools/list', {})
  return (answer.result as { tools: { name: string }[] }).tools.map((tool) => tool.name)
}

test('the account tools are listed with an EDS account and without one', async () => {
  for (const made of [await quick(), await signedIn()]) {
    const names = await toolNames(made.client)
    assert.deepEqual(
      names.filter((name) => ACCOUNT_TOOLS.includes(name)),
      ACCOUNT_TOOLS,
    )
  }
})

test('without an EDS account each account tool answers how to turn the web service on, asking VMI nothing', async () => {
  const { client, eds } = await quick()
  for (const [name, args] of [
    ['vmi_eds_upload_gpm313', GPM313],
    ['vmi_eds_upload_fr0608', {}],
    ['vmi_eds_upload_fr0600', {}],
    ['vmi_eds_status', { id: UPLOADED_ID }],
  ] as const) {
    const answer = await client.call(name, args)
    assert.equal(answer.isError, true, name)
    assert.match(
      answer.text,
      /no EDS account: VMI_EDS_USER, VMI_EDS_PASSWORD and VMI_EDS_COMPANY_CODE are not set/,
      name,
    )
    assert.match(answer.text, /deklaravimas\.vmi\.lt/)
    assert.match(answer.text, /Nustatymai → Mano duomenys/)
    assert.match(answer.text, /žiniatinklio paslauga/)
    assert.match(answer.text, /never in a chat/)
  }
  assert.equal(eds.envelopes.length, 0)
})

test('some of the account variables without the rest stop the server at start', () => {
  for (const env of [
    { VMI_EDS_USER: EDS_USER },
    { VMI_EDS_PASSWORD: EDS_PASSWORD },
    { VMI_EDS_USER: EDS_USER, VMI_EDS_PASSWORD: EDS_PASSWORD },
    { VMI_EDS_COMPANY_CODE: COMPANY },
  ]) {
    assert.throws(() => configFrom(env), ConfigError)
    assert.throws(
      () => configFrom(env),
      /VMI_EDS_USER, VMI_EDS_PASSWORD and VMI_EDS_COMPANY_CODE go together/,
    )
  }
})

test('a company code that is no 9-digit code, or a password longer than VMI takes, stops the server at start', () => {
  for (const code of ['30000000', '3000000000', 'LT300000000', '030000000']) {
    assert.throws(() => configFrom({ ...ACCOUNT, VMI_EDS_COMPANY_CODE: code }), /9-digit code/)
  }
  assert.throws(() => configFrom({ ...ACCOUNT, VMI_EDS_PASSWORD: 'x'.repeat(26) }), /at most 25/)
})

test('the password is never in the message that stops the server', () => {
  assert.throws(
    () => configFrom({ VMI_EDS_PASSWORD: EDS_PASSWORD }),
    (error: Error) => !error.message.includes(EDS_PASSWORD),
  )
})

test('every call is SOAP 1.2 to the web service, its parts in the WSDL order, the account in its parts', async () => {
  const { client, eds } = await signedIn()
  await client.call('vmi_eds_upload_gpm313', GPM313)
  await client.call('vmi_eds_status', { id: UPLOADED_ID })
  assert.equal(
    eds.contentTypes[0],
    'application/soap+xml; charset=utf-8; action="http://vmi.lt/EDSUploadFile.wsdl/SubmitFile"',
  )
  assert.equal(
    eds.contentTypes[1],
    'application/soap+xml; charset=utf-8; action="http://vmi.lt/EDSUploadFile.wsdl/CheckFileState"',
  )
  const [upload = '', check = ''] = eds.envelopes
  assert.match(
    upload,
    /^<\?xml version="1\.0" encoding="utf-8"\?><soap12:Envelope xmlns:soap12="http:\/\/www\.w3\.org\/2003\/05\/soap-envelope"><soap12:Body><SubmitFile xmlns="http:\/\/vmi\.lt\/EDSUploadFile\.wsdl"><File>[A-Za-z0-9+/=]+<\/File>/,
  )
  assert.ok(
    upload.endsWith(
      '<FileName>GPM313 2026-10.ffdata</FileName><FileDescription>GPM313 2026-10</FileDescription>' +
        `<AppName>lietuva-mcp-vmi ${VERSION}</AppName><UserName>${EDS_USER}</UserName>` +
        `<Password>${EDS_PASSWORD}</Password><PersonCode>${COMPANY}</PersonCode>` +
        '</SubmitFile></soap12:Body></soap12:Envelope>',
    ),
    upload,
  )
  assert.ok(
    check.endsWith(
      `<CheckFileState xmlns="http://vmi.lt/EDSUploadFile.wsdl"><FileId>${UPLOADED_ID}</FileId>` +
        `<AppName>lietuva-mcp-vmi ${VERSION}</AppName><UserName>${EDS_USER}</UserName>` +
        `<Password>${EDS_PASSWORD}</Password></CheckFileState></soap12:Body></soap12:Envelope>`,
    ),
    check,
  )
})

test('the file goes as base64 of the FFData, UTF-8, as the specification asks', async () => {
  const { client, eds } = await signedIn()
  await client.call('vmi_eds_upload_gpm313', { ...GPM313, name: 'UAB Žąsų ūkis' })
  const encoded = /<File>([^<]+)<\/File>/.exec(eds.envelopes[0] ?? '')?.[1] ?? ''
  assert.equal(Buffer.from(encoded, 'base64').toString('utf8'), eds.uploads[0])
  assert.match(eds.uploads[0] ?? '', /<Field Name="B_MM_Pavadinimas">UAB ŽĄSŲ ŪKIS<\/Field>/)
})

test('a wrong password is said once with what to do, and no further call reaches VMI', async () => {
  const { client, eds } = await world(TEST_PACE_MS, {
    ...ACCOUNT,
    VMI_EDS_PASSWORD: 'Neteisingas-1!',
  })
  const first = await client.call('vmi_eds_upload_gpm313', GPM313)
  assert.equal(first.isError, true)
  assert.match(first.text, /103_AUTHENTICATION_FAIL_BAD_PASSWORD/)
  assert.match(first.text, /five wrong passwords/)
  assert.match(first.text, /Nustatymai → Mano duomenys/)
  assert.equal(first.text.includes('Neteisingas-1!'), false)
  const second = await client.call('vmi_eds_status', { id: UPLOADED_ID })
  assert.equal(second.isError, true)
  assert.match(second.text, /not sent to VMI/)
  assert.match(second.text, /restart/)
  const third = await client.call('vmi_eds_upload_fr0608', {})
  assert.match(
    third.text,
    /not sent to VMI/,
    'an upload was refused for its arguments, not the account',
  )
  assert.equal(eds.envelopes.length, 1, 'a second call reached VMI')
})

test('a user name VMI does not know is said, and no further call reaches VMI', async () => {
  const { client, eds } = await world(TEST_PACE_MS, { ...ACCOUNT, VMI_EDS_USER: 'nera-tokio' })
  const first = await client.call('vmi_eds_status', { id: UPLOADED_ID })
  assert.match(first.text, /603_AUTHENTICATION_FAIL/)
  await client.call('vmi_eds_status', { id: UPLOADED_ID })
  assert.equal(eds.envelopes.length, 1)
})

test('a company the user may not file for is said with what to check, and the account is not stopped', async () => {
  const { client, eds } = await world(TEST_PACE_MS, {
    ...ACCOUNT,
    VMI_EDS_COMPANY_CODE: '300000001',
  })
  const answer = await client.call('vmi_eds_upload_gpm313', GPM313)
  assert.equal(answer.isError, true)
  assert.match(answer.text, /may not act for 300000001 \(302_BAD_PERSON_LEGAL_CODE/)
  assert.match(answer.text, /VMI_EDS_COMPANY_CODE/)
  await client.call('vmi_eds_status', { id: UPLOADED_ID })
  assert.equal(eds.envelopes.length, 2)
})

test('vmi_eds_status of a file not confirmed answers its state and what a person still has to do', async () => {
  const { client } = await signedIn()
  const answer = await client.call('vmi_eds_status', { id: UPLOADED_ID.toUpperCase() })
  assert.equal(answer.isError, false, answer.text)
  assert.ok(
    answer.text.startsWith(
      [
        `## VMI EDS file ${UPLOADED_ID}`,
        '',
        '**File:** 20, Nepatvirtintas (not confirmed yet), 2026-11-30 10:15:00',
        '**Declaration:** none yet: EDS makes one from the file once a person confirms it',
        '**VMI:** Failo būsena sėkmingai patikrinta.',
        '',
        'Not filed yet: a person confirms it in EDS (https://deklaravimas.vmi.lt), Deklaravimas → Patvirtinti ' +
          'užpildytą formą, by the day VMI named when it was uploaded, or VMI deletes it.',
      ].join('\n'),
    ),
    answer.text,
  )
  assert.ok(answer.text.endsWith(SOURCE), answer.text)
})

test('vmi_eds_status of a confirmed file answers its declaration, and who confirmed it by name only', async () => {
  const { client } = await signedIn()
  const answer = await client.call('vmi_eds_status', { id: CONFIRMED_ID })
  assert.equal(answer.isError, false, answer.text)
  assert.ok(
    answer.text.startsWith(
      [
        `## VMI EDS file ${CONFIRMED_ID}`,
        '',
        '**File:** 10, Patvirtintas (confirmed), 2026-11-30 11:02:41',
        '**Confirmed by:** VARDENIS PAVARDENIS',
        '**Declaration:** 21, Priimta (accepted), 2026-11-30 11:05:12',
        '**Actuality:** 10, Aktuali (current)',
        '**VMI:** Failo būsena sėkmingai patikrinta.',
        '',
        SOURCE,
      ].join('\n'),
    ),
    answer.text,
  )
  assert.equal(answer.text.includes('38001010009'), false, 'the personal code was repeated')
})

test('vmi_eds_status of an id VMI has no file for says so', async () => {
  const { client } = await signedIn()
  const answer = await client.call('vmi_eds_status', { id: UNKNOWN_ID })
  assert.equal(answer.isError, true)
  assert.match(answer.text, /no file 00000000-0000-4000-8000-000000000000/)
  assert.match(answer.text, /612_NO_FILE_FOUND/)
})

test('an id that is not a file id is refused before VMI is asked', async () => {
  const { client, eds } = await signedIn()
  for (const id of ['', 'abc', `${UPLOADED_ID}x`, 42]) {
    const answer = await client.call('vmi_eds_status', { id })
    assert.equal(answer.isError, true, String(id))
    assert.match(answer.text, /id must be/)
  }
  assert.equal(eds.envelopes.length, 0)
})

test('an answer that is not SOAP, or a SOAP fault, is an error, sent once and not retried', async () => {
  const { client, eds } = await signedIn()
  const outage = await client.call('vmi_eds_status', { id: OUTAGE_ID })
  assert.equal(outage.isError, true)
  assert.match(outage.text, /HTTP 503/)
  const fault = await client.call('vmi_eds_status', { id: FAULT_ID })
  assert.equal(fault.isError, true)
  assert.match(
    fault.text,
    /SOAP fault: Server was unable to process request\. ---> Object reference/,
  )
  assert.equal(eds.envelopes.length, 2)
})

test('VMI is told who is asking', async () => {
  const { client, eds } = await signedIn()
  await client.call('vmi_eds_status', { id: UPLOADED_ID })
  assert.match(
    eds.site.agents[0] ?? '',
    /^lietuva-mcp-vmi\/\d+\.\d+\.\d+ \(\+https:\/\/github\.com\/lietuva-mcp\/vmi\)$/,
  )
})
