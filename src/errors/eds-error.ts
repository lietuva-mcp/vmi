import { ToolError } from '#errors/tool-error'

/** VMI's web service answered that it did not do the call (Result false): said as VMI says it, never retried. */
export class EdsError extends ToolError {
  override name = 'EdsError'
  constructor(code: string, message: string) {
    super(`VMI did not do it (${code}: ${message}); the call was sent once and is not retried.`)
  }
}
