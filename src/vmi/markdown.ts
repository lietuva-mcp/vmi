import { inline, labelled, sourceLine, table } from '#markdown'
import type { Owed } from '#vmi/arrears'
import { type Company, SOURCE } from '#vmi/company'
import type { Entry } from '#vmi/register'
import type { Year } from '#vmi/taxes'

/** The register entry: its label lines, then its activities and its groups, each a table where it has any. */
function register(entry: Entry | null): string[] {
  if (entry === null) return ["VMI's taxpayer register no longer holds it."]
  const lines = [
    labelled('Taxpayer types', entry.types.length === 0 ? 'none' : entry.types.join('; ')),
    labelled('Registered', entry.registered),
    labelled('Deregistered', entry.deregistered),
    labelled('VAT code', entry.vat_code),
    labelled('VAT registered', entry.vat_registered),
    labelled('VAT deregistered', entry.vat_deregistered),
  ]
  const tables: string[] = []
  if (entry.activities.length === 0) lines.push(labelled('Economic activities', 'none'))
  else {
    const rows = entry.activities.map((a) => [a.code, a.name, a.main ? 'yes' : 'no', a.since])
    tables.push(table(['EVRK code', 'Economic activity', 'Main', 'Since'], rows))
  }
  if (entry.groups.length === 0) lines.push(labelled('Taxpayer groups', 'none'))
  else {
    const rows = entry.groups.map((g) => [g.name, g.since])
    tables.push(table(['Taxpayer group', 'Since'], rows))
  }
  return [lines.join('\n'), ...tables]
}

function arrears(owed: Owed | null): string {
  if (owed === null) return 'VMI lists no tax arrears for it.'
  return [
    labelled('Total (EUR)', String(owed.total)),
    labelled('Overdue (EUR)', String(owed.overdue)),
    labelled('Deferred (EUR)', String(owed.deferred)),
    labelled('Deferred and overdue (EUR)', String(owed.deferred_overdue)),
    labelled('As of', owed.as_of),
  ].join('\n')
}

function taxes(years: Year[]): string {
  if (years.length === 0) return 'VMI lists no taxes paid by it.'
  const rows = years.map((y) => [String(y.year), String(y.through_month), String(y.amount)])
  return table(['Year', 'Through month', 'Amount (EUR)'], rows)
}

/** vmi_company's answer: its taxpayer register entry, its arrears and its taxes paid, then the datasets it read. */
export function companyMarkdown(company: Company, read: string): string {
  return [
    `## ${inline(company.name)} (${company.code})`,
    '### Taxpayer register',
    ...register(company.entry),
    '### Tax arrears',
    arrears(company.owed),
    '### Taxes paid',
    taxes(company.years),
    sourceLine(SOURCE, read),
  ].join('\n\n')
}
