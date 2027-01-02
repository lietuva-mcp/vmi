/** A calendar month, as a form's period: field values YYYY-MM-DD for its first and last day. */
export type Month = { year: number; month: number }

/** The month as YYYY-MM. */
export function monthText(of: Month): string {
  return `${of.year}-${String(of.month).padStart(2, '0')}`
}

export function firstDay(of: Month): string {
  return `${monthText(of)}-01`
}

export function lastDay(of: Month): string {
  const day = new Date(Date.UTC(of.year, of.month, 0)).getUTCDate()
  return `${monthText(of)}-${String(day).padStart(2, '0')}`
}
