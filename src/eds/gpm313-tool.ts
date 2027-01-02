import { MAX_GPM313_EUROS } from '#eds/args'
import type { EdsService } from '#eds/eds-service'
import { gpm313From } from '#eds/gpm313-args'
import { uploadedMarkdown } from '#eds/markdown'
import { listedAs, madeOn } from '#eds/upload'
import { ffdata } from '#ffdata/ffdata'
import {
  GPM313_AMOUNTS,
  GPM313_NAME_LENGTH,
  GPM313_YEARS,
  type Gpm313,
  gpm313Declaration,
} from '#ffdata/gpm313'
import { dotCents } from '#ffdata/numbers'
import { monthText } from '#ffdata/period'
import { today } from '#markdown'
import type { Tool } from '#mcp/server'

function total(form: Gpm313, keys: readonly string[]): string {
  const given = GPM313_AMOUNTS.filter(({ key }) => keys.includes(key))
    .map(({ key }) => form.amounts[key])
    .filter((cents): cents is number => cents !== null)
  return given.length === 0 ? '' : dotCents(given.reduce((sum, cents) => sum + cents, 0))
}

const PAYOUTS = ['employmentPayouts', 'otherPayouts', 'classBPayouts']
const TAX = [
  'employmentTaxTo15th',
  'employmentTaxAfter15th',
  'otherTaxTo15th',
  'otherTaxAfter15th',
  'classBTax',
]

const AMOUNT = { type: 'number', minimum: 0, maximum: MAX_GPM313_EUROS }

export function gpm313Tool(eds: EdsService): Tool {
  const amounts = Object.fromEntries(
    GPM313_AMOUNTS.map(({ key, number, meaning }) => [
      key,
      { ...AMOUNT, description: `Field ${number}: ${meaning}, in euros. Leave out where none.` },
    ]),
  )
  return {
    name: 'vmi_eds_upload_gpm313',
    description:
      "Uploads the month's GPM313 (Mėnesinė pajamų mokesčio deklaracija, version 01) to VMI's EDS through this " +
      "company's web-service account, as an FFData file built per VMI's own template, and answers in Markdown " +
      "with the file id VMI gave it, VMI's message and every field sent. Fields 1 to 4 are the company code (the " +
      "account's), its name and the year and month; amounts are fields 5 to 12 in euros and cents. A month with " +
      'no payouts is declared with every amount left out or 0. Nothing is filed by this tool: a person must ' +
      'confirm the upload in EDS (Deklaravimas, Patvirtinti užpildytą formą) within 3 days, or VMI deletes it. ' +
      'One call uploads one file; calling again uploads another. Without an EDS account (VMI_EDS_USER, ' +
      'VMI_EDS_PASSWORD and VMI_EDS_COMPANY_CODE) it answers how to set one up.',
    inputSchema: {
      type: 'object',
      properties: {
        year: {
          type: 'integer',
          enum: [...GPM313_YEARS],
          description: "Field 3: the year reported, one VMI's template lists.",
        },
        month: {
          type: 'integer',
          minimum: 1,
          maximum: 12,
          description: 'Field 4: the month reported.',
        },
        name: {
          type: 'string',
          maxLength: GPM313_NAME_LENGTH,
          description: "Field 2: the company's name, such as UAB Pavyzdys.",
        },
        ...amounts,
      },
      required: ['year', 'month', 'name'],
    },
    annotations: {
      title: "Upload the month's GPM313 to VMI's EDS",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    async handle(args, signal) {
      const code = eds.taxpayer()
      const day = today()
      const form = gpm313From(args, code, day)
      const file = ffdata(gpm313Declaration(form, madeOn(day)))
      const submitted = await eds.submit({ ...listedAs('GPM313', form), ffdata: file }, signal)
      const text = uploadedMarkdown({
        title: `GPM313 ${monthText(form)}`,
        taxpayer: `${form.name.toLocaleUpperCase('lt-LT')} (${form.code})`,
        lines: [
          ['Payouts (EUR, fields 5, 8 and 11)', total(form, PAYOUTS)],
          ['Income tax (EUR, fields 6, 7, 9, 10 and 12)', total(form, TAX)],
        ],
        fields: GPM313_AMOUNTS.map(({ key, number, meaning }) => {
          const cents = form.amounts[key]
          return [number, meaning, cents === null ? '' : dotCents(cents)]
        }),
        ...submitted,
      })
      return [{ type: 'text', text }]
    },
  }
}
