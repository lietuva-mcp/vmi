import { MAX_EUROS } from '#eds/args'
import type { EdsService } from '#eds/eds-service'
import { fr0600From } from '#eds/fr0600-args'
import { uploadedMarkdown } from '#eds/markdown'
import { listedAs, madeOn } from '#eds/upload'
import { ffdata } from '#ffdata/ffdata'
import {
  FR0600_FIGURES,
  FR0600_FIRST,
  FR0600_NAME_LENGTH,
  type Fr0600,
  fr0600Declaration,
  fr0600Payable,
} from '#ffdata/fr0600'
import { firstDay, lastDay, monthText } from '#ffdata/period'
import { today } from '#markdown'
import type { Tool } from '#mcp/server'

function rows(form: Fr0600): [string, string, string][] {
  const value = (figure: number | null) => String(figure ?? '')
  const figures = FR0600_FIGURES.map(({ number, key, meaning }): [string, string, string] => [
    number,
    meaning,
    value(form.figures[key]),
  ])
  const at = figures.findIndex(([number]) => number === '29')
  return [
    ...figures.slice(0, at),
    ['28', "the year's proportional VAT deduction percentage", String(form.deductionPercent)],
    ...figures.slice(at),
    [
      '36',
      'VAT payable, or refundable if negative (27 + 29 + 29A + 30 + 31 + 32 + 33 + 34 − 35), worked out',
      value(fr0600Payable(form)),
    ],
  ]
}

export function fr0600Tool(eds: EdsService): Tool {
  const figures = Object.fromEntries(
    FR0600_FIGURES.map(({ key, number, meaning }) => [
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
    name: 'vmi_eds_upload_fr0600',
    description:
      "Uploads the month's FR0600 (Pridėtinės vertės mokesčio deklaracija, version 03: the VAT return of a VAT " +
      "payer) to VMI's EDS through this company's web-service account, as an FFData file built per VMI's own " +
      "template, and answers in Markdown with the file id VMI gave it, VMI's message and every field sent. " +
      'Figures are in whole euros, as the form takes them; field 36, the VAT payable, is worked out as the form ' +
      `does. The period is the whole month (field 7), ${FR0600_FIRST} or later; field 9 is the period's own ` +
      "return, never a deregistering payer's last. Nothing is filed by this tool: a person must confirm the upload " +
      'in EDS (Deklaravimas, Patvirtinti užpildytą formą) within 3 days, or VMI deletes it. One call uploads one ' +
      'file. Without an EDS account (VMI_EDS_USER, VMI_EDS_PASSWORD and VMI_EDS_COMPANY_CODE) it answers how to ' +
      'set one up.',
    inputSchema: {
      type: 'object',
      properties: {
        year: { type: 'integer', minimum: 2026, description: 'The year of the month reported.' },
        month: { type: 'integer', minimum: 1, maximum: 12, description: 'The month reported.' },
        name: {
          type: 'string',
          maxLength: FR0600_NAME_LENGTH,
          description: "Field 1: the company's name, such as UAB Pavyzdys.",
        },
        vatCode: {
          type: 'string',
          pattern: '^(LT)?(\\d{7}|\\d{10})1\\d$',
          description: "Field 3: the company's VAT payer code, such as LT100000000011.",
        },
        revised: {
          type: 'boolean',
          description:
            'Field 8: true for a revised return (Patikslinta); left out or false for the first.',
        },
        deductionPercent: {
          type: 'integer',
          minimum: 0,
          maximum: 100,
          description:
            "Field 28: the year's proportional VAT deduction percentage; 100 where all activity is VAT-taxable.",
        },
        ...figures,
      },
      required: ['year', 'month', 'name', 'vatCode', 'deductionPercent'],
    },
    annotations: {
      title: "Upload the month's FR0600 to VMI's EDS",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    async handle(args, signal) {
      const code = eds.taxpayer()
      const day = today()
      const form = fr0600From(args, code, day)
      const file = ffdata(fr0600Declaration(form, madeOn(day)))
      const submitted = await eds.submit({ ...listedAs('FR0600', form), ffdata: file }, signal)
      const payable = fr0600Payable(form)
      const text = uploadedMarkdown({
        title: `FR0600 ${monthText(form)}`,
        taxpayer: `${form.name.toLocaleUpperCase('lt-LT')} (${form.code}, LT${form.vatCode})`,
        lines: [
          ['Period', `${firstDay(form)} to ${lastDay(form)}`],
          ['Return', form.revised ? 'revised (Patikslinta)' : 'first (Pirminė)'],
          ['VAT payable (EUR, field 36)', String(payable ?? '')],
        ],
        fields: rows(form),
        ...submitted,
      })
      return [{ type: 'text', text }]
    },
  }
}
