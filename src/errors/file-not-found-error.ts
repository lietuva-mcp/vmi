import { ToolError } from '#errors/tool-error'

/** VMI has no file under the id for this user: another user's, or never uploaded. */
export class FileNotFoundError extends ToolError {
  override name = 'FileNotFoundError'
  constructor(id: string, code: string, message: string) {
    super(
      `VMI has no file ${id} for this web-service user (${code}: ${message}): it was uploaded by another user, or ` +
        'never uploaded.',
    )
  }
}
