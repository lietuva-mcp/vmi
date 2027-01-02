import { type Declaration, type Field, type Made, onePage } from '#ffdata/ffdata'
import { wholeEuros } from '#ffdata/numbers'
import { firstDay, lastDay } from '#ffdata/period'

/**
 * FR0600, version 03 (Pridėtinės vertės mokesčio deklaracija), as VMI's MXFD template FR0600(3) (2025-10-09, for
 * periods from 2026-01-01) defines it: one page, 45 fields, whole euros. Field 36 is worked out as its script does.
 */
export const FR0600_FORM_DEF = '{0AC6FE8F-6B47-4A22-81C5-8D790D3212B1}'

/** The first month version 03 is for; earlier periods take version 02. */
export const FR0600_FIRST = '2026-01'

/** The longest name field 1 holds: 30 cells. */
export const FR0600_NAME_LENGTH = 30

/** Fields 11 to 35 but 28: the field's name, its number on the form, the argument, its meaning. */
export const FR0600_FIGURES = [
  { field: 'E11', number: '11', key: 'taxableSupplies', meaning: 'VAT-taxable supplies, value' },
  {
    field: 'E12',
    number: '12',
    key: 'buyerTaxedSupplies',
    meaning: 'taxable supplies where the buyer accounts for the VAT (VAT law art. 96), value',
  },
  { field: 'E13', number: '13', key: 'exemptSupplies', meaning: 'VAT-exempt supplies, value' },
  { field: 'E14', number: '14', key: 'privateUse', meaning: 'use for private needs, value' },
  {
    field: 'E15',
    number: '15',
    key: 'ownFixedAssets',
    meaning: 'tangible fixed assets made for own use, value',
  },
  {
    field: 'E16',
    number: '16',
    key: 'marginSchemeMargin',
    meaning: 'the margin on supplies under a special (margin) scheme',
  },
  { field: 'E17', number: '17', key: 'exports', meaning: 'exports of goods (0 %), value' },
  {
    field: 'E18',
    number: '18',
    key: 'euGoodsSupplies',
    meaning: 'goods supplied to EU VAT payers (0 %), value; needs the FR0564 report too',
  },
  {
    field: 'E19',
    number: '19',
    key: 'otherZeroRateSupplies',
    meaning: 'other VAT-taxable supplies at 0 %, value',
  },
  {
    field: 'E20',
    number: '20',
    key: 'outsideLithuania',
    meaning: 'supplies made outside Lithuania (not VAT objects in Lithuania), value',
  },
  {
    field: 'E21',
    number: '21',
    key: 'euGoodsAcquired',
    meaning: 'goods acquired from the EU, value',
  },
  {
    field: 'E22',
    number: '22',
    key: 'euTriangularAcquired',
    meaning: 'goods acquired from the EU for triangular trade, value',
  },
  {
    field: 'E23',
    number: '23',
    key: 'foreignServices',
    meaning: 'services acquired from foreign states, value',
  },
  {
    field: 'E24',
    number: '24',
    key: 'euServices',
    meaning: 'of field 23, services acquired from EU VAT payers, value',
  },
  {
    field: 'E25',
    number: '25',
    key: 'inputVat',
    meaning: 'input VAT on goods and services bought',
  },
  { field: 'E26', number: '26', key: 'importVatPaid', meaning: 'import VAT paid' },
  {
    field: 'E27',
    number: '27',
    key: 'importVatControlled',
    meaning: 'import VAT whose set-off VMI controls',
  },
  {
    field: 'E29',
    number: '29',
    key: 'standardRateVat',
    meaning: 'output VAT at the standard rate',
  },
  { field: 'E29A', number: '29A', key: 'twelvePercentVat', meaning: 'output VAT at 12 %' },
  { field: 'E30', number: '30', key: 'ninePercentVat', meaning: 'output VAT at 9 %' },
  { field: 'E31', number: '31', key: 'fivePercentVat', meaning: 'output VAT at 5 %' },
  {
    field: 'E32',
    number: '32',
    key: 'article95Vat',
    meaning: 'output VAT in the cases of VAT law art. 95 (services from abroad)',
  },
  {
    field: 'E33',
    number: '33',
    key: 'article96Vat',
    meaning: 'output VAT in the cases of VAT law art. 96 (the buyer accounts for it)',
  },
  {
    field: 'E34',
    number: '34',
    key: 'euGoodsVat',
    meaning: 'output VAT on goods acquired from the EU',
  },
  { field: 'E35', number: '35', key: 'deductibleVat', meaning: 'deductible VAT' },
] as const

export type Fr0600Key = (typeof FR0600_FIGURES)[number]['key']

/** The fields field 36 adds up, and the one it takes away: 27+29+29A+30+31+32+33+34-35. */
const PAYABLE_PLUS: readonly Fr0600Key[] = [
  'importVatControlled',
  'standardRateVat',
  'twelvePercentVat',
  'ninePercentVat',
  'fivePercentVat',
  'article95Vat',
  'article96Vat',
  'euGoodsVat',
]

export type Fr0600 = {
  /** The payer's code (field 2). */
  code: string
  /** The payer's name (field 1). */
  name: string
  /** The VAT payer code's digits, without LT (field 3). */
  vatCode: string
  year: number
  month: number
  /** Field 8: a revised return rather than the first one for the period. */
  revised: boolean
  /** Field 28: the year's proportional deduction percentage, 0 to 100. */
  deductionPercent: number
  /** The fields given, whole euros, null where left empty. */
  figures: Readonly<Record<Fr0600Key, number | null>>
}

/** Field 36, as the form's script works it out: empty where it comes to 0. */
export function fr0600Payable(form: Fr0600): number | null {
  const plus = PAYABLE_PLUS.reduce((sum, key) => sum + (form.figures[key] ?? 0), 0)
  const payable = plus - (form.figures.deductibleVat ?? 0)
  return payable === 0 ? null : payable
}

/** A checkmark, as eFormFiller writes one: 1 ticked, 0 not. */
function tick(on: boolean): string {
  return on ? '1' : '0'
}

/** The return for its month, ready to write as FFData. */
export function fr0600Declaration(form: Fr0600, made: Made): Declaration {
  const euros = (value: number | null) => (value === null ? '' : wholeEuros(value))
  const figure = ({ field, key }: { field: string; key: Fr0600Key }): Field => [
    field,
    euros(form.figures[key]),
  ]
  // Field 28, the percentage, sits between 27 and 29 on the form and in the template.
  const at29 = FR0600_FIGURES.findIndex((each) => each.field === 'E29')
  const fields: Field[] = [
    ['B_MM_Pavad', form.name.toLocaleUpperCase('lt-LT')],
    ['B_MM_ID', form.code],
    // Read-only: the form prints LT before field 3 itself.
    ['LT', ''],
    ['B_MM_PVM', form.vatCode],
    // Fields 4 to 6: the form's script requires them empty; EDS fills them in from its own register.
    ['B_MM_Adresas', ''],
    ['B_MM_Epastas', ''],
    ['B_UzpildData', ''],
    ['B_ML_DataNuo', firstDay(form)],
    ['B_ML_DataIki', lastDay(form)],
    // Field 8, a radio group of two ticks, numbered from 1: first return or revised.
    ['B_Pirmine', tick(!form.revised)],
    ['B_Patikslinta', tick(form.revised)],
    ['E8', form.revised ? '2' : '1'],
    // Field 9: the period's own return, never a deregistering payer's last.
    ['E9-1', tick(true)],
    ['E9-2', tick(false)],
    ['E9', '1'],
    // Field 10: the form's script requires it empty; the activity is the register's.
    ['E10', ''],
    ...FR0600_FIGURES.slice(0, at29).map(figure),
    ['E28', String(form.deductionPercent)],
    ...FR0600_FIGURES.slice(at29).map(figure),
    ['E36', euros(fr0600Payable(form))],
    // Read-only: the form shows its code and version itself, and eFormFiller saves both empty.
    ['B_FormNr', ''],
    ['B_FormVerNr', ''],
  ]
  return onePage(FR0600_FORM_DEF, { definition: 'FR0600', fields }, made)
}
