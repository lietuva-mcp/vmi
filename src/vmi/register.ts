import { TooManyRowsError } from '#errors/too-many-rows-error'
import { fieldsOf, flag, joined, lastBy, onceEach, text } from '#vmi/fields'
import type { Spinta } from '#vmi/spinta'

/** The attribution CC BY 4.0 asks of the register's part of an answer, the classifier naming its activities with it. */
export const REGISTER_SOURCE =
  'Valstybinė mokesčių inspekcija, Mokesčių mokėtojų registras (open data, data.gov.lt/datasets/607, ' +
  'CC BY 4.0); activity names: Valstybės duomenų agentūra, EVRK 2 red. (open data, ' +
  'data.gov.lt/datasets/1927, CC BY 4.0)'

const MODEL = 'mm_registras/MokesciuMoketojas'

/** The activity is a reference to the EVRK 2 classifier: its code and name are asked through it, in the same query. */
const FIELDS =
  'select(pavadinimas,ireg_data,isreg_data,tipo_aprasymas,tipas_iki,anul_tipas,pvm_kodas_pref,pvm_kodas,' +
  'pvm_iregistruota,pvm_isregistruota,ekonomine_veikla.kodas,ekonomine_veikla.pavadinimas_lt,veiklos_pradzia,' +
  'veiklos_pabaiga,veikla_anuliuota,pagrindine,grup_aprasymas,grupe_nuo,grupe_iki,grupe_anul)'

/**
 * The rows one answer holds. The register is a row per activity an entity ever had (Telia: 6, 2026-11-28), so it is
 * far past any. Reaching it is an error: the API's order would decide which activities are cut.
 */
export const REGISTER_LIMIT = 1000

/** One economic activity it carries on: its EVRK code and Lithuanian name, "" where the open data links none. */
export type Activity = { code: string; name: string; main: boolean; since: string }

/** A taxpayer group it belongs to, such as a special VAT regime, and since when. */
export type Group = { name: string; since: string }

/** An entity's entry in VMI's taxpayer register, as it stands: only what has not ended nor been annulled. */
export type Entry = {
  types: string[]
  registered: string
  deregistered: string
  vat_code: string
  vat_registered: string
  vat_deregistered: string
  activities: Activity[]
  groups: Group[]
}

type Vat = { code: string; registered: string; deregistered: string }

/** One row of the register: the entity joined with one activity, one taxpayer type and one group of its. */
type Row = {
  name: string
  registered: string
  deregistered: string
  /** The taxpayer type, "" where it ended or was annulled. */
  type: string
  vat: Vat
  activity: Activity | null
  group: Group | null
}

/** The entity's name as the register writes it, "" where it holds none, and its entry, null where it holds none. */
export type Registered = { name: string; entry: Entry | null }

export async function registerOf(
  api: Spinta,
  code: string,
  signal: AbortSignal,
): Promise<Registered> {
  const filter = `ja_kodas=${code}&${FIELDS}&limit(${REGISTER_LIMIT})`
  const rows = await api.rows({ model: MODEL, filter }, rowOf, signal)
  if (rows.length >= REGISTER_LIMIT) throw new TooManyRowsError(REGISTER_LIMIT)
  const latest = lastBy(rows, (r) => r.registered)
  if (latest === null) return { name: '', entry: null }
  const vat = lastBy(
    rows.map((r) => r.vat),
    (v) => v.registered,
  )
  return {
    name: latest.name,
    entry: {
      types: onceEach(
        rows.map((r) => r.type).filter((t) => t !== ''),
        (t) => t,
      ).toSorted(),
      registered: latest.registered,
      deregistered: latest.deregistered,
      vat_code: vat?.code ?? '',
      vat_registered: vat?.registered ?? '',
      vat_deregistered: vat?.deregistered ?? '',
      activities: activitiesOf(rows),
      groups: onceEach(
        rows.flatMap((r) => r.group ?? []),
        (g) => g.name,
      ),
    },
  }
}

/** Its activities once each, the main one first: the register can repeat one over several of its rows. */
function activitiesOf(rows: Row[]): Activity[] {
  const activities = onceEach(
    rows.flatMap((r) => r.activity ?? []),
    (a) => `${a.code}|${a.main}|${a.since}`,
  )
  return activities.toSorted(
    (a, b) => Number(b.main) - Number(a.main) || a.code.localeCompare(b.code),
  )
}

function rowOf(row: unknown): Row {
  const fields = fieldsOf(row)
  const typeEnded = text(fields.tipas_iki) !== '' || text(fields.anul_tipas) !== ''
  return {
    name: text(fields.pavadinimas),
    registered: text(fields.ireg_data),
    deregistered: text(fields.isreg_data),
    type: typeEnded ? '' : text(fields.tipo_aprasymas),
    vat: vatOf(fields),
    activity: activityOf(fields),
    group: groupOf(fields),
  }
}

function vatOf(fields: Record<string, unknown>): Vat {
  const code = text(fields.pvm_kodas)
  return {
    code: code === '' ? '' : `${text(fields.pvm_kodas_pref)}${code}`,
    registered: text(fields.pvm_iregistruota),
    deregistered: text(fields.pvm_isregistruota),
  }
}

/**
 * The row's activity while it is carried on. Its classifier entry is null for some begun since 2025, when EVRK 2.1
 * came in: the open data links them to no EVRK 2 class, so their code and name are "" rather than the activity gone.
 */
function activityOf(fields: Record<string, unknown>): Activity | null {
  if (text(fields.veiklos_pabaiga) !== '' || text(fields.veikla_anuliuota) !== '') return null
  const evrk = joined(fields.ekonomine_veikla)
  const since = text(fields.veiklos_pradzia)
  // A row with neither a class nor a start carries no activity at all.
  if (evrk === null && since === '') return null
  return {
    code: text(evrk?.kodas),
    name: text(evrk?.pavadinimas_lt),
    main: flag(fields.pagrindine),
    since,
  }
}

/** The row's group while it belongs to it: none where the row has no group, or it ended or was annulled. */
function groupOf(fields: Record<string, unknown>): Group | null {
  const name = text(fields.grup_aprasymas)
  const ended = text(fields.grupe_iki) !== '' || text(fields.grupe_anul) !== ''
  if (name === '' || ended) return null
  return { name, since: text(fields.grupe_nuo) }
}
