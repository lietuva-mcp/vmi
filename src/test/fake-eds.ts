import { readFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { FakeSite, page } from '#test/fake-site'

/**
 * VMI's EDS web-service answers, hand-made 2026-11-29 from its WSDL and its web-service specification v2.01 (EDS was
 * down, so none could be recorded): the shapes are the WSDL's, the codes and messages the specification's.
 */
const FIXTURES = new URL('../../fixtures/eds/', import.meta.url)

/** Where the web service answers, on the real host and on the fake. */
export const WEB_SERVICE = '/EDSWebServiceUploadFile/EDSWebServiceUploadFile.asmx'

/** A made-up web-service user, its password, and the company it files for. */
export const EDS_USER = 'pavyzdys-ws'
export const EDS_PASSWORD = 'Bandymas-12!'
export const COMPANY = '300000000'

/** The id the saved upload answer gives. */
export const UPLOADED_ID = '5b0c7f3e-2a41-4d8e-9c16-0f7a2e9b4d21'
/** A file a person has confirmed, its declaration accepted. */
export const CONFIRMED_ID = '6f1c2a4e-0b7d-4c55-9e3a-2d8f1a7b9c01'
/** An id whose state EDS answers with an outage page. */
export const OUTAGE_ID = 'ffffffff-ffff-4fff-bfff-ffffffffffff'
/** An id whose state EDS answers with a SOAP fault. */
export const FAULT_ID = 'eeeeeeee-eeee-4eee-beee-eeeeeeeeeeee'
/** An id EDS has no file for. */
export const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000'

/** The forms EDS has registered, by FormDefId; any other is answered 201_BAD_FORM_NAME. */
const FORMS = [
  '{EB03E9EF-39B0-457F-8264-79E86F053009}',
  '{80A44ED9-A3F3-4D29-9F7A-CC8950308AA2}',
  '{0AC6FE8F-6B47-4A22-81C5-8D790D3212B1}',
]

const SOAP = 'application/soap+xml; charset=utf-8'

function saved(name: string): string {
  return readFileSync(new URL(name, FIXTURES), 'utf8')
}

/** A SubmitFile refusal as EDS writes one: the saved one, with another code and message. */
export function refusedUpload(code: string, message: string): string {
  return saved('SubmitFile-refused.xml')
    .replace('103_AUTHENTICATION_FAIL_BAD_PASSWORD', code)
    .replace(
      'Failas nepriimtas. Nesėkmingas autentifikavimas, nes neteisingas slaptažodis.',
      message,
    )
}

/** A CheckFileState refusal as EDS writes one: the saved one, with another code and message. */
export function refusedCheck(code: string, message: string): string {
  return saved('CheckFileState-refused.xml')
    .replace('612_NO_FILE_FOUND', code)
    .replace('Nepavyko patikrinti failo būsenos. Nerastas failas.', message)
}

function answer(response: ServerResponse, body: string, status = 200): void {
  response.writeHead(status, { 'content-type': SOAP })
  response.end(body)
}

/** The text of the first element named name in the envelope, its namespace prefix if any left out. */
export function partOf(xml: string, name: string): string | null {
  return (
    new RegExp(`<(?:\\w+:)?${name}(?:\\s[^>]*)?>([^<]*)</(?:\\w+:)?${name}>`).exec(xml)?.[1] ?? null
  )
}

type Refusal = readonly [code: string, message: string]
type SignIn = {
  refused: (code: string, message: string) => string
  user: Refusal
  password: Refusal
  app: Refusal
}

/** What each operation answers a failed sign-in with, by its check, in the specification's codes and words. */
const SIGN_IN: Record<'SubmitFile' | 'CheckFileState', SignIn> = {
  SubmitFile: {
    refused: refusedUpload,
    user: [
      '101_AUTHENTICATION_FAIL',
      'Failas nepriimtas. Nesėkmingas autentifikavimas. Nekorektiškas vartotojo vardas.',
    ],
    password: [
      '103_AUTHENTICATION_FAIL_BAD_PASSWORD',
      'Failas nepriimtas. Nesėkmingas autentifikavimas, nes neteisingas slaptažodis.',
    ],
    app: ['501_NO_APP_NAME', 'Failas nepriimtas. Nenurodytas aplikacijos vardas.'],
  },
  CheckFileState: {
    refused: refusedCheck,
    user: [
      '603_AUTHENTICATION_FAIL',
      'Nepavyko patikrinti failo būsenos. Nesėkmingas autentifikavimas, nes nekorektiškas vartotojo vardas.',
    ],
    password: [
      '605_AUTHENTICATION_FAIL_BAD_PASSWORD',
      'Nepavyko patikrinti failo būsenos. Nesėkmingas autentifikavimas, nes neteisingas slaptažodis.',
    ],
    app: [
      '613_NO_APP_NAME',
      'Nepavyko patikrinti failo būsenos. Nenurodytas aplikacijos pavadinimas.',
    ],
  },
}

/** The sign-in as the specification orders its checks, the user, the password, the program's name: why not, or null. */
function signInRefused(envelope: string, operation: keyof typeof SIGN_IN): string | null {
  const { refused, user, password, app } = SIGN_IN[operation]
  if (partOf(envelope, 'UserName') !== EDS_USER) return refused(...user)
  if (partOf(envelope, 'Password') !== EDS_PASSWORD) return refused(...password)
  if (!partOf(envelope, 'AppName')) return refused(...app)
  return null
}

/** VMI's EDS web service on 127.0.0.1: checks the sign-in as the specification says, records every call. */
export class FakeEds {
  readonly envelopes: string[] = []
  readonly contentTypes: string[] = []
  /** Every file uploaded, decoded from its base64. */
  readonly uploads: string[] = []
  readonly site: FakeSite

  private constructor(site: FakeSite) {
    this.site = site
  }

  static async start(): Promise<FakeEds> {
    let made: FakeEds | null = null
    const site = await FakeSite.start((request, response) => {
      made?.receive(request, response)
    })
    made = new FakeEds(site)
    return made
  }

  get origin(): string {
    return this.site.origin
  }

  private receive(request: IncomingMessage, response: ServerResponse): void {
    const chunks: Buffer[] = []
    request.on('data', (chunk: Buffer) => chunks.push(chunk))
    request.on('end', () => {
      const envelope = Buffer.concat(chunks).toString('utf8')
      this.envelopes.push(envelope)
      this.contentTypes.push(request.headers['content-type'] ?? '')
      if (request.url !== WEB_SERVICE) return page(response, 404, '<h1>Not Found</h1>')
      this.route(envelope, response)
    })
  }

  private route(envelope: string, response: ServerResponse) {
    const operation = /<soap12:Body><(\w+) xmlns="http:\/\/vmi\.lt\/EDSUploadFile\.wsdl">/.exec(
      envelope,
    )?.[1]
    if (operation === 'SubmitFile') return this.submit(envelope, response)
    if (operation === 'CheckFileState') return this.check(envelope, response)
    answer(response, saved('fault.xml'), 500)
  }

  private submit(envelope: string, response: ServerResponse) {
    const refusal = signInRefused(envelope, 'SubmitFile')
    if (refusal !== null) return answer(response, refusal)
    if (partOf(envelope, 'PersonCode') !== COMPANY) {
      return answer(
        response,
        refusedUpload(
          '302_BAD_PERSON_LEGAL_CODE',
          'Failas nepriimtas. Vartotojas neturi teisės teikti duomenų už nurodytą asmenį.',
        ),
      )
    }
    const file = Buffer.from(partOf(envelope, 'File') ?? '', 'base64').toString('utf8')
    this.uploads.push(file)
    if (!file.startsWith('<?xml') || !file.includes('<FFData ')) {
      return answer(
        response,
        refusedUpload(
          '002_FILE_FORMAT_NOT_VALID',
          'Failas nepriimtas. Failas nepraėjo pradinio patikrinimo, nes neteisinga failo struktūra.',
        ),
      )
    }
    const form = /<Form FormDefId="([^"]+)"/.exec(file)?.[1] ?? ''
    if (!FORMS.includes(form)) {
      return answer(
        response,
        refusedUpload(
          '201_BAD_FORM_NAME',
          'Failas nepriimtas. Nekorektiškas deklaracijos pavadinimas (Nėra tokios deklaracijos registruotos EDS).',
        ),
      )
    }
    answer(response, saved('SubmitFile.xml'))
  }

  private check(envelope: string, response: ServerResponse) {
    const refusal = signInRefused(envelope, 'CheckFileState')
    if (refusal !== null) return answer(response, refusal)
    const id = partOf(envelope, 'FileId')
    if (id === UPLOADED_ID) return answer(response, saved('CheckFileState.xml'))
    if (id === CONFIRMED_ID) return answer(response, saved('CheckFileState-confirmed.xml'))
    if (id === OUTAGE_ID)
      return page(response, 503, '<!doctype html><h1>Sistema laikinai neveikia</h1>')
    if (id === FAULT_ID) return answer(response, saved('fault.xml'), 500)
    answer(response, saved('CheckFileState-refused.xml'))
  }

  close(): Promise<void> {
    return this.site.close()
  }
}
