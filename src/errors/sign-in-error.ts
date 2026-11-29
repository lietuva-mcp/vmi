import { ToolError } from '#errors/tool-error'

/**
 * VMI refused the web-service user or password, or the user is blocked, expired or has the service turned off. VMI
 * blocks the user for 30 minutes after five wrong passwords, so the server makes no further call with them: the
 * person fixes them in EDS and restarts it.
 */
export class SignInError extends ToolError {
  override name = 'SignInError'
  constructor(code: string, message: string) {
    super(
      `VMI refused the EDS web-service sign-in (${code}: ${message}). VMI blocks the user for 30 minutes after ` +
        'five wrong passwords, so this server makes no more calls with VMI_EDS_USER and VMI_EDS_PASSWORD: in EDS ' +
        '(deklaravimas.vmi.lt), Nustatymai → Mano duomenys, check that the web service is on, check the user name ' +
        'and set a new password, then restart this server with them.',
    )
  }
}
