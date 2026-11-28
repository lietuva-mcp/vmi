import { ToolError } from '#errors/tool-error'

/** An entity with more rows in a dataset than one answer holds, so what it holds could not be told whole. */
export class TooManyRowsError extends ToolError {
  override name = 'TooManyRowsError'
  constructor(limit: number) {
    super(
      "VMI's taxpayer register holds more rows for it than one answer reads, so its entry could not be " +
        `told whole (${limit} in one answer)`,
    )
  }
}
