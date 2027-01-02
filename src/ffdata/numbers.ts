/**
 * Numbers as VMI's forms write them: whole euros as plain digits (1234, -56), cents with a comma before the last two
 * digits (1234,56), never a thousands separator. Money is held in whole euros or in cents, never in a float.
 */

/** Whole euros as a field with no decimals writes them. */
export function wholeEuros(euros: number): string {
  return String(euros)
}

/** An amount in cents as a field with two decimals writes it: 1234,56. */
export function commaCents(cents: number): string {
  const sign = cents < 0 ? '-' : ''
  const whole = Math.trunc(Math.abs(cents) / 100)
  return `${sign}${whole},${String(Math.abs(cents) % 100).padStart(2, '0')}`
}

/** An amount in cents as an answer shows it: 1234.56. */
export function dotCents(cents: number): string {
  return commaCents(cents).replace(',', '.')
}

/**
 * numerator / denominator rounded half away from zero, as the forms' Math.RoundA does, in integers so that a half is
 * a half and not a float a hair either side of it.
 */
export function roundA(numerator: number, denominator: number): number {
  const sign = Math.sign(numerator) * Math.sign(denominator)
  const [n, d] = [Math.abs(numerator), Math.abs(denominator)]
  const rounded = Math.floor((2 * n + d) / (2 * d))
  return sign < 0 ? -rounded : rounded
}

/** The VAT inside an amount that includes it at rate percent, as FR0608 works it out: amount × rate / (100 + rate). */
export function vatInside(amount: number, rate: number): number {
  return roundA(amount * rate, 100 + rate)
}
