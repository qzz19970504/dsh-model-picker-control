import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { normalizeConfig } from '../src/pipeline.js'

const source = readFileSync(new URL('../src/client/stores.js', import.meta.url), 'utf8')
const snapshot = (revision, value = {}) => ({ available: true, revision, value })
const disable = (config) => ({ ...config, enabled: false })

// Only replace the transport. Exercise the actual request payload, queue and settings normalization.
function client(...responses) {
  const requests = []
  const writes = []
  const store = runInNewContext(`${source}\ncreateConfigStore()`, {
    normalizeConfig, URL, document: { baseURI: 'http://localhost/' },
    fetch: async (url, { body }) => {
      requests.push(new URL(url).pathname)
      if (url.endsWith('/settings.update')) writes.push(JSON.parse(body))
      const response = await responses.shift()
      return response instanceof Response ? response : Response.json({ ok: true, value: response })
    },
  })
  return { store, requests, writes }
}

test('the default display config cannot be saved before the first read completes', async () => {
  let complete
  const { store, writes } = client(new Promise((resolve) => { complete = resolve }))
  const pending = store.load()
  const result = await store.save(disable)
  complete(snapshot(0))
  await pending
  assert.equal(writes.length, 0)
  assert.equal(result.ok, false)
})

test('an empty HTTP 400 blocks writes; retry loads the real settings and revision zero', async () => {
  const original = { sectionOrder: ['b', 'a'] }
  const { store, writes } = client(new Response(null, { status: 400 }), snapshot(0, original), snapshot(1, disable(original)))
  await store.load()
  const blocked = await store.save(disable)
  assert.equal(writes.length, 0)
  assert.equal(blocked.ok, false)
  assert.equal(store.getSnapshot().error, 'HTTP 400')
  await store.load()
  assert.equal(store.getSnapshot().error, undefined)
  assert.equal((await store.save(disable)).ok, true)
  assert.deepEqual(writes, [{ picker: normalizeConfig(disable(original)), expectedRevision: 0 }])
  assert.equal(store.getSnapshot().revision, 1)
})

test('an unavailable or incomplete refresh preserves the last good picker and blocks edits', async () => {
  for (const invalid of [{ available: false }, { available: true, value: {} }, snapshot(1, null)]) {
    const { store, writes } = client(snapshot(0, { sectionOrder: ['b', 'a'] }), invalid)
    await store.load()
    await store.load()
    assert.deepEqual(store.getConfig().sectionOrder, ['b', 'a'])
    assert.equal(store.getSnapshot().available, false)
    assert.equal((await store.save(disable)).ok, false)
    assert.equal(writes.length, 0)
  }
})

test('conflict retry never sends a second replacement without a usable revision', async () => {
  const conflict = Response.json({ ok: false, error: { code: 'settings-conflict', message: 'conflict' } }, { status: 409 })
  const { store, writes } = client(snapshot(1), conflict, { available: false })
  await store.load()
  assert.equal((await store.save(disable)).ok, false)
  assert.deepEqual(writes.map((w) => w.expectedRevision), [1])
  assert.equal(store.getConfig().enabled, true)
})

test('the startup and settings page reads share one request and cannot race', async () => {
  const { store, requests } = client(snapshot(2, { sectionOrder: ['a'] }))
  await Promise.all([store.load(), store.load()])
  assert.deepEqual(requests, ['/model-picker-control/api/settings.get'])
  assert.equal(store.getSnapshot().available, true)
  assert.deepEqual(store.getConfig().sectionOrder, ['a'])
})

test('an incomplete save result never becomes the basis for another write', async () => {
  const { store, writes } = client(snapshot(0), { available: true, value: { enabled: false } })
  await store.load()
  assert.equal((await store.save(disable)).ok, false)
  assert.equal(store.getSnapshot().available, false)
  assert.equal((await store.save(disable)).ok, false)
  assert.equal(writes.length, 1)
})

test('a pending exit still offers discard after an incomplete save and during retry', async () => {
  const settings = readFileSync(new URL('../src/client/settings.js', import.meta.url), 'utf8')
  const view = runInNewContext(`${settings}\nthis.settingsView`, { PREVIEW_CSS: '' })
  assert.equal(typeof view, 'function', 'the exit prompt must be decided independently of the editor')
  const { store, writes } = client(snapshot(0), { available: false }, snapshot(1))
  const leave = { resume() {} }
  await store.load()
  assert.equal(view(store.getSnapshot(), null).prompt, null)
  assert.equal((await store.save(disable)).ok, false)
  assert.deepEqual({ ...view(store.getSnapshot(), leave) }, { page: 'unavailable', prompt: 'discard' })
  const retry = store.load()
  assert.deepEqual({ ...view(store.getSnapshot(), leave) }, { page: 'loading', prompt: 'discard' })
  await retry
  assert.deepEqual({ ...view(store.getSnapshot(), leave) }, { page: 'editor', prompt: 'save' })
  assert.equal(writes.length, 1)
})

test('a conflict with a valid fresh revision still rebases a change once', async () => {
  const conflict = Response.json({ ok: false, error: { code: 'settings-conflict', message: 'conflict' } }, { status: 409 })
  const fresh = { sectionOrder: ['c', 'b'] }
  const { store, writes } = client(snapshot(1), conflict, snapshot(2, fresh), snapshot(3, disable(fresh)))
  await store.load()
  assert.equal((await store.save(disable)).ok, true)
  assert.deepEqual(writes.map((w) => w.expectedRevision), [1, 2])
  assert.deepEqual(writes[1].picker.sectionOrder, fresh.sectionOrder)
})
