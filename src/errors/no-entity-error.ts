import { ToolError } from '#errors/tool-error'

/** A code none of the datasets holds: a typo, or a code from another country's register. */
export class NoEntityError extends ToolError {
  override name = 'NoEntityError'
  constructor(code: string) {
    super(
      `no legal entity has that code in VMI's open data (taxpayer register, tax arrears, taxes paid): ${code}`,
    )
  }
}
