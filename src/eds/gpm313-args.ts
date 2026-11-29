import { centsFrom, monthFrom, nameFrom } from '#eds/args'
import { ArgumentError } from '#errors/argument-error'
import {
  GPM313_AMOUNTS,
  GPM313_NAME_LENGTH,
  GPM313_YEARS,
  type Gpm313,
  type Gpm313Key,
} from '#ffdata/gpm313'

/**
 * GPM313's own errors, refused here before VMI is asked: A class payouts not related to employment (field 8) or B
 * class payouts (field 11) with no tax withheld from them are not declared at all.
 */
function checked(amounts: Record<Gpm313Key, number | null>): void {
  const zero = (value: number | null) => (value ?? 0) === 0
  if (
    !zero(amounts.otherPayouts) &&
    zero(amounts.otherTaxTo15th) &&
    zero(amounts.otherTaxAfter15th)
  ) {
    throw new ArgumentError(
      'otherTaxTo15th or otherTaxAfter15th must give the tax withheld from otherPayouts: payouts nothing is ' +
        'withheld from are not declared (VMI: "Neapmokestinamosios išmokos nedeklaruojamos", fields 9 and 10)',
    )
  }
  if (!zero(amounts.classBPayouts) && zero(amounts.classBTax)) {
    throw new ArgumentError(
      'classBTax must give the tax withheld from classBPayouts: payouts nothing is withheld from are not ' +
        'declared (VMI: "Neapmokestinamosios išmokos nedeklaruojamos", field 12)',
    )
  }
}

/** A vmi_eds_upload_gpm313 call's declaration for the company code, the day it is made on. */
export function gpm313From(args: Record<string, unknown>, code: string, day: string): Gpm313 {
  const month = monthFrom(args, day, { first: '2021-01', years: GPM313_YEARS })
  const name = nameFrom(args, GPM313_NAME_LENGTH)
  const amounts = Object.fromEntries(
    GPM313_AMOUNTS.map(({ key }) => [key, centsFrom(args[key], key)]),
  ) as Record<Gpm313Key, number | null>
  checked(amounts)
  return { code, name, ...month, amounts }
}
