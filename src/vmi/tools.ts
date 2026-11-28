import type { Content } from '#mcp/protocol'
import type { Tool } from '#mcp/server'
import { codeFrom, EXAMPLE_CODE } from '#vmi/args'
import { companyOf } from '#vmi/company'
import type { Spinta } from '#vmi/spinta'

function json(value: unknown): Content[] {
  return [{ type: 'text', text: JSON.stringify(value) }]
}

export function companyTool(api: Spinta): Tool {
  return {
    name: 'vmi_company',
    description:
      "One Lithuanian legal entity in the State Tax Inspectorate's (VMI) open data, by its 9-digit code, in three " +
      "parts, each naming the dataset and licence it comes from. taxpayer_register.entry: its entry in VMI's " +
      'taxpayer register as it stands (taxpayer types, registration and deregistration dates, VAT code with its ' +
      'registration and deregistration dates, the economic activities it carries on by EVRK code with the main one ' +
      'marked, and the taxpayer groups it belongs to), or null where the register no longer holds it; an activity ' +
      'begun since 2025 that the open data links to no EVRK class has an empty code and name. tax_arrears.owed: ' +
      'the declared taxes VMI lists it as owing, in euros (total, overdue, deferred under a tax loan or ' +
      'restructuring, and the deferred part overdue) as of the day VMI last updated it, or null where VMI lists ' +
      'none; VMI publishes it as statistics, not as a certificate of debt. taxes_paid.years: the taxes it paid ' +
      "into VMI's accounts each year, one total with no breakdown by tax, newest first, the current year from " +
      'January to through_month. Texts are in Lithuanian, as VMI writes them. A code no dataset holds is an error.',
    inputSchema: {
      type: 'object',
      properties: {
        code: {
          type: 'string',
          pattern: '^[1-9][0-9]{8}$',
          description: `The legal entity's 9-digit code (įmonės kodas), such as ${EXAMPLE_CODE}.`,
        },
      },
      required: ['code'],
    },
    annotations: {
      title: "Read a Lithuanian company's tax data",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    async handle(args, signal) {
      return json(await companyOf(api, codeFrom(args), signal))
    },
  }
}
