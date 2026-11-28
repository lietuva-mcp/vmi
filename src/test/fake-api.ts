import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { setTimeout as sleep } from 'node:timers/promises'
import { FakeSite, json, page, redirect } from '#test/fake-site'

/** The API's own answers, saved from get.data.gov.lt (2026-11-28), by dataset and company code. */
const FIXTURES = new URL('../../fixtures/', import.meta.url)

/** A code nobody holds: what the API answered for it is every dataset's empty answer. */
export const UNKNOWN = '111111111'

/** A code whose taxpayer-register entry is a thousand rows: Telia's first, over and over. */
export const OVERSIZED = '300000001'

const PREFIX = '/datasets/gov/vmi/'

/** The code a query filters on: the taxpayer register's number, the arrears' string, or the payer's code. */
const CODE = /(?:^|&)(?:mm_kodas\.)?ja_kodas="?(\d+)"?(?:&|$)/

/** What the API answered for this dataset and code, or what it answers for a code nobody holds. */
function saved(dataset: string, code: string): string {
  const file = new URL(`${dataset}/${code}.json`, FIXTURES)
  if (code === OVERSIZED && dataset === 'mm_registras') return oversized()
  return readFileSync(
    existsSync(file) ? file : new URL(`${dataset}/${UNKNOWN}.json`, FIXTURES),
    'utf8',
  )
}

function oversized(): string {
  const telia = JSON.parse(saved('mm_registras', '121215434')) as { _data: unknown[] }
  return JSON.stringify({ _data: Array.from({ length: 1000 }, () => telia._data[0]) })
}

/** data.gov.lt's API on 127.0.0.1, answering the saved answers, every query recorded. */
export class FakeApi {
  /** Each query as dataset/Model?filter, its escapes decoded. */
  readonly seen: string[] = []
  /** Each query as sent, before its escapes are decoded. */
  readonly raw: string[] = []
  /** When each request arrived, by performance.now(). */
  readonly arrived: number[] = []
  /** The status every request is answered with instead of rows, when not 0. */
  refusing = 0
  /** How many requests in a row are answered fault before rows are, as the real API does now and then. */
  failing = 0
  fault = 500
  /** The status answered once failing runs out, instead of rows, when not 0. */
  thenRefusing = 0
  /** The request, counted from 1, from which on every request is answered 429, when not 0. */
  refusingFrom = 0
  /** A body answered to every request in place of rows: an outage page, or an API that changed its shape. */
  answering: string | null = null
  /** Where every request is redirected to, when set. */
  redirecting: string | null = null
  /** While set, every request is held until it settles: an API that hangs. */
  holding: Promise<void> | null = null
  /** While set, every answer is a body that never ends, sent as fast as the client reads it. */
  endless = false
  /** Whether an endless answer was cut off by the client before it ended. */
  cut = false
  private site: FakeSite | null = null

  static async start(): Promise<FakeApi> {
    const api = new FakeApi()
    api.site = await FakeSite.start((request, response) => api.serve(request, response))
    return api
  }

  get origin(): string {
    return this.site?.origin ?? ''
  }

  get agents(): string[] {
    return this.site?.agents ?? []
  }

  /** Once a request has arrived; past two seconds without one, the test fails rather than hangs. */
  async firstRequest(): Promise<void> {
    const until = performance.now() + 2_000
    while (this.seen.length === 0) {
      if (performance.now() > until) assert.fail('the API was never asked')
      await sleep(5)
    }
  }

  /** How many queries held fragment, decoded. */
  asked(fragment: string): number {
    return this.seen.filter((q) => q.includes(fragment)).length
  }

  close(): Promise<void> {
    return this.site?.close() ?? Promise.resolve()
  }

  private serve(request: IncomingMessage, response: ServerResponse): void {
    const target = request.url ?? '/'
    const at = target.indexOf('?')
    const raw = at < 0 ? '' : target.slice(at + 1)
    const model = (at < 0 ? target : target.slice(0, at)).replace(PREFIX, '')
    let query: string
    try {
      query = decodeURIComponent(raw.replaceAll('+', ' '))
    } catch {
      page(response, 400, '')
      return
    }
    this.seen.push(`${model}?${query}`)
    this.raw.push(raw)
    this.arrived.push(performance.now())
    if (this.holding === null) {
      this.answer(response, model, query)
      return
    }
    void this.holding.then(() => {
      if (!response.destroyed) this.answer(response, model, query)
    })
  }

  private answer(response: ServerResponse, model: string, query: string): void {
    const refused = this.refusingFrom !== 0 && this.seen.length >= this.refusingFrom
    if (this.redirecting !== null) redirect(response, this.redirecting)
    else if (this.refusing !== 0) page(response, this.refusing, '')
    else if (refused) page(response, 429, '')
    // Counted down only once past a refusal, so a fault's count is the faults answered.
    else if (this.failing-- > 0) page(response, this.fault, '')
    else if (this.thenRefusing !== 0) page(response, this.thenRefusing, '')
    else if (this.answering !== null) page(response, 200, this.answering)
    else if (this.endless) this.forever(response)
    else json(response, saved(model.split('/')[0] ?? '', CODE.exec(query)?.[1] ?? UNKNOWN))
  }

  /** A JSON answer that never ends: rows of padding for as long as the client keeps reading. */
  private forever(response: ServerResponse): void {
    response.writeHead(200, { 'content-type': 'application/json' })
    response.on('close', () => {
      if (!response.writableEnded) this.cut = true
    })
    const row = `{"pavadinimas":"${'x'.repeat(64 * 1024)}"},`
    const more = () => {
      while (!response.destroyed && response.write(row)) {
        // Written until the socket's buffer is full; drain calls back for more.
      }
    }
    response.on('drain', more)
    response.write('{"_data":[')
    more()
  }
}
