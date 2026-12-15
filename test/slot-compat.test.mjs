import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const source = (name) => readFileSync(new URL(`../src/client/${name}.js`, import.meta.url), 'utf8')
const index = source('index')
const stores = source('stores')

// Exercise the real client entry and external store without a browser. Replace only the host and
// the components it would mount. Missing Cordis dependencies prevent their injection scope from running.
function startClient() {
  let seatEnv
  const { apply, inject } = runInNewContext(`${stores}\n${index}\n;({ apply, inject })`, {
    React: { Component: class {} },
    createSeat: (env) => { seatEnv = env; return () => null },
    createSettings: () => () => null,
    normalizeConfig: () => ({}),
    document: { baseURI: 'http://localhost/' },
    fetch: async () => ({ json: async () => ({ ok: true, value: {} }) }),
  })
  const registrations = []
  const injections = []
  const ctx = {
    locale: { bind: () => (key) => key },
    sessions: {},
    slots: {
      inject: (_name, activate) => activate(),
      register: (entry) => { registrations.push(entry); return () => {} },
    },
    modelDirectories: {},
    commandUi: {},
    remote: { session: {} },
    effect: () => {},
    inject: (keys, activate) => { injections.push({ keys, activate }) },
  }
  const available = (keys) => keys.every((key) => key.split('.').reduce((value, part) => value?.[part], ctx) !== undefined)
  if (available(inject)) apply(ctx)

  return {
    seat: registrations.find(({ name }) => name === 'conversation.input.model'),
    teamMode: seatEnv?.teamMode,
    provideTeams(service) {
      const cleanups = []
      ctx.remote.agentTeams = service
      for (const { keys, activate } of injections) {
        if (available(keys)) activate({ ...ctx, effect: (run) => cleanups.push(run()) })
      }
      return () => {
        for (const cleanup of cleanups.reverse()) cleanup?.()
        delete ctx.remote.agentTeams
      }
    },
  }
}

test('the custom model seat registers without Agent Teams or ownership of the host options slot', () => {
  const { seat, teamMode } = startClient()
  assert.ok(seat, 'a missing Agent Teams service must not disable the picker')
  assert.equal(seat.priority, -1)
  assert.equal(seat.children?.['conversation.input.model.options'], undefined)
  assert.equal(teamMode.getSnapshot(), null)
})

test('the Team service can appear, save a session selection, and disappear without replacing the seat', async () => {
  const client = startClient()
  const { teamMode } = client
  assert.ok(teamMode, 'the mounted seat needs a live, optional Team service')
  const calls = []
  const stop = teamMode.subscribe(() => calls.push(teamMode.getSnapshot() !== null))
  const remove = client.provideTeams({ setEnabled: async (sessionId, enabled) => {
    calls.push([sessionId, enabled])
    return enabled ? { ok: true } : { ok: false, error: { message: 'session is locked' } }
  } })
  const select = teamMode.getSnapshot()
  assert.equal(await select('root-a', true), null)
  assert.equal(await select('root-b', false), 'session is locked')
  remove()
  assert.equal(teamMode.getSnapshot(), null)
  stop()
  assert.deepEqual(calls, [true, ['root-a', true], ['root-b', false], false])
})
