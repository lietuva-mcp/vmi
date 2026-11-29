import type { Account } from '#config'
import type { EdsService } from '#eds/eds-service'
import { contentType, envelope, faultOf, isEnvelope, part, text } from '#eds/soap'
import { EdsError } from '#errors/eds-error'
import { EdsFaultError } from '#errors/eds-fault-error'
import { EdsRefusedError } from '#errors/eds-refused-error'
import { EdsUnreachableError } from '#errors/eds-unreachable-error'
import { EdsUnreadableError } from '#errors/eds-unreadable-error'
import { FileNotFoundError } from '#errors/file-not-found-error'
import { NotRepresentedError } from '#errors/not-represented-error'
import { SignInError } from '#errors/sign-in-error'
import { StoppedError } from '#errors/stopped-error'
import type { ToolError } from '#errors/tool-error'
import { messageOf } from '#mcp/server'
import { Pacer } from '#site/pacer'
import { VERSION } from '#version'

/** Where the web service answers, under the account's origin. */
export const WEB_SERVICE = '/EDSWebServiceUploadFile/EDSWebServiceUploadFile.asmx'

/** What the service is told the calling program is (AppName). */
const APP_NAME = `lietuva-mcp-vmi ${VERSION}`

/** Long enough for EDS to take a file; past it the call is dropped, and never sent again. */
const TIMEOUT_MS = 60_000

/** Well past any answer the two operations give, so an answer cannot fill this process's memory. */
const ANSWER_LIMIT = 1024 * 1024

/** A GUID as the WSDL's guid type writes one. */
export const FILE_ID =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/

/** The GUID .NET answers where it has none to give. */
const NO_ID = '00000000-0000-0000-0000-000000000000'

/** An 11-digit number in VMI's own message, which may be a person's code: never repeated. */
const PERSONAL_CODE = /\b[1-6]\d{10}\b/g

/**
 * The ErrorCodes, by their number, that mean VMI refused the account itself: no such user, blocked, wrong password,
 * the service turned off, the user expired, a new password needed (EDS web-service specification v2.01). After one
 * no call is sent again: five wrong passwords block the user for 30 minutes.
 */
const SIGN_IN = new Set([
  '101',
  '102',
  '103',
  '104',
  '105',
  '603',
  '604',
  '605',
  '606',
  '607',
  '609',
])

/** The user may not file for, or act for, the taxpayer named. */
const NOT_REPRESENTED = new Set(['302', '611'])

/** CheckFileState: no such file. */
const NO_FILE = '612'

/** A file to upload: the name and description EDS lists it under, and the FFData itself. */
export type Upload = { name: string; description: string; ffdata: string }

/** An uploaded file: the id VMI gave it, and VMI's message. */
export type Submitted = { id: string; message: string }

/** A file's state as CheckFileState answers it (FileStateData), every value as VMI wrote it. */
export type FileStateData = {
  code: string
  name: string
  date: string
  /** Who confirmed it in EDS, by name; their code (UserConfirmedCode) is never kept, as it may be a personal code. */
  confirmedBy: string
}

/** The declaration's state as CheckFileState answers it (DeclatationStateData), every value as VMI wrote it. */
export type DeclarationStateData = {
  code: string
  name: string
  date: string
  actualityCode: string
  actualityName: string
}

export type FileState = {
  message: string
  file: FileStateData | null
  declaration: DeclarationStateData | null
}

/** One call: its operation, its parts (the account's user name and password among them), the file id it is about. */
type Call = { operation: string; parts: string; id: string | null }

/** The block of an answer between <name> and </name>, or null where the answer has none. */
function block(xml: string, name: string): string | null {
  const pattern = new RegExp(
    `<(?:[\\w.-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w.-]+:)?${name}>`,
  )
  return pattern.exec(xml)?.[1] ?? null
}

function fileStateOf(xml: string): FileStateData | null {
  const data = block(xml, 'FileStateData')
  if (data === null) return null
  return {
    code: text(data, 'FileConfirmStateCode'),
    name: text(data, 'FileStateName'),
    date: text(data, 'FileStateDate'),
    confirmedBy: text(data, 'UserConfirmedName'),
  }
}

function declarationStateOf(xml: string): DeclarationStateData | null {
  // The WSDL spells the element DeclatationStateData, and its date DeclatationStateDate, as VMI wrote them.
  const data = block(xml, 'DeclatationStateData')
  if (data === null) return null
  return {
    code: text(data, 'DeclarationStateCode'),
    name: text(data, 'DeclarationStateName'),
    date: text(data, 'DeclatationStateDate'),
    actualityCode: text(data, 'DeclarationActualityStateCode'),
    actualityName: text(data, 'DeclarationActualityStateName'),
  }
}

/**
 * VMI's EDS web service for the company's own account: a declaration uploaded for a person to confirm in EDS, and a
 * file's state. Every call is paced and sent once. Once VMI refuses the account, no call is sent again.
 */
export class Eds implements EdsService {
  private readonly account: Account
  private readonly pacer: Pacer
  private readonly userAgent: string
  /** Why VMI refused the account, once it has: every later call is answered with it, unsent. */
  private refused: string | null = null

  constructor(account: Account, pace: number, userAgent: string) {
    this.account = account
    this.pacer = new Pacer(pace)
    this.userAgent = userAgent
  }

  ready(): void {
    if (this.refused !== null) throw new StoppedError(this.refused)
  }

  taxpayer(): string {
    this.ready()
    return this.account.company
  }

  /** Uploads the FFData for a person to confirm in EDS: the id VMI gave it, and its message. */
  async submit(upload: Upload, signal: AbortSignal): Promise<Submitted> {
    const parts =
      part('File', Buffer.from(upload.ffdata, 'utf8').toString('base64')) +
      part('FileName', upload.name) +
      part('FileDescription', upload.description) +
      part('AppName', APP_NAME) +
      part('UserName', this.account.user) +
      part('Password', this.account.password) +
      part('PersonCode', this.account.company)
    const answer = await this.call({ operation: 'SubmitFile', parts, id: null }, signal)
    const id = text(answer, 'FileId')
    if (!FILE_ID.test(id) || id === NO_ID) throw new EdsUnreadableError()
    return { id: id.toLowerCase(), message: this.clean(text(answer, 'Message')) }
  }

  async state(id: string, signal: AbortSignal): Promise<FileState> {
    const parts =
      part('FileId', id) +
      part('AppName', APP_NAME) +
      part('UserName', this.account.user) +
      part('Password', this.account.password)
    const answer = await this.call({ operation: 'CheckFileState', parts, id }, signal)
    return {
      message: this.clean(text(answer, 'Message')),
      file: fileStateOf(answer),
      declaration: declarationStateOf(answer),
    }
  }

  /** The answer of a call VMI did (Result true); anything else is thrown as what it is. */
  private async call(call: Call, signal: AbortSignal): Promise<string> {
    this.ready()
    await this.pacer.wait(signal)
    const response = await this.post(call, signal)
    const answer = await this.limited(response, signal)
    if (!isEnvelope(answer)) throw new EdsRefusedError(response.status)
    const fault = faultOf(answer)
    if (fault !== null) throw new EdsFaultError(this.clean(fault))
    if (response.status !== 200) throw new EdsRefusedError(response.status)
    const result = text(answer, 'Result')
    if (result === 'true') return answer
    if (result !== 'false') throw new EdsUnreadableError()
    throw this.failed(text(answer, 'ErrorCode'), this.clean(text(answer, 'Message')), call.id)
  }

  private async post(call: Call, signal: AbortSignal): Promise<Response> {
    try {
      return await fetch(new URL(WEB_SERVICE, this.account.origin), {
        method: 'POST',
        headers: { 'content-type': contentType(call.operation), 'user-agent': this.userAgent },
        body: envelope(call.operation, call.parts),
        redirect: 'manual',
        signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
      })
    } catch (error) {
      throw this.unreachable(error, signal)
    }
  }

  private async limited(response: Response, signal: AbortSignal): Promise<string> {
    const chunks: Uint8Array[] = []
    let size = 0
    if (response.body === null) return ''
    try {
      for await (const chunk of response.body) {
        size += chunk.byteLength
        // Leaving the loop cancels the stream: the iterator holds its lock, so cancel() itself would throw.
        if (size > ANSWER_LIMIT) throw new EdsUnreadableError()
        chunks.push(chunk)
      }
    } catch (error) {
      throw error instanceof EdsUnreadableError ? error : this.unreachable(error, signal)
    }
    return Buffer.concat(chunks).toString('utf8')
  }

  /** The caller giving up is theirs to see as it is; anything else failing the request is EDS out of reach. */
  private unreachable(error: unknown, signal: AbortSignal): unknown {
    if (signal.aborted) return error
    const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error
    return new EdsUnreachableError(messageOf(cause))
  }

  /** VMI's words with any personal code in them taken out, and the password, should VMI ever repeat it. */
  private clean(message: string): string {
    return message
      .replaceAll(this.account.password, '(the password)')
      .replace(PERSONAL_CODE, '(a personal code)')
  }

  /** The error VMI's no is answered with; one refusing the account also stops every later call. */
  private failed(code: string, message: string, id: string | null): ToolError {
    const number = /^\d{3}/.exec(code)?.[0] ?? code
    if (SIGN_IN.has(number)) {
      const error = new SignInError(code, message)
      this.refused = error.message
      return error
    }
    if (NOT_REPRESENTED.has(number))
      return new NotRepresentedError(this.account.company, code, message)
    if (number === NO_FILE && id !== null) return new FileNotFoundError(id, code, message)
    return new EdsError(code, message)
  }
}
