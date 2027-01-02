import type { Config } from '#config'
import { Eds } from '#eds/eds'
import type { EdsService } from '#eds/eds-service'
import { fr0600Tool } from '#eds/fr0600-tool'
import { fr0608Tool } from '#eds/fr0608-tool'
import { gpm313Tool } from '#eds/gpm313-tool'
import { NoAccount } from '#eds/no-account'
import { statusTool } from '#eds/status-tool'
import { ConfigError } from '#errors/config-error'
import { McpServer } from '#mcp/server'
import { VERSION } from '#version'
import { Spinta } from '#vmi/spinta'
import { companyTool } from '#vmi/tools'

const INSTRUCTIONS =
  "Lithuania's State Tax Inspectorate (Valstybinė mokesčių inspekcija, VMI). vmi_company reads VMI's open data on " +
  "one legal entity from get.data.gov.lt, by the entity's code: its entry in VMI's taxpayer register, the tax " +
  'arrears VMI lists it with, and the taxes it paid per year; the data is CC BY 4.0: name Valstybinė mokesčių ' +
  "inspekcija as its source, as the last line of every answer does. With the company's own EDS web-service " +
  'account (VMI_EDS_USER, VMI_EDS_PASSWORD and VMI_EDS_COMPANY_CODE; without them these four answer how to set it ' +
  "up), vmi_eds_upload_gpm313, vmi_eds_upload_fr0608 and vmi_eds_upload_fr0600 upload the month's declaration to " +
  'EDS and answer the file id VMI gave it, and vmi_eds_status reads its state. Nothing is ever filed by this ' +
  'server: a person must confirm each upload in EDS within 3 days, or VMI deletes it.'

/**
 * The server config describes: the open-data tool through its one paced API client, the account tools through the
 * EDS web service of the account set, or one answering how to set it up where none is.
 */
export function serverFor(config: Config): McpServer {
  const api = new Spinta(originOf(config.api), config.pace, config.userAgent)
  const eds: EdsService =
    config.account === null
      ? new NoAccount()
      : new Eds(config.account, config.pace, config.userAgent)
  return new McpServer({ name: 'vmi', version: VERSION, instructions: INSTRUCTIONS }, [
    companyTool(api),
    gpm313Tool(eds),
    fr0608Tool(eds),
    fr0600Tool(eds),
    statusTool(eds),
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
