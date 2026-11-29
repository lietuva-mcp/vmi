import { configFrom } from '#config'
import { serverFor } from '#serve'
import { Client } from '#test/client'
import { FakeApi } from '#test/fake-api'
import { COMPANY, EDS_PASSWORD, EDS_USER, FakeEds } from '#test/fake-eds'

/** The server under test, the open-data API's fake, and EDS's, which only the account tools call. */
export type World = { client: Client; api: FakeApi; eds: FakeEds }

/** The pace a test's server keeps: short, so a suite of three-request calls stays quick. */
export const TEST_PACE_MS = 1

const worlds: World[] = []

/** The server under test over fakes of the API and of EDS; env is the whole environment it starts with. */
export async function world(pace: number, env: Record<string, string>): Promise<World> {
  const api = await FakeApi.start()
  const eds = await FakeEds.start()
  const config = configFrom(env)
  const account = config.account && { ...config.account, origin: new URL(eds.origin) }
  const client = new Client(serverFor({ ...config, api: api.origin, pace, account }))
  await client.request('initialize', { protocolVersion: '2025-06-18', capabilities: {} })
  const made = { client, api, eds }
  worlds.push(made)
  return made
}

/** The usual world: the test pace, nobody operating it, no EDS account. */
export function quick(): Promise<World> {
  return world(TEST_PACE_MS, {})
}

/** The usual world with the company's EDS web-service account set. */
export function signedIn(): Promise<World> {
  return world(TEST_PACE_MS, {
    VMI_EDS_USER: EDS_USER,
    VMI_EDS_PASSWORD: EDS_PASSWORD,
    VMI_EDS_COMPANY_CODE: COMPANY,
  })
}

export async function closeWorlds(): Promise<void> {
  for (const made of worlds.splice(0)) {
    await made.client.close()
    await made.api.close()
    await made.eds.close()
  }
}
