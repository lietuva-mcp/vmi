import type { FileState, Submitted, Upload } from '#eds/eds'

/** What the account tools ask of VMI's EDS web service: answered by the account, or refused where there is none. */
export type EdsService = {
  /** Throws why no call can be sent now (no account, or one VMI refused); returns when one can. */
  ready(): void
  /** The code of the company the account files for, which every form names and SubmitFile sends; throws as ready. */
  taxpayer(): string
  submit(upload: Upload, signal: AbortSignal): Promise<Submitted>
  state(id: string, signal: AbortSignal): Promise<FileState>
}
