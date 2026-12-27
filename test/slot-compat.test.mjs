import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const source = (name) => readFileSync(new URL(`../src/client/${name}.js`, import.meta.url), 'utf8')
const index = source('index')
const stores = source('stores')

// Exercise the real client entry and external store without a browser. Replace only the host and
// the components it would mount. Missing Cordis dependencies prevent their injection scope from running.
function startClient({ modern = false, modelDirectories = {} } = {}) {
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
    sessions: { subagentAddress: (id) => id === 'root' ? undefined : { mode: id } },
    slots: {
      inject: (_name, activate) => activate(),
      register: (entry) => { registrations.push(entry); return () => {} },
    },
    modelDirectories,
    commandUi: {},
    remote: modern ? { session: {}, models: {}, subagents: {} } : { session: {} },
    get: (key) => modern && key.startsWith('remote:') ? ctx.remote[key.slice(7)] : undefined,
    effect: () => {},
    inject: (keys, activate) => {
      if (available(keys)) activate(ctx)
      else injections.push({ keys, activate })
    },
  }
  const available = (keys) => keys.every((key) => key.split(modern ? ':' : '.').reduce((value, part) => value?.[part], ctx) !== undefined)
  if (available(inject)) apply(ctx)

  return {
    seat: registrations.find(({ name }) => name === 'conversation.input.model'),
    catalog: seatEnv?.catalogStore,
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

test('DSH 0.4 uses the public catalog and enables only root and continuable model selection', async () => {
  const groups = [{ id: 'a', models: [] }]
  const client = startClient({ modern: true, modelDirectories: {
    catalogState: { getSnapshot: () => ({ value: { groups }, status: 'ready' }), subscribe: () => () => {} },
    readCatalog: async () => ({}),
    directoryFor: () => ({ store: {}, select: async (choice) => choice }),
  } })
  assert.ok(client.seat)
  assert.equal(client.catalog.getSnapshot().groups, groups)
  assert.equal(client.seat.inject('root').available, true)
  assert.equal(client.seat.inject('continuable').available, true)
  assert.equal(await client.seat.inject('continuable').select('choice'), 'choice')
  assert.equal(client.seat.inject('oneshot').available, false)
  client.provideTeams({ setEnabled: async () => ({ ok: true }) })
  assert.equal(typeof client.teamMode.getSnapshot(), 'function')
})

for (const modern of [true, false]) test(`/model follows the ${modern ? '0.4' : 'legacy'} registry and restores it on disposal`, async () => {
  const original = async () => ['host']
  const ui = { options: original }
  const contributions = new Map([['model', { ui }]])
  const takeOver = runInNewContext(`${index}\n;takeOverModelPopup`, {
    Map, queueMicrotask, setInterval, clearInterval,
    buildSections: (groups) => groups, popupRows: (rows) => rows,
  })
  const dispose = takeOver({}, {
    commandUi: modern ? { contributions } : { live: { contributions } },
    sessions: { subagentAddress: () => modern ? { mode: 'continuable' } : undefined },
    models: { directoryFor: () => ({ load: async () => ({ groups: ['custom'], failures: [], current: null }) }) },
    configStore: { getSnapshot: () => ({ loaded: true }), getConfig: () => ({}) },
  })
  try {
    assert.deepEqual(await ui.options({ sessionId: 's' }), ['custom'])
  } finally { dispose() }
  assert.equal(ui.options, original)
  assert.equal(Object.hasOwn(contributions, 'set'), false)
})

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

test('the Team switch opts out of DSH superellipses and uses the host switch palette', () => {
  const css = runInNewContext(`${source('styles')}\nPICKER_CSS`, { HEADING_FONT_DATA: '' })
  const rule = (selector) => css.split('\n').find((line) => line.startsWith(`${selector}{`)) ?? ''
  const track = rule('.mpc-teamSwitchTrack')
  const thumb = rule('.mpc-teamSwitchThumb')
  assert.match(track, /width:36px;/)
  assert.match(track, /height:20px;/)
  assert.match(track, /padding:2px;/)
  assert.match(track, /border-radius:999px;/)
  assert.match(thumb, /width:16px;/)
  assert.match(thumb, /height:16px;/)
  assert.match(thumb, /border-radius:50%;/)
  for (const part of [track, thumb]) assert.match(part, /corner-shape:round/)
  assert.match(track, /--dsw-alias-border-l3/)
  assert.match(thumb, /--dsw-alias-switch-thumb/)
  const on = '.mpc-teamToggle[aria-checked=true] '
  assert.match(rule(on + '.mpc-teamSwitchTrack'), /--dsw-alias-brand-primary/)
  assert.match(rule(on + '.mpc-teamSwitchThumb'), /--dsw-alias-label-primary-foreground/)
  assert.match(rule(on + '.mpc-teamSwitchThumb'), /translateX\(16px\)/)
})
