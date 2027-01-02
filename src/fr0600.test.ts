import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { today } from '#markdown'
import { UPLOADED_ID } from '#test/fake-eds'
import { assertFollows, fieldsOf } from '#test/template'
import { closeWorlds, signedIn } from '#test/world'

afterEach(closeWorlds)

/** A made-up month of a small VAT payer: 1000 euros of sales at 21 %, software bought from abroad. */
const OCTOBER = {
  year: 2026,
  month: 10,
  name: 'UAB Pavyzdys',
  vatCode: 'LT100000000011',
  deductionPercent: 100,
  taxableSupplies: 1000,
  foreignServices: 100,
  inputVat: 61,
  standardRateVat: 210,
  article95Vat: 21,
  deductibleVat: 61,
}

async function uploaded(args: Record<string, unknown>): Promise<string> {
  const { client, eds } = await signedIn()
  const answer = await client.call('vmi_eds_upload_fr0600', args)
  assert.equal(answer.isError, false, answer.text)
  return eds.uploads[0] ?? ''
}

test("the file is FR0600 as VMI's template defines it: its form, its page, all 45 fields in order", async () => {
  assertFollows(await uploaded(OCTOBER), 'FR0600')
  assertFollows(await uploaded({ ...OCTOBER, revised: true }), 'FR0600')
})

test('each field holds what the form asks; field 36 is worked out as the form does', async () => {
  const fields = fieldsOf(await uploaded(OCTOBER))
  assert.deepEqual(
    [...fields].filter(([, value]) => value !== ''),
    [
      ['B_MM_Pavad', 'UAB PAVYZDYS'],
      ['B_MM_ID', '300000000'],
      ['B_MM_PVM', '100000000011'],
      ['B_ML_DataNuo', '2026-10-01'],
      ['B_ML_DataIki', '2026-10-31'],
      ['B_Pirmine', '1'],
      ['B_Patikslinta', '0'],
      ['E8', '1'],
      ['E9-1', '1'],
      ['E9-2', '0'],
      ['E9', '1'],
      ['E11', '1000'],
      ['E23', '100'],
      ['E25', '61'],
      ['E28', '100'],
      ['E29', '210'],
      ['E32', '21'],
      ['E35', '61'],
      ['E36', '170'],
    ],
  )
})

test('a revised return ticks Patikslinta, and the second item of field 8', async () => {
  const fields = fieldsOf(await uploaded({ ...OCTOBER, revised: true }))
  assert.deepEqual(
    ['B_Pirmine', 'B_Patikslinta', 'E8'].map((f) => fields.get(f)),
    ['0', '1', '2'],
  )
})

test('field 36 is left empty where it comes to 0, and negative where VAT is to be refunded', async () => {
  const zero = fieldsOf(await uploaded({ ...OCTOBER, deductibleVat: 231 }))
  assert.equal(zero.get('E36'), '')
  const refund = fieldsOf(await uploaded({ ...OCTOBER, deductibleVat: 300 }))
  assert.equal(refund.get('E36'), '-69')
})

test('the answer gives the VAT code, the return, what is payable and every field, and the file id', async () => {
  const { client } = await signedIn()
  const answer = await client.call('vmi_eds_upload_fr0600', OCTOBER)
  const text = answer.text
  assert.ok(
    text.startsWith(
      [
        "## FR0600 2026-10, uploaded to VMI's EDS",
        '',
        '**Taxpayer:** UAB PAVYZDYS (300000000, LT100000000011)',
        '**Period:** 2026-10-01 to 2026-10-31',
        '**Return:** first (Pirminė)',
        '**VAT payable (EUR, field 36):** 170',
        `**File id:** ${UPLOADED_ID}`,
        '**VMI:** Failas priimtas sėkmingai. Failas turi būti patvirtintas EDS portale iki 2026-12-03.',
        '',
        '### Fields',
        '',
        '| Field | What | Value |',
        '| --- | --- | --- |',
        '| 11 | VAT-taxable supplies, value | 1000 |',
      ].join('\n'),
    ),
    text,
  )
  assert.match(
    text,
    /\n\| 27 \| import VAT whose set-off VMI controls \| — \|\n\| 28 \| the year's proportional VAT deduction percentage \| 100 \|\n\| 29 \| output VAT at the standard rate \| 210 \|\n/,
  )
  assert.match(
    text,
    /\n\| 36 \| VAT payable, or refundable if negative \(27 \+ 29 \+ 29A \+ 30 \+ 31 \+ 32 \+ 33 \+ 34 − 35\), worked out \| 170 \|\n/,
  )
  assert.ok(text.endsWith(`read ${today()}._`), text)
})

for (const [why, args] of [
  ['a VAT code of the wrong shape', { ...OCTOBER, vatCode: 'LT123' }],
  ['a VAT code whose last but one digit is no 1', { ...OCTOBER, vatCode: 'LT100000000021' }],
  ['no deduction percentage', { ...OCTOBER, deductionPercent: undefined }],
  ['a deduction percentage over 95 but under 100', { ...OCTOBER, deductionPercent: 97 }],
  ['a month before version 03', { ...OCTOBER, year: 2025, month: 12 }],
  ['revised given as text', { ...OCTOBER, revised: 'yes' }],
  ['a figure with cents', { ...OCTOBER, inputVat: 61.5 }],
  ['a name longer than the field', { ...OCTOBER, name: 'X'.repeat(31) }],
] as const) {
  test(`${why} is refused before VMI is asked`, async () => {
    const { client, eds } = await signedIn()
    const answer = await client.call('vmi_eds_upload_fr0600', args)
    assert.equal(answer.isError, true, answer.text)
    assert.match(answer.text, /must/)
    assert.equal(eds.envelopes.length, 0)
  })
}
