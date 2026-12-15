import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { API_PREFIX, apply, PACKAGE_NAME } from '../lib/index.js'

const owner = { principal: { kind: 'owner' } }

// apply() loads the relay store on startup, even for settings-only requests.
const originalHome = process.env.DSH_HOME
const testHome = mkdtempSync(join(tmpdir(), 'mpc-host-'))
before(() => { process.env.DSH_HOME = testHome })
after(() => {
  if (originalHome === undefined) delete process.env.DSH_HOME
  else process.env.DSH_HOME = originalHome
  rmSync(testHome, { recursive: true, force: true })
})

// Exercise the actual registered handler. Only the Cordis services and HTTP transport are local fixtures.
function mount(connection = {}) {
  const fiber = {}
  const ns = 'model-picker-control'
  let route
  let revision = 1
  let value = { picker: { sectionOrder: ['a', 'b'] } }
  const settings = {
    configure: () => () => {},
    describe: () => [{ ns, value, revision }],
    async replace(id, next, expectedRevision) {
      assert.equal(id, ns)
      if (expectedRevision !== undefined) assert.equal(expectedRevision, revision)
      value = next
      revision++
    },
  }
  apply({
    connection, fiber,
    loader: { entries: () => [{ fiber, options: { name: PACKAGE_NAME, id: ns } }] },
    effect: (start) => start(),
    inject: (deps, start) => { if (deps.includes('settings')) start({ settings }) },
    webServer: { register: (entry) => { route = entry } },
  })
  async function post(method, payload, peer) {
    const req = Readable.from([JSON.stringify(payload)])
    req.method = 'POST'
    req.url = `${API_PREFIX}/${method}`
    const res = { setHeader() {}, end(text) { this.body = JSON.parse(text) } }
    await route.handler(req, res, peer)
    return { status: res.statusCode, ...res.body }
  }
  return { route, post }
}

test('a WebServer owner can save and reload picker settings without a second admission check', async () => {
  const { post, route } = mount()
  const picker = { sectionOrder: ['b', 'a'] }
  const saved = await post('settings.update', { picker, expectedRevision: 1 }, owner)
  assert.deepEqual(saved, { status: 200, ok: true, value: { value: picker, revision: 2, available: true } })
  assert.deepEqual(await post('settings.get', {}, owner), saved)
  assert.deepEqual(await post('family.state', {}, owner), { status: 200, ok: true, value: { cooldowns: {} } })
  assert.equal(route.auth, 'required')
})

test('a stale client cannot replace the settings without a valid expected revision', async () => {
  const { post } = mount()
  for (const expectedRevision of [undefined, null, '1', -1, 0.5]) {
    const result = await post('settings.update', { picker: {}, expectedRevision }, owner)
    assert.equal(result.status, 400)
    assert.equal(result.error.code, 'bad-request')
  }
  assert.equal((await post('settings.get', {}, owner)).value.revision, 1)
})

test('a missing or non-owner peer cannot read settings, change them or access the relay', async () => {
  const { post } = mount()
  for (const peer of [undefined, {}, { principal: { kind: 'guest' } }]) {
    for (const method of ['settings.get', 'settings.update', 'family.state']) {
      const result = await post(method, { picker: {}, expectedRevision: 1 }, peer)
      assert.equal(result.status, 403)
      assert.equal(result.error.code, 'forbidden')
    }
  }
  assert.equal((await post('settings.get', {}, owner)).value.revision, 1)
})

test('older WebServers still require successful requestRejection and cannot override a non-owner peer', async () => {
  const { post } = mount({ requestRejection: (req) => req.url.endsWith('settings.get') ? undefined : 403 })
  assert.equal((await post('settings.get', {})).status, 200)
  assert.equal((await post('settings.update', { picker: {}, expectedRevision: 1 })).status, 403)
  assert.equal((await post('settings.get', {}, { principal: { kind: 'guest' } })).status, 403)
})
