import { ToolError } from '#errors/tool-error'

/** An EDS answer these tools cannot read: nothing in its place would claim VMI took the file or not. */
export class EdsUnreadableError extends ToolError {
  override name = 'EdsUnreadableError'
  constructor() {
    super(
      "VMI's EDS answered something these tools cannot read; it may have changed its web service",
    )
  }
}
