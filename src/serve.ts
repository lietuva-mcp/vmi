import type { Config } from '#config'
import { ConfigError } from '#errors/config-error'
import { McpServer } from '#mcp/server'
import { VERSION } from '#version'
import { Spinta } from '#vmi/spinta'
import { companyTool } from '#vmi/tools'

const INSTRUCTIONS =
  "Lithuania's State Tax Inspectorate (Valstybinė mokesčių inspekcija, VMI) open data on one legal entity, from " +
  "get.data.gov.lt: vmi_company reads, by the entity's code, its entry in VMI's taxpayer register, the tax " +
  'arrears VMI lists it with, and the taxes it paid per year. The data is CC BY 4.0: name Valstybinė mokesčių ' +
  'inspekcija as its source, as the last line of every answer does.'

/** The server config describes, its one API client keeping the pace. */
export function serverFor(config: Config): McpServer {
  const api = new Spinta(originOf(config.api), config.pace, config.userAgent)
  return new McpServer({ name: 'vmi', version: VERSION, instructions: INSTRUCTIONS }, [
    companyTool(api),
  ])
}

/** The API as a URL, refused at start where it is no origin, where otherwise every call would be "unreachable". */
function originOf(api: string): URL {
  let url: URL | null = null
  try {
    url = new URL(api)
  } catch {
    // Said below, with the rest.
  }
  if (url === null || url.host === '') {
    throw new ConfigError(`the API must be an origin such as https://get.data.gov.lt, not "${api}"`)
  }
  return url
}
