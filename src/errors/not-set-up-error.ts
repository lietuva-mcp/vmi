import { ToolError } from '#errors/tool-error'

/** The server was started without an EDS account: the steps that give it one, nothing sent to VMI. */
export class NotSetUpError extends ToolError {
  override name = 'NotSetUpError'
  constructor() {
    super(
      'This server has no EDS account: VMI_EDS_USER, VMI_EDS_PASSWORD and VMI_EDS_COMPANY_CODE are not set, so ' +
        'nothing was sent to VMI. To set them, a representative of the company (VMI offers this to legal ' +
        "entities' representatives only): 1. signs in to EDS (https://deklaravimas.vmi.lt) and acts for the " +
        'company; 2. opens Nustatymai → Mano duomenys, marks that the web service (žiniatinklio paslauga, "web ' +
        'service") will be used, and creates a user name and a password of at most 25 characters for it; 3. ' +
        'restarts this server with VMI_EDS_USER and VMI_EDS_PASSWORD set to them and VMI_EDS_COMPANY_CODE to the ' +
        "company's 9-digit code, in the MCP client's configuration, never in a chat or a repository.",
    )
  }
}
