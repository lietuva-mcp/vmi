import { ToolError } from '#errors/tool-error'

/** VMI says the web-service user may not file for, or act for, the company VMI_EDS_COMPANY_CODE names. */
export class NotRepresentedError extends ToolError {
  override name = 'NotRepresentedError'
  constructor(company: string, code: string, message: string) {
    super(
      `VMI says this EDS web-service user may not act for ${company} (${code}: ${message}). Check ` +
        'VMI_EDS_COMPANY_CODE, and that the user was created while acting for that company in EDS; nothing was ' +
        'uploaded.',
    )
  }
}
