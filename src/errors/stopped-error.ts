import { ToolError } from '#errors/tool-error'

/** A call after VMI refused the account: not sent, so a wrong password is never tried a second time. */
export class StoppedError extends ToolError {
  override name = 'StoppedError'
  constructor(first: string) {
    super(
      `not sent to VMI: ${first} Until the server is restarted with new ones, no call reaches VMI.`,
    )
  }
}
