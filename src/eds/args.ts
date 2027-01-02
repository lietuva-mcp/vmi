import { ArgumentError } from '#errors/argument-error'
import { type Month, monthText } from '#ffdata/period'

/** Past any figure a form's cells hold: nine digits of whole euros. */
export const MAX_EUROS = 999_999_999

/** Past any amount GPM313's cells hold, in euros: twelve digits and the cents. */
export const MAX_GPM313_EUROS = 999_999_999_999.99

/**
 * A call's year and month: a month that has begun (a declaration is for one), not before the first the form's
 * version is for, and, where the form's template lists its years, one of them.
 */
export function monthFrom(
  args: Record<string, unknown>,
  day: string,
  form: { first: string; years: readonly number[] | null },
): Month {
  const { year, month } = args
  if (typeof year !== 'number' || !Number.isInteger(year)) {
    throw new ArgumentError('year must be the year reported, such as 2026')
  }
  if (typeof month !== 'number' || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new ArgumentError('month must be the month reported, 1 to 12')
  }
  const asked = monthText({ year, month })
  if (asked > day.slice(0, 7))
    throw new ArgumentError('the month must be this one or an earlier one')
  if (asked < form.first) {
    throw new ArgumentError(
      `the month must be ${form.first} or later: this version of the form is for periods from then`,
    )
  }
  if (form.years !== null && !form.years.includes(year)) {
    throw new ArgumentError(
      `year must be one VMI's template for this form lists: ${form.years.join(', ')}`,
    )
  }
  return { year, month }
}

/** The payer's name as the form's field holds it: not empty, at most longest characters. */
export function nameFrom(args: Record<string, unknown>, longest: number): string {
  const { name } = args
  if (typeof name !== 'string' || name.trim() === '' || name.trim().length > longest) {
    throw new ArgumentError(
      `name must be the payer's name, such as UAB Pavyzdys, at most ${longest} characters as the form's field ` +
        'holds; use the short legal form (UAB) where the full name is longer',
    )
  }
  return name.trim().replace(/\s+/g, ' ')
}

/** A figure in whole euros, null where it is not given (the field is left empty); 0 is a figure. */
export function wholeEurosFrom(value: unknown, label: string): number | null {
  if (value === undefined) return null
  if (typeof value !== 'number' || !Number.isInteger(value) || Math.abs(value) > MAX_EUROS) {
    throw new ArgumentError(
      `${label} must be whole euros, as the form takes them: an integer of at most nine digits`,
    )
  }
  return value
}

function hasCents(value: number): boolean {
  return Math.abs(Math.round(value * 100) - value * 100) < 1e-6
}

/** An amount in euros and cents, as cents, null where it is not given; 0 is an amount. */
export function centsFrom(value: unknown, label: string): number | null {
  if (value === undefined) return null
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > MAX_GPM313_EUROS ||
    !hasCents(value)
  ) {
    throw new ArgumentError(`${label} must be euros, at most two decimals, not negative`)
  }
  return Math.round(value * 100)
}
