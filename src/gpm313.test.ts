import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { today } from '#markdown'
import { EDS_PASSWORD, EDS_USER, UPLOADED_ID } from '#test/fake-eds'
import { assertFollows, fieldsOf } from '#test/template'
import { closeWorlds, quick, signedIn, TEST_PACE_MS, world } from '#test/world'

afterEach(closeWorlds)

/** A month of one employee's pay, made up: 1038.00 gross, 207.60 income tax, paid after the 15th. */
const OCTOBER = {
  year: 2026,
  month: 10,
  name: 'UAB Pavyzdys',
  employmentPayouts: 1038,
  employmentTaxTo15th: 0,
  employmentTaxAfter15th: 207.6,
}

test("the file is GPM313 as VMI's template defines it: its form, its page, all fourteen fields in order", async () => {
  const { client, eds } = await signedIn()
  const answer = await client.call('vmi_eds_upload_gpm313', OCTOBER)
  assert.equal(answer.isError, false, answer.text)
  const file = eds.uploads[0] ?? ''
  assert.match(
    file,
    /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<FFData Version="1" CreatedByApp="lietuva-mcp-vmi \d+\.\d+\.\d+" CreatedByLogin="lietuva-mcp" CreatedOn="\d{4}-\d{2}-\d{2}">/,
  )
  assertFollows(file, 'GPM313')
})

test('each field holds what the form asks, amounts in euros and cents with a comma, fields not given empty', async () => {
  const { client, eds } = await signedIn()
  await client.call('vmi_eds_upload_gpm313', OCTOBER)
  assert.deepEqual(
    [...fieldsOf(eds.uploads[0] ?? '')],
    [
      ['B_MM_ID', '300000000'],
      ['B_MM_Pavadinimas', 'UAB PAVYZDYS'],
      ['B_ML_Metai', '2026'],
      ['B_ML_Menuo', '10'],
      ['G5', '1038,00'],
      ['G6', '0,00'],
      ['G7', '207,60'],
      ['G8', ''],
      ['G9', ''],
      ['G10', ''],
      ['G11', ''],
      ['G12', ''],
      ['B_FormNr', ''],
      ['B_FormVerNr', ''],
    ],
  )
})

test('a month with no payouts is every amount left empty, as the rules allow', async () => {
  const { client, eds } = await signedIn()
  const answer = await client.call('vmi_eds_upload_gpm313', {
    year: 2026,
    month: 3,
    name: 'UAB Pavyzdys',
  })
  assert.equal(answer.isError, false, answer.text)
  const fields = fieldsOf(eds.uploads[0] ?? '')
  assert.equal(fields.get('B_ML_Menuo'), '3')
  for (const field of ['G5', 'G6', 'G7', 'G8', 'G9', 'G10', 'G11', 'G12'])
    assert.equal(fields.get(field), '')
  assertFollows(eds.uploads[0] ?? '', 'GPM313')
})

test("the answer gives the totals, every amount field, the file id, VMI's message and what a person must do", async () => {
  const { client } = await signedIn()
  const answer = await client.call('vmi_eds_upload_gpm313', OCTOBER)
  assert.equal(
    answer.text,
    [
      "## GPM313 2026-10, uploaded to VMI's EDS",
      '',
      '**Taxpayer:** UAB PAVYZDYS (300000000)',
      '**Payouts (EUR, fields 5, 8 and 11):** 1038.00',
      '**Income tax (EUR, fields 6, 7, 9, 10 and 12):** 207.60',
      `**File id:** ${UPLOADED_ID}`,
      '**VMI:** Failas priimtas sėkmingai. Failas turi būti patvirtintas EDS portale iki 2026-12-03.',
      '',
      '### Fields',
      '',
      '| Field | What | Value |',
      '| --- | --- | --- |',
      '| 5 | employment-related A class payouts made in the month, before the tax-free amount (NPD), income tax and social and health insurance are taken off | 1038.00 |',
      '| 6 | income tax withheld from the employment-related payouts made up to and on the 15th | 0.00 |',
      '| 7 | income tax withheld from the employment-related payouts made after the 15th | 207.60 |',
      '| 8 | A class payouts not related to employment made in the month, before income tax and social insurance | — |',
      '| 9 | income tax withheld from those payouts made up to and on the 15th | — |',
      '| 10 | income tax withheld from those payouts made after the 15th | — |',
      '| 11 | B class payouts made in the month that income tax was withheld from without an obligation to, before it | — |',
      '| 12 | income tax withheld from those B class payouts | — |',
      '',
      'Nothing is filed yet: within 3 days a person who may file it signs in to EDS (https://deklaravimas.vmi.lt), ' +
        'opens Deklaravimas → Patvirtinti užpildytą formą, checks it and confirms it. VMI deletes a file not ' +
        'confirmed within 3 days, and it then counts as never filed. vmi_eds_status answers its state.',
      '',
      `_Source: Valstybinė mokesčių inspekcija, EDS web service (deklaravimas.vmi.lt), the company's own account, read ${today()}._`,
    ].join('\n'),
  )
})

test('cents are kept to the cent, not a float a hair off', async () => {
  const { client, eds } = await signedIn()
  await client.call('vmi_eds_upload_gpm313', {
    ...OCTOBER,
    employmentPayouts: 0.29,
    employmentTaxAfter15th: 1234567.07,
  })
  const fields = fieldsOf(eds.uploads[0] ?? '')
  assert.equal(fields.get('G5'), '0,29')
  assert.equal(fields.get('G7'), '1234567,07')
})

for (const [why, args] of [
  ['a year the template does not list', { ...OCTOBER, year: 2020 }],
  ['a month that is no month', { ...OCTOBER, month: 13 }],
  ['a month not begun yet', { ...OCTOBER, year: 2030, month: 1 }],
  ['an amount with more than cents', { ...OCTOBER, employmentPayouts: 1038.001 }],
  ['a negative amount', { ...OCTOBER, employmentPayouts: -1 }],
  ['an amount given as text', { ...OCTOBER, employmentPayouts: '1038' }],
  ['no name', { ...OCTOBER, name: ' ' }],
  ['a name longer than the field', { ...OCTOBER, name: 'X'.repeat(117) }],
  ['payouts not related to employment with no tax withheld', { ...OCTOBER, otherPayouts: 500 }],
  ['B class payouts with no tax withheld', { ...OCTOBER, classBPayouts: 100, classBTax: 0 }],
] as const) {
  test(`${why} is refused before VMI is asked`, async () => {
    const { client, eds } = await signedIn()
    const answer = await client.call('vmi_eds_upload_gpm313', args)
    assert.equal(answer.isError, true, answer.text)
    assert.match(answer.text, /must/)
    assert.equal(eds.envelopes.length, 0)
  })
}

test('without an EDS account an upload is refused for that first, before its arguments are read', async () => {
  const { client } = await quick()
  const answer = await client.call('vmi_eds_upload_gpm313', { month: 13 })
  assert.match(answer.text, /no EDS account/)
  assert.doesNotMatch(answer.text, /month must/)
})

test('an upload VMI refuses is said as VMI says it', async () => {
  const { client } = await world(TEST_PACE_MS, {
    VMI_EDS_USER: EDS_USER,
    VMI_EDS_PASSWORD: `${EDS_PASSWORD}x`,
    VMI_EDS_COMPANY_CODE: '300000000',
  })
  const answer = await client.call('vmi_eds_upload_gpm313', OCTOBER)
  assert.match(
    answer.text,
    /Failas nepriimtas\. Nesėkmingas autentifikavimas, nes neteisingas slaptažodis\./,
  )
})
