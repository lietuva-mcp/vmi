import { monthFrom, nameFrom, wholeEurosFrom } from '#eds/args'
import { ArgumentError } from '#errors/argument-error'
import {
  FR0608_FIGURES,
  FR0608_FIRST,
  FR0608_NAME_LENGTH,
  type Fr0608,
  type Fr0608Key,
} from '#ffdata/fr0608'

/** A vmi_eds_upload_fr0608 call's return for the company code, the day it is made on. */
export function fr0608From(args: Record<string, unknown>, code: string, day: string): Fr0608 {
  const month = monthFrom(args, day, { first: FR0608_FIRST, years: null })
  const name = nameFrom(args, FR0608_NAME_LENGTH)
  const figures = Object.fromEntries(
    FR0608_FIGURES.map(({ key }) => [key, wholeEurosFrom(args[key], key)]),
  ) as Record<Fr0608Key, number | null>
  if (Object.values(figures).every((value) => value === null)) {
    // VMI's own check: a return with no figure at all is only for correcting an earlier period's.
    throw new ArgumentError(
      'give at least one figure (0 is one): a return with none is filed only to correct an earlier one',
    )
  }
  return { code, name, ...month, figures }
}
