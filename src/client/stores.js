// Client stores: persisted configuration (via the Host half's fenced route) and the WorkBuddy usage snapshot.
// External-store shape (subscribe/getSnapshot) so React reads them with useSyncExternalStore.

const API = 'model-picker-control/api/'

function routeUrl(path) {
  return new URL(path.replace(/^\/+/, ''), document.baseURI).href
}

async function call(method, payload) {
  let response
  try {
    response = await fetch(routeUrl(API + method), {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(payload ?? {}),
    })
  } catch (error) {
    const err = new Error(error instanceof Error ? error.message : String(error))
    err.code = 'network'
    throw err
  }
  let body
  try { body = await response.json() } catch { body = undefined }
  if (body === undefined || body.ok !== true) {
    const err = new Error(body?.error?.message ?? `HTTP ${response.status}`)
    err.code = body?.error?.code ?? `http-${response.status}`
    throw err
  }
  return body.value
}

function createExternalStore(initial) {
  let state = initial
  const listeners = new Set()
  return {
    getSnapshot: () => state,
    subscribe: (fn) => { listeners.add(fn); return () => { listeners.delete(fn) } },
    set(next) { if (next === state) return; state = next; for (const l of [...listeners]) l() },
  }
}

/** Persisted configuration. save() is optimistic, serialized, conflict-aware and rolls back on failure. */
function createConfigStore() {
  const store = createExternalStore({ config: normalizeConfig(undefined), revision: undefined, available: undefined, loaded: false, saving: false, error: undefined })
  let chain = Promise.resolve()
  let loading

  const patchState = (p) => store.set({ ...store.getSnapshot(), ...p })
  // The picker may display defaults while offline, but a full replacement needs a real snapshot.
  const usable = (v) => v?.available === true && Number.isSafeInteger(v.revision) && v.revision >= 0
    && v.value !== null && typeof v.value === 'object' && !Array.isArray(v.value)
  const unavailable = (config, error) => {
    patchState({ config, revision: undefined, loaded: true, available: false, saving: false, error })
    return { ok: false }
  }

  function load() {
    if (loading) return loading
    patchState({ loaded: false, available: undefined, error: undefined })
    // Startup, /model and the settings page can request the same read concurrently.
    loading = chain.then(async () => {
      try {
        const v = await call('settings.get', {})
        if (!usable(v)) return unavailable(store.getSnapshot().config)
        patchState({ config: normalizeConfig(v.value), revision: v.revision, available: true, loaded: true, error: undefined })
      } catch (error) {
        unavailable(store.getSnapshot().config, error instanceof Error ? error.message : String(error))
      }
    }).finally(() => { loading = undefined })
    return loading
  }

  /** @param change (config) => nextConfig. Resolves { ok } and never throws. */
  function save(change) {
    const run = async () => {
      const before = store.getSnapshot()
      if (!before.loaded || !before.available) return { ok: false }
      const next = normalizeConfig(change(before.config))
      if (JSON.stringify(next) === JSON.stringify(before.config)) return { ok: true, unchanged: true }
      patchState({ config: next, saving: true, error: undefined })
      const attempt = async (config, revision) => call('settings.update', { picker: config, expectedRevision: revision })
      try {
        let result
        try {
          result = await attempt(next, before.revision)
        } catch (error) {
          if (error.code !== 'settings-conflict') throw error
          // Someone else (another tab) wrote: rebase our change on the fresh value and retry once.
          const fresh = await call('settings.get', {})
          if (!usable(fresh)) return unavailable(before.config)
          const rebased = normalizeConfig(change(normalizeConfig(fresh.value)))
          result = await attempt(rebased, fresh.revision)
        }
        if (!usable(result)) return unavailable(before.config)
        patchState({ config: normalizeConfig(result.value), revision: result.revision, saving: false, error: undefined })
        return { ok: true }
      } catch (error) {
        patchState({ config: before.config, saving: false, error: error instanceof Error ? error.message : String(error) })
        return { ok: false, error }
      }
    }
    const task = chain.then(run, run)
    chain = task.then(() => undefined, () => undefined)
    return task
  }

  return { ...store, load, save, getConfig: () => store.getSnapshot().config }
}

/** Family failover state lives in the Host half (in memory): which family a session follows and which members are parked. */
const familyApi = {
  state: (sessionId) => call('family.state', { sessionId }),
  bind: (sessionId, familyId) => call('family.bind', { sessionId, familyId: familyId ?? 'none' }),
  cooldown: (payload) => call('family.cooldown', payload ?? {}),
}

// Last good model catalog + per-session selection, kept in localStorage so a cold start can paint at once
// (the host rebuilds its catalog over the network, which can take many seconds). Display only: never trusted for routing.
const CATALOG_CACHE_KEY = 'dsh-model-picker-control/catalog'
const catalogCache = (() => {
  let memo // undefined = not read yet, null = no usable cache
  const read = () => {
    if (memo === undefined) {
      try { memo = readCatalogCache(JSON.parse(localStorage.getItem(CATALOG_CACHE_KEY) ?? 'null')) ?? null } catch { memo = null }
    }
    return memo
  }
  const write = (info) => {
    try {
      memo = readCatalogCache(packCatalogCache(read(), { ...info, now: Date.now() })) ?? memo
      localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(memo))
    } catch { /* private mode or quota: the cache is only an accelerator */ }
  }
  return { read, write }
})()
