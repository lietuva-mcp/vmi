import { UnreadableError } from '#errors/unreadable-error'
import { isRecord } from '#mcp/server'

/** A row's fields, or a reference's: one that is no object is the API's shape changed. */
export function fieldsOf(row: unknown): Record<string, unknown> {
  if (!isRecord(row)) throw new UnreadableError()
  return row
}

/** A reference to another model's row, as the fields a select asked of it; null where it refers to none. */
export function joined(value: unknown): Record<string, unknown> | null {
  if (value === undefined || value === null) return null
  return fieldsOf(value)
}

/** A text field, "" where it is null or left out. */
export function text(value: unknown): string {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') throw new UnreadableError()
  return value
}

const NUMERAL = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/

/** An amount in euros, sent as a number or as a numeric string; 0 where it is left out. */
export function amount(value: unknown): number {
  if (value === undefined || value === null) return 0
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && NUMERAL.test(value)) return Number(value)
  throw new UnreadableError()
}

/** A whole number every row has, such as a year: one left out is the API's shape changed. */
export function whole(value: unknown): number {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value
  throw new UnreadableError()
}

/** A yes-or-no the register writes as 1 or 0; no where it is left out. */
export function flag(value: unknown): boolean {
  if (value === undefined || value === null || value === 0) return false
  if (value === 1) return true
  throw new UnreadableError()
}

/** A code as a Spinta string literal inside a query, escaped: a code is digits, so nothing in it can end the literal. */
export function quoted(code: string): string {
  return encodeURIComponent(`"${code}"`)
}

/** The item whose key is greatest, the first of them where several are: of dated rows, the latest. */
export function lastBy<T>(items: T[], key: (item: T) => string): T | null {
  let last: T | null = null
  for (const item of items) {
    if (last === null || key(item) > key(last)) last = item
  }
  return last
}

/** The items once each, by key, in the order first seen. */
export function onceEach<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Map<string, T>()
  for (const item of items) if (!seen.has(key(item))) seen.set(key(item), item)
  return [...seen.values()]
}
