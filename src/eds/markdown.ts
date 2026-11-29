import { labelled, type Source, sourceLine, table, today } from '#markdown'

/** Whose answers the account tools give: VMI's, from the company's own EDS account. */
export const ACCOUNT_SOURCE: Source = {
  name: 'Valstybinė mokesčių inspekcija, EDS web service (deklaravimas.vmi.lt)',
  licence: "the company's own account",
}

/** An account answer's last line. */
export function accountSourceLine(read: string): string {
  return sourceLine(ACCOUNT_SOURCE, read)
}

/** What a person does with an uploaded file, as VMI's page on the web service says it. */
export const CONFIRM =
  'Nothing is filed yet: within 3 days a person who may file it signs in to EDS (https://deklaravimas.vmi.lt), ' +
  'opens Deklaravimas → Patvirtinti užpildytą formą, checks it and confirms it. VMI deletes a file not confirmed ' +
  'within 3 days, and it then counts as never filed. vmi_eds_status answers its state.'

/** An uploaded declaration: what it is, whose, the fields it was sent with, and the id VMI gave it. */
export type Uploaded = {
  title: string
  taxpayer: string
  /** Label lines before the file id: the figures that matter most. */
  lines: readonly (readonly [label: string, value: string])[]
  /** Every field given or worked out: its number on the form, what it holds, its value as sent. */
  fields: readonly (readonly [number: string, meaning: string, value: string])[]
  id: string
  message: string
}

/** An upload tool's answer. */
export function uploadedMarkdown(of: Uploaded): string {
  return [
    `## ${of.title}, uploaded to VMI's EDS`,
    [
      labelled('Taxpayer', of.taxpayer),
      ...of.lines.map(([label, value]) => labelled(label, value)),
      labelled('File id', of.id),
      labelled('VMI', of.message),
    ].join('\n'),
    '### Fields',
    table(
      ['Field', 'What', 'Value'],
      of.fields.map(([number, meaning, value]) => [number, meaning, value]),
    ),
    CONFIRM,
    accountSourceLine(today()),
  ].join('\n\n')
}
