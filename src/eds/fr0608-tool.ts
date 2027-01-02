import { MAX_EUROS } from '#eds/args'
import type { EdsService } from '#eds/eds-service'
import { fr0608From } from '#eds/fr0608-args'
import { uploadedMarkdown } from '#eds/markdown'
import { listedAs, madeOn } from '#eds/upload'
import { ffdata } from '#ffdata/ffdata'
import {
  FR0608_FIGURES,
  FR0608_FIRST,
  FR0608_NAME_LENGTH,
  type Fr0608,
  fr0608Declaration,
  fr0608Worked,
} from '#ffdata/fr0608'
import { firstDay, lastDay, monthText } from '#ffdata/period'
import { today } from '#markdown'
import type { Tool } from '#mcp/server'

/** The fields FR0608's script works out, by number, in the form's order, and what each holds. */
const WORKED = [
  ['11', 'E11', 'supplies in all (8 + 8A + 9 + 10 + 22 + 23), worked out'],
  ['12', 'E12', 'VAT in field 8 at 21 %, worked out'],
  ['12A', 'E12A', 'VAT in field 8A at 12 %, worked out'],
  ['13', 'E13', 'VAT in field 9 at 9 %, worked out'],
  ['14', 'E14', 'VAT in field 10 at 5 %, worked out'],
  ['15', 'E15', 'VAT on supplies in all (12 + 12A + 13 + 14), worked out'],
  ['20', 'E20', 'VAT on purchases from abroad in all (16 + 17 + 18 + 19), worked out'],
  ['21', 'E21', 'VAT payable, or refundable if negative (15 + 20 − 24), worked out'],
] as const

/** Every numbered field given or worked out, in the order the form prints them. */
const ORDER = [
  '8',
  '8A',
  '9',
  '10',
  '22',
  '23',
  '11',
  '12',
  '12A',
  '13',
  '14',
  '15',
  '18',
  '19',
  '20',
  '24',
  '21',
]

function rows(form: Fr0608): [string, string, string][] {
  const worked = fr0608Worked(form)
  const given = FR0608_FIGURES.map(({ number, key, meaning }): [string, string, string] => {
    const value = form.figures[key]
    return [number, meaning, String(value ?? '')]
  })
  const derived = WORKED.map(([number, field, meaning]): [string, string, string] => {
    const value = worked[field]
    return [number, meaning, String(value ?? '')]
  })
  const all = [...given, ...derived]
  return ORDER.map((number) => all.find((row) => row[0] === number)).filter(
    (row): row is [string, string, string] => row !== undefined,
  )
}

export function fr0608Tool(eds: EdsService): Tool {
  const figures = Object.fromEntries(
    FR0608_FIGURES.map(({ key, number, meaning }) => [
      key,
      {
        type: 'integer',
        minimum: -MAX_EUROS,
        maximum: MAX_EUROS,
        description: `Field ${number}: ${meaning}, in whole euros. Leave out where none.`,
      },
    ]),
  )
  return {
    name: 'vmi_eds_upload_fr0608',
    description:
      "Uploads the month's FR0608 (PVM mokėtoju neįregistruoto asmens mokėtino PVM apyskaita, version 03: the VAT " +
      "return of a company not registered for VAT) to VMI's EDS through this company's web-service account, as an " +
      "FFData file built per VMI's own template, and answers in Markdown with the file id VMI gave it, VMI's " +
      'message and every field sent. Figures are in whole euros, as the form takes them; the fields the form ' +
      'works out itself (11, 12, 12A, 13, 14, 15, 20 and 21) are worked out the same way here. The period is the ' +
      `whole month (field 6), ${FR0608_FIRST} or later. Give at least one figure, 0 included. Nothing is filed by ` +
      'this tool: a person must confirm the upload in EDS (Deklaravimas, Patvirtinti užpildytą formą) within 3 ' +
      'days, or VMI deletes it. One call uploads one file. Without an EDS account (VMI_EDS_USER, ' +
      'VMI_EDS_PASSWORD and VMI_EDS_COMPANY_CODE) it answers how to set one up.',
    inputSchema: {
      type: 'object',
      properties: {
        year: { type: 'integer', minimum: 2026, description: 'The year of the month reported.' },
        month: { type: 'integer', minimum: 1, maximum: 12, description: 'The month reported.' },
        name: {
          type: 'string',
          maxLength: FR0608_NAME_LENGTH,
          description: "Field 1: the company's name, such as UAB Pavyzdys.",
        },
        ...figures,
      },
      required: ['year', 'month', 'name'],
    },
    annotations: {
      title: "Upload the month's FR0608 to VMI's EDS",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    async handle(args, signal) {
      const code = eds.taxpayer()
      const day = today()
      const form = fr0608From(args, code, day)
      const file = ffdata(fr0608Declaration(form, madeOn(day)))
      const submitted = await eds.submit({ ...listedAs('FR0608', form), ffdata: file }, signal)
      const payable = fr0608Worked(form).E21
      const text = uploadedMarkdown({
        title: `FR0608 ${monthText(form)}`,
        taxpayer: `${form.name.toLocaleUpperCase('lt-LT')} (${form.code})`,
        lines: [
          ['Period', `${firstDay(form)} to ${lastDay(form)}`],
          ['VAT payable (EUR, field 21)', String(payable ?? '')],
        ],
        fields: rows(form),
        ...submitted,
      })
      return [{ type: 'text', text }]
    },
  }
}
