import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { today } from '#markdown'
import { UPLOADED_ID } from '#test/fake-eds'
import { assertFollows, fieldsOf } from '#test/template'
import { closeWorlds, signedIn } from '#test/world'

afterEach(closeWorlds)

/** A made-up month of a company not registered for VAT: services bought from abroad, VAT on them 21 euros. */
const OCTOBER = { year: 2026, month: 10, name: 'UAB Pavyzdys', foreignServicesVat: 21 }

/** Every figure given, made up to work each of the form's sums. */
const EVERYTHING = {
  ...OCTOBER,
  standardRateSupplies: 1210,
  twelvePercentSupplies: 14,
  ninePercentSupplies: 109,
  fivePercentSupplies: 105,
  zeroRateSupplies: 50,
  outsideLithuania: 100,
  euGoodsVat: 0,
  deductibleVat: 3,
}

async function uploaded(args: Record<string, unknown>): Promise<string> {
  const { client, eds } = await signedIn()
  const answer = await client.call('vmi_eds_upload_fr0608', args)
  assert.equal(answer.isError, false, answer.text)
  return eds.uploads[0] ?? ''
}

test("the file is FR0608 as VMI's template defines it: its form, its page, all 28 fields in order", async () => {
  assertFollows(await uploaded(EVERYTHING), 'FR0608')
  assertFollows(await uploaded(OCTOBER), 'FR0608')
})

test('the fields the form works out are worked out as its script does, VAT inside each amount rounded', async () => {
  const fields = fieldsOf(await uploaded(EVERYTHING))
  assert.deepEqual(
    ['E8', 'E12', 'E8A', 'E12A', 'E9', 'E13', 'E10', 'E14', 'E22', 'E23', 'E11', 'E15'].map((f) =>
      fields.get(f),
    ),
    ['1210', '210', '14', '2', '109', '9', '105', '5', '50', '100', '1588', '226'],
  )
  assert.deepEqual(
    ['E16', 'E17', 'E18', 'E19', 'E20', 'E24', 'E21'].map((f) => fields.get(f)),
    ['', '', '0', '21', '21', '3', '244'],
  )
})

test('a half is rounded away from zero, as Math.RoundA does, both ways', async () => {
  const up = fieldsOf(await uploaded({ ...OCTOBER, twelvePercentSupplies: 14 }))
  assert.equal(up.get('E12A'), '2')
  const down = fieldsOf(await uploaded({ ...OCTOBER, twelvePercentSupplies: -14 }))
  assert.equal(down.get('E12A'), '-2')
})

test('a month of nothing but 0 is a return of 0, the sums of fields not given left empty', async () => {
  const fields = fieldsOf(
    await uploaded({ year: 2026, month: 2, name: 'UAB Pavyzdys', foreignServicesVat: 0 }),
  )
  assert.deepEqual(
    [...fields].filter(([, value]) => value !== ''),
    [
      ['B_MM_Pavad', 'UAB PAVYZDYS'],
      ['B_MM_ID', '300000000'],
      ['B_ML_DataNuo', '2026-02-01'],
      ['B_ML_DataIki', '2026-02-28'],
      ['E19', '0'],
      ['E20', '0'],
      ['E21', '0'],
    ],
  )
})

test('the address, contact and fill date are left empty, as the form requires; EDS fills them in', async () => {
  const fields = fieldsOf(await uploaded(OCTOBER))
  for (const field of [
    'B_MM_Adresas',
    'B_MM_Epastas_Tel',
    'B_UzpildData',
    'B_FormNr',
    'B_FormVerNr',
  ]) {
    assert.equal(fields.get(field), '', field)
  }
})

test('the answer gives the period, what is payable, every field given or worked out, and the file id', async () => {
  const { client } = await signedIn()
  const answer = await client.call('vmi_eds_upload_fr0608', OCTOBER)
  assert.equal(
    answer.text,
    [
      "## FR0608 2026-10, uploaded to VMI's EDS",
      '',
      '**Taxpayer:** UAB PAVYZDYS (300000000)',
      '**Period:** 2026-10-01 to 2026-10-31',
      '**VAT payable (EUR, field 21):** 21',
      `**File id:** ${UPLOADED_ID}`,
      '**VMI:** Failas priimtas sėkmingai. Failas turi būti patvirtintas EDS portale iki 2026-12-03.',
      '',
      '### Fields',
      '',
      '| Field | What | Value |',
      '| --- | --- | --- |',
      '| 8 | supplies taxed at the standard rate (21 %), the amount including VAT | — |',
      '| 8A | services taxed at 12 %, the amount including VAT | — |',
      '| 9 | supplies taxed at 9 %, the amount including VAT | — |',
      '| 10 | supplies taxed at 5 %, the amount including VAT | — |',
      '| 22 | supplies taxed at 0 % | — |',
      '| 23 | supplies made outside Lithuania (not VAT objects in Lithuania) | — |',
      '| 11 | supplies in all (8 + 8A + 9 + 10 + 22 + 23), worked out | — |',
      '| 12 | VAT in field 8 at 21 %, worked out | — |',
      '| 12A | VAT in field 8A at 12 %, worked out | — |',
      '| 13 | VAT in field 9 at 9 %, worked out | — |',
      '| 14 | VAT in field 10 at 5 %, worked out | — |',
      '| 15 | VAT on supplies in all (12 + 12A + 13 + 14), worked out | — |',
      '| 18 | VAT on goods acquired from other EU states, other than new vehicles and excise goods, once their value in the year passed the VAT law 71-1 art. 1 p. 2 threshold | — |',
      '| 19 | VAT on goods and services bought from foreign taxable persons in the cases of VAT law art. 95 p. 2 and 5 (services from abroad, such as software subscriptions) | 21 |',
      '| 20 | VAT on purchases from abroad in all (16 + 17 + 18 + 19), worked out | 21 |',
      '| 24 | deductible VAT | — |',
      '| 21 | VAT payable, or refundable if negative (15 + 20 − 24), worked out | 21 |',
      '',
      'Nothing is filed yet: within 3 days a person who may file it signs in to EDS (https://deklaravimas.vmi.lt), ' +
        'opens Deklaravimas → Patvirtinti užpildytą formą, checks it and confirms it. VMI deletes a file not ' +
        'confirmed within 3 days, and it then counts as never filed. vmi_eds_status answers its state.',
      '',
      `_Source: Valstybinė mokesčių inspekcija, EDS web service (deklaravimas.vmi.lt), the company's own account, read ${today()}._`,
    ].join('\n'),
  )
})

for (const [why, args] of [
  ['a return with no figure at all', { year: 2026, month: 10, name: 'UAB Pavyzdys' }],
  ['a month before version 03', { ...OCTOBER, year: 2025, month: 12 }],
  ['a month not begun yet', { ...OCTOBER, year: 2030, month: 1 }],
  ['a figure with cents', { ...OCTOBER, foreignServicesVat: 21.5 }],
  ['a figure of ten digits', { ...OCTOBER, foreignServicesVat: 1_000_000_000 }],
  ['a name longer than the field', { ...OCTOBER, name: 'X'.repeat(32) }],
] as const) {
  test(`${why} is refused before VMI is asked`, async () => {
    const { client, eds } = await signedIn()
    const answer = await client.call('vmi_eds_upload_fr0608', args)
    assert.equal(answer.isError, true, answer.text)
    assert.match(answer.text, /must|give at least one/)
    assert.equal(eds.envelopes.length, 0)
  })
}
