import { NoEntityError } from '#errors/no-entity-error'
import { ARREARS_SOURCE, arrearsOf, type Owed } from '#vmi/arrears'
import { type Entry, REGISTER_SOURCE, registerOf } from '#vmi/register'
import type { Spinta } from '#vmi/spinta'
import { TAXES_SOURCE, taxesOf, type Year } from '#vmi/taxes'

/** One entity in VMI's open data, each part beside the dataset and licence it comes from. */
export type Company = {
  code: string
  name: string
  taxpayer_register: { entry: Entry | null; source: string }
  tax_arrears: { owed: Owed | null; source: string }
  taxes_paid: { years: Year[]; source: string }
}

/**
 * The entity with code, from all three datasets: one long gone from the taxpayer register is still in the arrears
 * list, so none is skipped for another's having nothing. Any refused is the call's error: an answer missing its
 * arrears would read as an entity that owes nothing.
 */
export async function companyOf(api: Spinta, code: string, signal: AbortSignal): Promise<Company> {
  const registered = await registerOf(api, code, signal)
  const arrears = await arrearsOf(api, code, signal)
  const paid = await taxesOf(api, code, signal)
  if (registered.entry === null && arrears.owed === null && paid.years.length === 0) {
    throw new NoEntityError(code)
  }
  return {
    code,
    name: registered.name || arrears.name || paid.name,
    taxpayer_register: { entry: registered.entry, source: REGISTER_SOURCE },
    tax_arrears: { owed: arrears.owed, source: ARREARS_SOURCE },
    taxes_paid: { years: paid.years, source: TAXES_SOURCE },
  }
}
