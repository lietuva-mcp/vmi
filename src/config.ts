import { ConfigError } from '#errors/config-error'
import { PACE_MS } from '#site/pacer'
import { VERSION } from '#version'

export type Config = {
  /** Where the open-data API answers: get.data.gov.lt, or a test's. */
  api: string
  /** The least time between two requests to the API, in milliseconds. */
  pace: number
  /** Who is asking, sent with every request rather than passing for a browser. */
  userAgent: string
  /** The company's EDS web-service account the account tools use, or null where none is set. */
  account: Account | null
}

/**
 * The web-service user name and password set in EDS (Nustatymai, Mano duomenys), and the code of the company they
 * file for, which SubmitFile sends as PersonCode and every form names.
 */
export type Account = { origin: URL; user: string; password: string; company: string }

/** The State Tax Inspectorate's open data, as data.gov.lt serves it. */
export const PRODUCTION = 'https://get.data.gov.lt'

/** Where VMI's EDS and its web service answer. */
export const EDS_ORIGIN = 'https://deklaravimas.vmi.lt'

const HOME = 'https://github.com/lietuva-mcp/vmi'

/** A name such as example.com: nothing that could close the comment and forge the rest of the header. */
const OPERATOR = /^[A-Za-z0-9][A-Za-z0-9.-]{0,99}$/

/** A legal entity's code: nine digits. */
const COMPANY_CODE = /^[1-9]\d{8}$/

/**
 * The config this process's environment describes. LIETUVA_MCP_OPERATOR is for whoever hosts the server for others:
 * their name goes into the user agent, so an API seeing many people's requests from one address knows whose they are.
 */
export function configFrom(env: Record<string, string | undefined>): Config {
  return {
    api: PRODUCTION,
    pace: PACE_MS,
    userAgent: userAgent(env.LIETUVA_MCP_OPERATOR),
    account: accountFrom(env),
  }
}

/** Unset and empty are the same: nothing given. */
function given(value: string | undefined): string | undefined {
  return value === undefined || value.trim() === '' ? undefined : value
}

/** All three set, or none: some alone are a mistake said at start, never a server half signed in. */
function accountFrom(env: Record<string, string | undefined>): Account | null {
  const user = given(env.VMI_EDS_USER)
  const password = given(env.VMI_EDS_PASSWORD)
  const company = given(env.VMI_EDS_COMPANY_CODE)
  if (user === undefined && password === undefined && company === undefined) return null
  if (user === undefined || password === undefined || company === undefined) {
    throw new ConfigError(
      'VMI_EDS_USER, VMI_EDS_PASSWORD and VMI_EDS_COMPANY_CODE go together: set all three (the web-service user ' +
        "name and password created in EDS, Nustatymai, Mano duomenys, and the company's 9-digit code) or none.",
    )
  }
  if (!COMPANY_CODE.test(company.trim())) {
    throw new ConfigError(
      "VMI_EDS_COMPANY_CODE must be the company's 9-digit code, such as 300000000.",
    )
  }
  // VMI's specification: a user name of at most 100 characters, a password of at most 25.
  if (user.length > 100 || password.length > 25) {
    throw new ConfigError(
      'VMI_EDS_USER must be at most 100 characters and VMI_EDS_PASSWORD at most 25, as VMI takes them.',
    )
  }
  return { origin: new URL(EDS_ORIGIN), user, password, company: company.trim() }
}

function userAgent(operator: string | undefined): string {
  if (operator === undefined) return `lietuva-mcp-vmi/${VERSION} (+${HOME})`
  if (!OPERATOR.test(operator)) {
    throw new ConfigError(
      'LIETUVA_MCP_OPERATOR must be a name such as example.com: letters, digits, dots and hyphens, at most 100.',
    )
  }
  return `lietuva-mcp-vmi/${VERSION} (+${HOME}; operated by ${operator})`
}
