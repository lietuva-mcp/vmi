import { ToolError } from '#errors/tool-error'

/** EDS answering with a SOAP fault: the call itself failed there, as VMI's service says. Sent once, never retried. */
export class EdsFaultError extends ToolError {
  override name = 'EdsFaultError'
  constructor(reason: string) {
    super(`VMI's EDS failed the call (SOAP fault: ${reason}); it was sent once and is not retried`)
  }
}
