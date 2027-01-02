import { type Declaration, type Field, type Made, onePage } from '#ffdata/ffdata'
import { commaCents } from '#ffdata/numbers'

/**
 * GPM313, version 01 (Mėnesinė pajamų mokesčio deklaracija), as VMI's MXFD template GPM313_MXFD_15 (2026-01-05)
 * defines it: one page, fourteen fields, amounts in euros and cents.
 */
export const GPM313_FORM_DEF = '{EB03E9EF-39B0-457F-8264-79E86F053009}'

/** The years the template's field 3 lists; a year past them needs VMI's next template. */
export const GPM313_YEARS: readonly number[] = [2021, 2022, 2023, 2024, 2025, 2026]

/** The longest name field 2 holds: two rows of 58 cells. */
export const GPM313_NAME_LENGTH = 116

/** Fields 5 to 12: the field's name in the file, its number on the form, the argument it is given by, its meaning. */
export const GPM313_AMOUNTS = [
  {
    field: 'G5',
    number: '5',
    key: 'employmentPayouts',
    meaning:
      'employment-related A class payouts made in the month, before the tax-free amount (NPD), income tax and ' +
      'social and health insurance are taken off',
  },
  {
    field: 'G6',
    number: '6',
    key: 'employmentTaxTo15th',
    meaning: 'income tax withheld from the employment-related payouts made up to and on the 15th',
  },
  {
    field: 'G7',
    number: '7',
    key: 'employmentTaxAfter15th',
    meaning: 'income tax withheld from the employment-related payouts made after the 15th',
  },
  {
    field: 'G8',
    number: '8',
    key: 'otherPayouts',
    meaning:
      'A class payouts not related to employment made in the month, before income tax and social insurance',
  },
  {
    field: 'G9',
    number: '9',
    key: 'otherTaxTo15th',
    meaning: 'income tax withheld from those payouts made up to and on the 15th',
  },
  {
    field: 'G10',
    number: '10',
    key: 'otherTaxAfter15th',
    meaning: 'income tax withheld from those payouts made after the 15th',
  },
  {
    field: 'G11',
    number: '11',
    key: 'classBPayouts',
    meaning:
      'B class payouts made in the month that income tax was withheld from without an obligation to, before it',
  },
  {
    field: 'G12',
    number: '12',
    key: 'classBTax',
    meaning: 'income tax withheld from those B class payouts',
  },
] as const

export type Gpm313Key = (typeof GPM313_AMOUNTS)[number]['key']

export type Gpm313 = {
  /** The payer's code (field 1). */
  code: string
  /** The payer's name (field 2). */
  name: string
  year: number
  month: number
  /** Fields 5 to 12 in cents, null where left empty: an empty field says nothing was paid or withheld. */
  amounts: Readonly<Record<Gpm313Key, number | null>>
}

/** The declaration for its month, ready to write as FFData. */
export function gpm313Declaration(form: Gpm313, made: Made): Declaration {
  const amounts = GPM313_AMOUNTS.map(({ field, key }): Field => {
    const cents = form.amounts[key]
    return [field, cents === null ? '' : commaCents(cents)]
  })
  const fields: Field[] = [
    ['B_MM_ID', form.code],
    ['B_MM_Pavadinimas', form.name.toLocaleUpperCase('lt-LT')],
    ['B_ML_Metai', String(form.year)],
    ['B_ML_Menuo', String(form.month)],
    ...amounts,
    // Read-only: the form shows its code and version itself, and eFormFiller saves both empty.
    ['B_FormNr', ''],
    ['B_FormVerNr', ''],
  ]
  return onePage(GPM313_FORM_DEF, { definition: 'GPM313', fields }, made)
}
