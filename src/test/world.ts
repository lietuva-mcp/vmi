import { configFrom } from '#config'
import { serverFor } from '#serve'
import { Client } from '#test/client'
import { FakeApi } from '#test/fake-api'

export type World = { client: Client; api: FakeApi }

/** The pace a test's server keeps: short, so a suite of three-request calls stays quick. */
export const TEST_PACE_MS = 1

const worlds: World[] = []

/** The server under test over a fake of the API; closeWorlds ends it. */
export async function world(pace: number, env: Record<string, string>): Promise<World> {
  const api = await FakeApi.start()
  const client = new Client(serverFor({ ...configFrom(env), api: api.origin, pace }))
  await client.request('initialize', { protocolVersion: '2025-06-18', capabilities: {} })
  const made = { client, api }
  worlds.push(made)
  return made
}

/** The usual world: the test pace, nobody operating it. */
export function quick(): Promise<World> {
  return world(TEST_PACE_MS, {})
}

export async function closeWorlds(): Promise<void> {
  for (const made of worlds.splice(0)) {
    await made.client.close()
    await made.api.close()
  }
}
