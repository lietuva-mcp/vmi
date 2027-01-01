import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { configFrom } from '#config'
import { BusyError } from '#errors/busy-error'
import { MAX_QUEUE_MS, PACE_MS, Pacer } from '#site/pacer'
import { FakeSite } from '#test/fake-site'
import { closeWorlds, quick, world } from '#test/world'
import { ANSWER_LIMIT } from '#vmi/spinta'

afterEach(closeWorlds)

const TELIA = { code: '121215434' }

test('the API refusing is an error, sent once and never retried', async () => {
  for (const status of [403, 404, 429, 503]) {
    const { client, api } = await quick()
    api.refusing = status
    const answer = await client.call('vmi_company', TELIA)
    assert.equal(answer.isError, true, answer.text)
    assert.equal(
      answer.text,
      `the open-data API answered HTTP ${status}, asked once; it is not asked again`,
    )
    assert.equal(api.seen.length, 1, `${status} was asked ${api.seen.length} times`)
  }
})

// The API answers 500 to about one request in thirty, the same request a moment later answering (2026-11-26).
test('a server fault is asked once more and answered when it passes', async () => {
  for (const fault of [500, 502, 504]) {
    const { client, api } = await quick()
    api.failing = 1
    api.fault = fault
    const answer = await client.call('vmi_company', TELIA)
    assert.equal(answer.isError, false, `${fault}: ${answer.text}`)
    assert.match(answer.text, /^## Telia Lietuva, AB \(121215434\)\n/)
    assert.equal(
      api.asked('mm_registras/MokesciuMoketojas'),
      2,
      `${fault} was not asked again once`,
    )
    assert.equal(api.seen.length, 4, api.seen.join('\n'))
  }
})

test('a server fault twice in a row is an error and not asked a third time', async () => {
  const { client, api } = await quick()
  api.failing = 5
  const answer = await client.call('vmi_company', TELIA)
  assert.equal(answer.isError, true, answer.text)
  assert.match(answer.text, /failed with HTTP 500 twice in a row/)
  assert.equal(api.seen.length, 2)
})

test('a refusal after a fault says the request was sent twice', async () => {
  const { client, api } = await quick()
  api.failing = 1
  api.thenRefusing = 429
  const answer = await client.call('vmi_company', TELIA)
  assert.equal(answer.isError, true, answer.text)
  assert.match(answer.text, /HTTP 429, asked twice, the first a server fault/)
  assert.equal(api.seen.length, 2)
})

test('an answer that is no rows says the API answered it, and is not asked again', async () => {
  const { client, api } = await quick()
  api.answering = '<html><body>The URL you requested has been blocked</body></html>'
  const answer = await client.call('vmi_company', TELIA)
  assert.equal(answer.isError, true, answer.text)
  assert.match(answer.text, /^the open-data API answered something that is not its rows/)
  assert.equal(api.seen.length, 1, 'an unreadable answer was asked again')
})

test('an answer of another shape is an error, never rows it does not hold', async () => {
  for (const body of [
    '{"rows":[]}',
    '{"_data":{}}',
    '{"_data":null}',
    '[]',
    'null',
    '{"_data":[7]}',
    '{"_data":[{"pavadinimas":7}]}',
    '{"_data":[{"pavadinimas":"X","pagrindine":"taip"}]}',
  ]) {
    const { client, api } = await quick()
    api.answering = body
    const answer = await client.call('vmi_company', TELIA)
    assert.equal(answer.isError, true, `${body} answered ${answer.text}`)
    assert.match(answer.text, /not its rows/)
  }
})

test('an answer past the size limit is an error', async () => {
  const { client, api } = await quick()
  api.answering = `{"_data":[],"padding":"${'x'.repeat(ANSWER_LIMIT)}"}`
  const answer = await client.call('vmi_company', TELIA)
  assert.equal(answer.isError, true, answer.text)
  assert.match(answer.text, /not its rows/)
})

// Leaving the read's loop is what cancels the stream: an answer that never ends is cut, not read on for ever.
test('an answer that never ends is cut off at the size limit, not read to its end', async () => {
  const { client, api } = await quick()
  api.endless = true
  const started = performance.now()
  const answer = await client.call('vmi_company', TELIA)
  assert.equal(answer.isError, true, answer.text)
  assert.match(answer.text, /not its rows/)
  assert.ok(performance.now() - started < 5_000, 'the endless answer was read on')
  const until = performance.now() + 2_000
  while (!api.cut && performance.now() < until) await sleep(5)
  assert.equal(api.cut, true, 'the answer was not cut off')
  assert.equal(api.seen.length, 1, 'an answer past the limit was asked again')
})

test('the API redirecting is an error, the redirect never followed', async () => {
  const elsewhere = await FakeSite.start((_request, response) => response.end('{"_data":[]}'))
  try {
    for (const target of [
      `${elsewhere.origin}/datasets/gov/vmi/x`,
      '/datasets/gov/vmi/elsewhere',
    ]) {
      const { client, api } = await quick()
      api.redirecting = target
      const answer = await client.call('vmi_company', TELIA)
      assert.equal(answer.isError, true, answer.text)
      assert.match(answer.text, /redirected/)
      assert.equal(api.seen.length, 1, 'the redirect was followed')
    }
    assert.equal(elsewhere.seen.length, 0)
  } finally {
    await elsewhere.close()
  }
})

test('an API that cannot be reached says so', async () => {
  const { client, api } = await quick()
  await api.close()
  const answer = await client.call('vmi_company', TELIA)
  assert.equal(answer.isError, true, answer.text)
  assert.match(answer.text, /could not be reached/)
})

test('the API is asked at most once per pace, a fault asked again in its turn, the first at once', async () => {
  const { client, api } = await world(PACE_MS, {})
  api.failing = 1
  const started = performance.now()
  const answer = await client.call('vmi_company', TELIA)
  assert.equal(answer.isError, false, answer.text)
  const [first, ...rest] = api.arrived
  assert.equal(rest.length, 3, api.seen.join(' '))
  assert.ok((first ?? Number.POSITIVE_INFINITY) - started < PACE_MS, 'the first request waited')
  rest.forEach((at, i) => {
    // Held to the first call, not to the request before: one that arrives late shortens the gap after it, never this.
    const since = at - started
    assert.ok(
      since >= PACE_MS * (i + 1) - 1,
      `request ${i + 2} came ${since.toFixed(0)} ms after the first call`,
    )
  })
})

test('the API is paced at 250 ms: at 100 it answered 429 within a minute', () => {
  assert.equal(PACE_MS, 250)
  assert.equal(configFrom({}).pace, PACE_MS)
  assert.equal(configFrom({}).api, 'https://get.data.gov.lt')
})

// One agent's burst would otherwise book minutes of turns and queue every other call behind it.
test('a turn further off than the queue is refused at once and books nothing', async () => {
  const pacer = new Pacer(MAX_QUEUE_MS / 2 + 100)
  const waiting = new AbortController()
  const booked = [pacer.wait(waiting.signal), pacer.wait(waiting.signal)]
  const started = performance.now()
  await assert.rejects(pacer.wait(waiting.signal), BusyError)
  assert.ok(performance.now() - started < 50, 'refusing was not at once')
  await sleep(300)
  // Had the refused call booked its turn, this one's would be past the queue too.
  const next = pacer.wait(waiting.signal)
  const refused = await Promise.race([
    next.then(
      () => false,
      (error: unknown) => error instanceof BusyError,
    ),
    sleep(50, false),
  ])
  assert.equal(refused, false, 'the refused call booked a turn')
  waiting.abort()
  await Promise.allSettled([...booked, next])
})

test('a call the client cancels stops waiting for its turn', async () => {
  const { client } = await world(PACE_MS, {})
  await client.call('vmi_company', TELIA)
  const id = client.nextId
  const pending = client.call('vmi_company', TELIA)
  await sleep(20)
  client.notify('notifications/cancelled', { requestId: id })
  const started = performance.now()
  const answer = await pending
  assert.equal(answer.isError, true)
  assert.ok(performance.now() - started < PACE_MS / 2, 'the cancelled call still waited its turn')
})

test('a call the client cancels while the API holds its answer is answered at once', async () => {
  const { client, api } = await quick()
  let release = () => {}
  api.holding = new Promise((resolve) => {
    release = resolve
  })
  const id = client.nextId
  const pending = client.call('vmi_company', TELIA)
  await api.firstRequest()
  client.notify('notifications/cancelled', { requestId: id })
  const started = performance.now()
  const answer = await pending
  assert.equal(answer.isError, true, answer.text)
  assert.ok(performance.now() - started < 1_000, 'the cancelled call was held by the hanging API')
  assert.equal(api.seen.length, 1, 'asked on after the cancelling')
  release()
})
