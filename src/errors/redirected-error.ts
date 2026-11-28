import { ToolError } from '#errors/tool-error'

/** The API sending a request elsewhere: something in between, not the API, so not followed. */
export class RedirectedError extends ToolError {
  override name = 'RedirectedError'
  constructor() {
    super('the open-data API redirected the request elsewhere, so it was not followed')
  }
}
