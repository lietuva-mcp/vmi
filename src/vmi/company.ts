import { NoEntityError } from '#errors/no-entity-error'
import type { Source } from '#markdown'
import { arrearsOf, type Owed } from '#vmi/arrears'
import { type Entry, registerOf } from '#vmi/register'
import type { Spinta } from '#vmi/spinta'
import { taxesOf, type Year } from '#vmi/taxes'

/** The attribution CC BY 4.0 asks of an answer: each dataset it reads, in the order its parts are answered. */
export const SOURCE: Source = {
  name:
    'Valstybinė mokesčių inspekcija, Mokesčių mokėtojų registras (open data, data.gov.lt/datasets/607), ' +
    'Juridinių asmenų mokestinė nepriemoka (open data, data.gov.lt/datasets/1202) and Juridinių asmenų ' +
    'sumokėti mokesčiai (open data, data.gov.lt/datasets/673); activity names: Valstybės duomenų agentūra, ' +
    'EVRK 2 red. (open data, data.gov.lt/datasets/1927)',
  licence: 'CC BY 4.0',
}

/** One entity in VMI's open data, a part from each of its datasets. */
export type Company = {
  code: string
  name: string
  /** Its taxpayer-register entry, null where the register no longer holds it. */
  entry: Entry | null
  /** What VMI lists it as owing, null where VMI lists none. */
  owed: Owed | null
  /** The taxes it paid each year, newest first. */
  years: Year[]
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
    entry: registered.entry,
    owed: arrears.owed,
    years: paid.years,
  }
}
