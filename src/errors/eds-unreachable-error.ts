import { ToolError } from '#errors/tool-error'

/** EDS not answering at all: down, as it is for maintenance at times, or out of reach from here. */
export class EdsUnreachableError extends ToolError {
  override name = 'EdsUnreachableError'
  constructor(cause: string) {
    super(
      `VMI's EDS (deklaravimas.vmi.lt) could not be reached (${cause}); the call was sent once and is not retried`,
    )
  }
}
