import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { afterEach, test } from 'node:test'
import { configFrom } from '#config'
import { serverFor } from '#serve'
import { closeWorlds, quick, TEST_PACE_MS, world } from '#test/world'
import { VERSION } from '#version'

afterEach(closeWorlds)

const TELIA = { code: '121215434' }

test('the API is told who is asking, and who runs the server when someone hosts it', async () => {
  const own = await quick()
  await own.client.call('vmi_company', TELIA)
  assert.equal(own.api.agents.length, 3)
  for (const agent of own.api.agents) {
    assert.match(
      agent,
      /^lietuva-mcp-vmi\/\d+\.\d+\.\d+ \(\+https:\/\/github\.com\/lietuva-mcp\/vmi\)$/,
    )
  }

  const hosted = await world(TEST_PACE_MS, { LIETUVA_MCP_OPERATOR: 'example.com' })
  await hosted.client.call('vmi_company', TELIA)
  assert.equal(
    hosted.api.agents[0],
    `lietuva-mcp-vmi/${VERSION} (+https://github.com/lietuva-mcp/vmi; operated by example.com)`,
  )
})

test('an operator name that could forge the user agent stops the server at start', () => {
  for (const operator of ['', 'a b', 'x) Mozilla/5.0 (', 'x'.repeat(101), '-example.com']) {
    assert.throws(() => configFrom({ LIETUVA_MCP_OPERATOR: operator }), /LIETUVA_MCP_OPERATOR/)
  }
})

test('every tool is listed under its own name; only the uploads change anything', async () => {
  const { client } = await quick()
  const listed = await client.request('tools/list', {})
  type Listed = {
    name: string
    inputSchema: { required: string[] }
    annotations: { readOnlyHint: boolean }
  }
  const tools = (listed.result as { tools: Listed[] }).tools
  assert.deepEqual(
    tools.map((t) => [t.name, t.inputSchema.required, t.annotations.readOnlyHint]),
    [
      ['vmi_company', ['code'], true],
      ['vmi_eds_upload_gpm313', ['year', 'month', 'name'], false],
      ['vmi_eds_upload_fr0608', ['year', 'month', 'name'], false],
      ['vmi_eds_upload_fr0600', ['year', 'month', 'name', 'vatCode', 'deductionPercent'], false],
      ['vmi_eds_status', ['id'], true],
    ],
  )
})

test('initialize names the server and credits VMI as the source', async () => {
  const { client } = await quick()
  const answer = await client.request('initialize', { protocolVersion: '2025-11-25' })
  const result = answer.result as Record<string, unknown>
  assert.equal(result.protocolVersion, '2025-11-25')
  assert.deepEqual(result.serverInfo, { name: 'vmi', version: VERSION })
  assert.match(String(result.instructions), /Valstybinė mokesčių inspekcija/)
  assert.match(String(result.instructions), /CC BY 4\.0/)
})

test('an API that is no origin stops the server being built', () => {
  for (const api of ['', 'get.data.gov.lt', 'https://', 'mailto:someone']) {
    assert.throws(() => serverFor({ ...configFrom({}), api }), /origin/, api)
  }
})

test('what is not JSON-RPC, or a method nobody serves, is an error and the server keeps serving', async () => {
  const { client } = await quick()
  const unknown = await client.request('resources/list', {})
  assert.equal((unknown.error as { code: number }).code, -32601)
  client.send('{not json')
  const ping = await client.request('ping', {})
  assert.deepEqual(ping.result, {})
  const noTool = await client.request('tools/call', { name: 'jar_company', arguments: TELIA })
  assert.equal((noTool.error as { code: number }).code, -32602)
})

test('the version the server answers with is the one package.json publishes', async () => {
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(VERSION, pkg.version)
})
