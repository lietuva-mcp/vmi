import { amount, fieldsOf, text, whole } from '#vmi/fields'
import type { Spinta } from '#vmi/spinta'

/** The attribution CC BY 4.0 asks of the taxes' part of an answer. */
export const TAXES_SOURCE =
  'Valstybinė mokesčių inspekcija, Juridinių asmenų sumokėti mokesčiai (open data, ' +
  'data.gov.lt/datasets/673, CC BY 4.0)'

const MODEL = 'ja_mokesciai/Moketojas'

const FIELDS = 'select(pavadinimas,metai,menuo,suma)'

/** A row a year since 2021 (Telia: 6, 2026-11-28): a hundred is a century of them. */
const TAXES_LIMIT = 100

/**
 * The taxes and fees it paid into VMI's accounts in one year, from January to through_month, in euros: one total, as
 * VMI publishes no breakdown by tax. The current year is to the last month VMI has counted.
 */
export type Year = { year: number; through_month: number; amount: number }

/** The entity's name as the dataset writes it, "" where it holds none, and its years, newest first. */
export type Paid = { name: string; years: Year[] }

export async function taxesOf(api: Spinta, code: string, signal: AbortSignal): Promise<Paid> {
  // The payer is a reference to the register of legal entities, filtered by its code through it.
  const filter = `mm_kodas.ja_kodas=${code}&${FIELDS}&limit(${TAXES_LIMIT})`
  const rows = await api.rows({ model: MODEL, filter }, rowOf, signal)
  return { name: rows[0]?.name ?? '', years: latestEach(rows.map((r) => r.year)) }
}

/**
 * Each year once, newest first, as counted to its latest month: a year counted to July and again to December is
 * December's. Ordered here, not by the API: on the register of legal entities its sorting answered 500 now and then.
 */
function latestEach(rows: Year[]): Year[] {
  const sorted = rows.toSorted((a, b) => b.year - a.year || b.through_month - a.through_month)
  return sorted.filter((r, i) => sorted[i - 1]?.year !== r.year)
}

function rowOf(row: unknown): { name: string; year: Year } {
  const fields = fieldsOf(row)
  return {
    name: text(fields.pavadinimas),
    year: {
      year: whole(fields.metai),
      through_month: whole(fields.menuo),
      amount: amount(fields.suma),
    },
  }
}
