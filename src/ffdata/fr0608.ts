import { type Declaration, type Field, type Made, onePage } from '#ffdata/ffdata'
import { vatInside, wholeEuros } from '#ffdata/numbers'
import { firstDay, lastDay } from '#ffdata/period'

/**
 * FR0608, version 03 (PVM mokėtoju neįregistruoto asmens mokėtino PVM apyskaita), as VMI's MXFD template
 * FR0608(3) (2025-09-30, for periods from 2026-01-01) defines it: one page, 28 fields, whole euros. The fields its
 * script works out (11, 12, 12A, 13, 14, 15, 20, 21) are worked out here the same way, since EDS checks them.
 */
export const FR0608_FORM_DEF = '{80A44ED9-A3F3-4D29-9F7A-CC8950308AA2}'

/** The first month version 03 is for; earlier periods take version 02. */
export const FR0608_FIRST = '2026-01'

/** The longest name field 1 holds: 31 cells. */
export const FR0608_NAME_LENGTH = 31

/** The fields given for a month: the field's name, its number on the form, the argument, its meaning. */
export const FR0608_FIGURES = [
  {
    field: 'E8',
    number: '8',
    key: 'standardRateSupplies',
    meaning: 'supplies taxed at the standard rate (21 %), the amount including VAT',
  },
  {
    field: 'E8A',
    number: '8A',
    key: 'twelvePercentSupplies',
    meaning: 'services taxed at 12 %, the amount including VAT',
  },
  {
    field: 'E9',
    number: '9',
    key: 'ninePercentSupplies',
    meaning: 'supplies taxed at 9 %, the amount including VAT',
  },
  {
    field: 'E10',
    number: '10',
    key: 'fivePercentSupplies',
    meaning: 'supplies taxed at 5 %, the amount including VAT',
  },
  { field: 'E22', number: '22', key: 'zeroRateSupplies', meaning: 'supplies taxed at 0 %' },
  {
    field: 'E23',
    number: '23',
    key: 'outsideLithuania',
    meaning: 'supplies made outside Lithuania (not VAT objects in Lithuania)',
  },
  {
    field: 'E18',
    number: '18',
    key: 'euGoodsVat',
    meaning:
      'VAT on goods acquired from other EU states, other than new vehicles and excise goods, once their value in the ' +
      'year passed the VAT law 71-1 art. 1 p. 2 threshold',
  },
  {
    field: 'E19',
    number: '19',
    key: 'foreignServicesVat',
    meaning:
      'VAT on goods and services bought from foreign taxable persons in the cases of VAT law art. 95 p. 2 and 5 ' +
      '(services from abroad, such as software subscriptions)',
  },
  { field: 'E24', number: '24', key: 'deductibleVat', meaning: 'deductible VAT' },
] as const

export type Fr0608Key = (typeof FR0608_FIGURES)[number]['key']

export type Fr0608 = {
  /** The payer's code (field 2). */
  code: string
  /** The payer's name (field 1). */
  name: string
  year: number
  month: number
  /** The fields given, whole euros, null where left empty. */
  figures: Readonly<Record<Fr0608Key, number | null>>
}

/** The fields the form works out from the ones given, as its script does for a period of one month. */
export type Fr0608Worked = Readonly<
  Record<'E11' | 'E12' | 'E12A' | 'E13' | 'E14' | 'E15' | 'E20' | 'E21', number | null>
>

/** The sum of the values given, or null where none of them is: an empty field stays empty. */
function sumOf(values: readonly (number | null)[]): number | null {
  const given = values.filter((value): value is number => value !== null)
  return given.length === 0 ? null : given.reduce((sum, value) => sum + value, 0)
}

function vat(amount: number | null, rate: number): number | null {
  return amount === null ? null : vatInside(amount, rate)
}

/** Fields 11 to 15, 20 and 21, as FR0608's own script works them out for a month. */
export function fr0608Worked(form: Fr0608): Fr0608Worked {
  const f = form.figures
  const E12 = vat(f.standardRateSupplies, 21)
  const E12A = vat(f.twelvePercentSupplies, 12)
  const E13 = vat(f.ninePercentSupplies, 9)
  const E14 = vat(f.fivePercentSupplies, 5)
  const E11 = sumOf([
    f.standardRateSupplies,
    f.twelvePercentSupplies,
    f.ninePercentSupplies,
    f.fivePercentSupplies,
    f.zeroRateSupplies,
    f.outsideLithuania,
  ])
  const E15 = sumOf([E12, E12A, E13, E14])
  // Fields 16 and 17 are for a one-day period only, so a month's are always empty.
  const E20 = sumOf([f.euGoodsVat, f.foreignServicesVat])
  const anyGiven = Object.values(f).some((value) => value !== null)
  const E21 = anyGiven ? (E15 ?? 0) + (E20 ?? 0) - (f.deductibleVat ?? 0) : null
  return { E11, E12, E12A, E13, E14, E15, E20, E21 }
}

/** The return for its month, ready to write as FFData. */
export function fr0608Declaration(form: Fr0608, made: Made): Declaration {
  const f = form.figures
  const w = fr0608Worked(form)
  const euros = (value: number | null) => (value === null ? '' : wholeEuros(value))
  const fields: Field[] = [
    // Read-only: the form shows its code and version itself, and eFormFiller saves both empty.
    ['B_FormNr', ''],
    ['B_FormVerNr', ''],
    ['B_MM_Pavad', form.name.toLocaleUpperCase('lt-LT')],
    ['B_MM_ID', form.code],
    // Fields 3 to 5: the form's script requires them empty; EDS fills them in from its own register.
    ['B_MM_Adresas', ''],
    ['B_MM_Epastas_Tel', ''],
    ['B_UzpildData', ''],
    ['B_ML_DataNuo', firstDay(form)],
    ['B_ML_DataIki', lastDay(form)],
    ['E8', euros(f.standardRateSupplies)],
    ['E12', euros(w.E12)],
    ['E8A', euros(f.twelvePercentSupplies)],
    ['E12A', euros(w.E12A)],
    ['E9', euros(f.ninePercentSupplies)],
    ['E13', euros(w.E13)],
    ['E10', euros(f.fivePercentSupplies)],
    ['E14', euros(w.E14)],
    ['E22', euros(f.zeroRateSupplies)],
    ['E23', euros(f.outsideLithuania)],
    ['E11', euros(w.E11)],
    ['E15', euros(w.E15)],
    ['E16', ''],
    ['E17', ''],
    ['E18', euros(f.euGoodsVat)],
    ['E19', euros(f.foreignServicesVat)],
    ['E20', euros(w.E20)],
    ['E24', euros(f.deductibleVat)],
    ['E21', euros(w.E21)],
  ]
  return onePage(FR0608_FORM_DEF, { definition: 'FR0608', fields }, made)
}
