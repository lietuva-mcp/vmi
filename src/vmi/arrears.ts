import { amount, fieldsOf, lastBy, quoted, text } from '#vmi/fields'
import type { Spinta } from '#vmi/spinta'

/** The attribution CC BY 4.0 asks of the arrears' part of an answer. */
export const ARREARS_SOURCE =
  'Valstybinė mokesčių inspekcija, Juridinių asmenų mokestinė nepriemoka (open data, ' +
  'data.gov.lt/datasets/1202, CC BY 4.0)'

const MODEL = 'ja_nepriemokos/NepriemokosSuma'

const FIELDS =
  'select(ja_pavadinimas,nepriemoka,pradelsta_nepriemoka,atideta_nepriemoka,atideta_pradelsta,atnaujinta)'

/** The list holds one row per entity (28 457 rows, as many codes, 2026-11-28); were there more, the latest is it. */
const ARREARS_LIMIT = 10

/**
 * What VMI lists the entity as owing in declared taxes, in euros, enforcement orders left out. Overdue includes the
 * deferred part that is overdue, so the total is overdue plus deferred, less deferred_overdue.
 */
export type Owed = {
  total: number
  overdue: number
  /** Deferred under a tax loan, an aid agreement, a restructuring or solvency plan, or a settlement. */
  deferred: number
  deferred_overdue: number
  /** The day VMI last updated the entry: the amounts are VMI's as of then. */
  as_of: string
}

/** The entity's name as the list writes it, "" where it lists none, and what it owes, null where it is not listed. */
export type Arrears = { name: string; owed: Owed | null }

export async function arrearsOf(api: Spinta, code: string, signal: AbortSignal): Promise<Arrears> {
  // The list's code is a string, unlike the register's number: asked as one, or the API answers 400.
  const filter = `ja_kodas=${quoted(code)}&${FIELDS}&limit(${ARREARS_LIMIT})`
  const rows = await api.rows({ model: MODEL, filter }, rowOf, signal)
  return lastBy(rows, (r) => r.owed?.as_of ?? '') ?? { name: '', owed: null }
}

function rowOf(row: unknown): Arrears {
  const fields = fieldsOf(row)
  return {
    name: text(fields.ja_pavadinimas),
    owed: {
      total: amount(fields.nepriemoka),
      overdue: amount(fields.pradelsta_nepriemoka),
      deferred: amount(fields.atideta_nepriemoka),
      deferred_overdue: amount(fields.atideta_pradelsta),
      as_of: text(fields.atnaujinta),
    },
  }
}
