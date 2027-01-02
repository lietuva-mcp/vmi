import { ToolError } from '#errors/tool-error'

/** EDS answering with no SOAP envelope: an outage page, a proxy's, or a redirect. Sent once, never retried. */
export class EdsRefusedError extends ToolError {
  override name = 'EdsRefusedError'
  readonly status: number
  constructor(status: number) {
    super(
      `VMI's EDS answered HTTP ${status} and no SOAP answer, as it does when it is down; the call was sent once ` +
        'and is not retried',
    )
    this.status = status
  }
}
