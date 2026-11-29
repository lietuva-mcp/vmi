import type { FileState, Submitted } from '#eds/eds'
import type { EdsService } from '#eds/eds-service'
import { NotSetUpError } from '#errors/not-set-up-error'

/** The EDS service of a server started without an account: every call answers how to set one up. */
export class NoAccount implements EdsService {
  ready(): void {
    throw new NotSetUpError()
  }

  taxpayer(): string {
    throw new NotSetUpError()
  }

  submit(): Promise<Submitted> {
    return Promise.reject(new NotSetUpError())
  }

  state(): Promise<FileState> {
    return Promise.reject(new NotSetUpError())
  }
}
