// Client entry: takes over the composer model seat (priority -1 shadows the host seat at 0), keeps the
// /model popup consistent with it, and registers the settings page. Nothing in node_modules is touched;
// every registration is an effect-owned disposer, so disabling the plugin hands the seat back to the host.
const NS = 'model-picker-control'
const SEAT_PRIORITY = -1
const inject = ['locale', 'sessions', 'slots', 'modelDirectories', 'commandUi', 'remote']

function modelSelectable(address) {
  return address === undefined || address.mode === 'continuable'
}

/** Read-only view of the host's shared model catalog (used by the settings page, which has no session). */
function createCatalogStore(models) {
  const store = models.catalogState ?? models.catalog?.store
  const empty = { groups: [], status: 'unavailable' }
  if (store === undefined) {
    return { subscribe: () => () => {}, getSnapshot: () => empty, load: () => {} }
  }
  let lastValue
  let lastSnap = empty
  return {
    subscribe: (fn) => store.subscribe(fn),
    getSnapshot: () => {
      const s = store.getSnapshot()
      if (s.value !== lastValue || lastSnap.status !== s.status) {
        lastValue = s.value
        lastSnap = { groups: s.value?.groups ?? [], status: s.status }
      }
      return lastSnap
    },
    load: () => { (models.readCatalog ? models.readCatalog() : models.catalog.load()).catch(() => {}) },
  }
}

/**
 * Keep the /model popup in step with the picker. The popup is a host command contribution whose
 * `ui.options/onSelect` build rows with the hard-coded provider order, and `commandUi` only allows one
 * contribution per name, so the supported route (register) would throw. We wrap the live contribution's
 * `options` in place instead: same row ids (`provider/model`), so the host `onSelect` keeps working.
 * Feature-detected, fail-soft, and fully restored on dispose.
 */
function takeOverModelPopup(ctx, env) {
  const { commandUi, models, sessions, configStore, tHost } = env
  const registry = commandUi?.contributions ?? commandUi?.live?.contributions
  if (!registry) return () => {}
  let disposed = false
  const patched = new Map() // ui object -> original options
  const patch = () => {
    if (disposed) return
    const contribution = registry.get?.('model')
    const ui = contribution?.ui
    if (ui === undefined || typeof ui.options !== 'function' || patched.has(ui)) return
    const original = ui.options
    patched.set(ui, original)
    ui.options = async (session, ...rest) => {
      let state
      try {
        if (!modelSelectable(sessions.subagentAddress(session.sessionId))) return original.call(ui, session, ...rest)
        state = await models.directoryFor(session.sessionId).load()
        if (!configStore.getSnapshot().loaded) await configStore.load()
        const built = buildSections(state.groups, configStore.getConfig(), {
          families: false,
          providerLabel: (g) => (g.id === 'deepseek-account' ? tHost('provider.account') : g.name),
        })
        const currentKey = state.current === null ? undefined : modelKey(state.current.provider, state.current.model)
        const rows = popupRows(built, currentKey)
        for (const failure of state.failures) rows.push({
          id: `failure/${failure.id}`,
          label: failure.id === 'deepseek-account' ? tHost('provider.account') : failure.name,
          detail: tHost('option.loadError', { message: failure.message }),
        })
        return rows
      } catch (error) {
        // Never break the host popup: fall back to its own rows if anything above fails.
        if (state === undefined) throw error
        return original.call(ui, session, ...rest)
      }
    }
  }
  patch()
  // The host registers its /model contribution from its own inject callback, which can run after ours, and a
  // re-registration produces a fresh object. Watch the registry itself: wrap `set` so every (re)registration is
  // patched the moment it happens. If the registry is not a plain Map we can wrap, fall back to a slow re-check.
  let restoreSet
  let timer
  if (registry instanceof Map && Object.hasOwn(registry, 'set') === false) {
    const originalSet = registry.set
    registry.set = function set(key, value) {
      const result = originalSet.call(this, key, value)
      if (key === 'model') queueMicrotask(patch)
      return result
    }
    restoreSet = () => { delete registry.set }
  } else {
    timer = setInterval(patch, 2000)
  }
  return () => {
    disposed = true
    restoreSet?.()
    if (timer !== undefined) clearInterval(timer)
    for (const [ui, original] of patched) ui.options = original
    patched.clear()
  }
}

function apply(ctx) {
  // directoryFor resolves remotes on the caller's context. Pre-0.4 Cordis used dotted service keys.
  const modern = ctx.get?.('remote:session') !== undefined
  const keys = modern ? ['remote:session', 'remote:models', 'remote:subagents'] : ['remote.session']
  ctx.inject(keys, (scope) => mountPicker(scope, modern))
}

function mountPicker(ctx, modern) {
  const React_ = React
  ctx.effect(() => installStyles(document, 'picker', PICKER_CSS), 'model-picker-control: styles')
  ctx.effect(() => installStyles(document, 'settings', SETTINGS_CSS), 'model-picker-control: settings styles')
  ctx.effect(() => {
    const offZh = ctx.locale.register(NS, 'zh', MESSAGES.zh)
    const offEn = ctx.locale.register(NS, 'en', MESSAGES.en)
    return () => { offZh(); offEn() }
  }, 'model-picker-control: dictionaries')

  const tMine = ctx.locale.bind(NS)
  const tHost = ctx.locale.bind('model')
  const locale = ctx.locale
  const models = ctx.modelDirectories
  const sessions = ctx.sessions
  const configStore = createConfigStore()
  const catalogStore = createCatalogStore(models)
  configStore.load()
  catalogStore.load()

  // Agent Teams is optional. Keep the picker active as that remote service comes and goes.
  const teamMode = createExternalStore(null)
  ctx.inject(['remote', modern ? 'remote:agentTeams' : 'remote.agentTeams'], (scope) => {
    scope.effect(() => {
      teamMode.set(async (sessionId, enabled) => {
        const result = await scope.remote.agentTeams.setEnabled(sessionId, enabled)
        return result.ok ? null : result.error.message
      })
      return () => teamMode.set(null)
    }, 'model-picker-control: Agent Teams')
  })
  const env = { configStore, catalogStore, teamMode, locale, tHost, tMine, tr: tMine, models, sessions, commandUi: ctx.commandUi }

  // 1. The seat. The host uniquely owns the options child slot, so this replacement must not redeclare it.
  // Recreate the built-in Agent Team control directly in our root menu instead.
  const ModelSeat = createSeat(env)
  ctx.slots.inject('conversation.input.model', () => ctx.slots.register({
    name: 'conversation.input.model',
    priority: SEAT_PRIORITY,
    inject: (sessionId) => {
      const directory = models.directoryFor(sessionId)
      const available = modelSelectable(sessions.subagentAddress(sessionId))
      return {
        available,
        sessionId,
        directory: directory.store,
        load: () => { if (available) directory.load().catch(() => {}) },
        select: (selection) => (available ? directory.select(selection) : Promise.resolve(undefined)),
      }
    },
  }, ModelSeat))

  // 2. /model popup consistency.
  ctx.effect(() => {
    try {
      return takeOverModelPopup(ctx, env)
    } catch (error) {
      console.warn('[model-picker-control] /model popup left as the host default:', error)
      return () => {}
    }
  }, 'model-picker-control: /model popup')

  // 3. Settings page (sibling of the built-in "Models" page).
  const SettingsCore = createSettings(env)
  function SettingsInner(props) {
    React_.useSyncExternalStore((fn) => locale.subscribe(fn), () => locale.getSnapshot().revision, () => locale.getSnapshot().revision)
    return h(SettingsCore, props)
  }
  // A render error must never blank the whole settings dialog: show the message with a retry button instead.
  class SettingsBoundary extends React.Component {
    constructor(props) { super(props); this.state = { error: null } }
    static getDerivedStateFromError(error) { return { error } }
    render() {
      if (this.state.error === null) return h(SettingsInner)
      return h('div', { className: 'mpc-set', role: 'alert' },
        h('p', null, String(this.state.error && this.state.error.message || this.state.error)),
        h('button', { type: 'button', className: 'mpc-btn', onClick: () => this.setState({ error: null }) }, tMine('action.retry')))
    }
  }
  function SettingsPage() {
    return h(SettingsBoundary)
  }
  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section',
    id: 'model-picker-control',
    order: 11,
    label: () => tMine('settingsNav'),
    inject: () => ({}),
  }, SettingsPage))
}
