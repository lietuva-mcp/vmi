import { monthFrom, nameFrom, wholeEurosFrom } from '#eds/args'
import { ArgumentError } from '#errors/argument-error'
import {
  FR0600_FIGURES,
  FR0600_FIRST,
  FR0600_NAME_LENGTH,
  type Fr0600,
  type Fr0600Key,
} from '#ffdata/fr0600'

/** A Lithuanian VAT payer code's digits: 9 or 12, the last but one a 1 (VMI's own pattern in FR0600's script). */
const VAT_CODE = /^(?:\d{7}|\d{10})1\d$/

function vatCodeFrom(value: unknown): string {
  const digits = typeof value === 'string' ? value.trim().replace(/^LT/i, '') : ''
  if (!VAT_CODE.test(digits)) {
    throw new ArgumentError(
      "vatCode must be the payer's VAT code, such as LT100000000011: LT and 9 or 12 digits, the last but one a 1",
    )
  }
  return digits
}

function deductionFrom(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 100) {
    throw new ArgumentError(
      "deductionPercent must be the year's proportional VAT deduction percentage, a whole number 0 to 100 " +
        '(100 where all activity is VAT-taxable)',
    )
  }
  if (value > 95 && value < 100) {
    // VMI's own error in field 28.
    throw new ArgumentError(
      'deductionPercent must be 100 where more than 95 % of the activity is VAT-taxable, as VMI requires',
    )
  }
  return value
}

/** A vmi_eds_upload_fr0600 call's return for the company code, the day it is made on. */
export function fr0600From(args: Record<string, unknown>, code: string, day: string): Fr0600 {
  const month = monthFrom(args, day, { first: FR0600_FIRST, years: null })
  const name = nameFrom(args, FR0600_NAME_LENGTH)
  if (args.revised !== undefined && typeof args.revised !== 'boolean') {
    throw new ArgumentError(
      'revised must be true for a revised return, false or left out for the first',
    )
  }
  const figures = Object.fromEntries(
    FR0600_FIGURES.map(({ key }) => [key, wholeEurosFrom(args[key], key)]),
  ) as Record<Fr0600Key, number | null>
  return {
    code,
    name,
    vatCode: vatCodeFrom(args.vatCode),
    ...month,
    revised: args.revised === true,
    deductionPercent: deductionFrom(args.deductionPercent),
    figures,
  }
}
