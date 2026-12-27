// Optional Chromium regression via Playwright CLI run-code --filename. Build the plugin, and
// extract the react/react-dom 18.3.1 npm tarballs into .test-team-browser/{react,react-dom} first.
// Only the DSH service inputs are simulated. This renders the built plugin with real React and DOM.
async (page) => {
  page.setDefaultTimeout(3000)
  const fixtureUrl = 'https://picker-regression.invalid/'
  await page.route(`${fixtureUrl}**`, (route) => route.request().url() === fixtureUrl
    ? route.fulfill({ contentType: 'text/html', body: '<main id="seat"></main><button id="after">After picker</button>' })
    : route.fulfill({ json: { ok: true, value: { value: {}, available: true, revision: 0 } } }))
  await page.goto(fixtureUrl)
  const pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  await page.addScriptTag({ path: '.test-team-browser/react/package/umd/react.development.js' })
  await page.addScriptTag({ path: '.test-team-browser/react-dom/package/umd/react-dom.development.js' })
  await page.evaluate(() => {
    window.__ModuleLoader__ = { load: ({ factory }) => { window.picker = factory((id) => ({ react: React, 'react-dom': ReactDOM })[id]) } }
  })
  await page.addScriptTag({ path: 'lib/client.js' })
  await page.evaluate(() => {
    const root = ReactDOM.createRoot(document.getElementById('seat'))
    const dispose = []
    let binding
    let injection
    let seat
    let removeTeam
    let reply
    function effect(start) { const stop = start(); if (typeof stop === 'function') dispose.push(stop) }
    const ctx = {
      effect,
      inject: (keys, activate) => {
        if (keys.includes('remote.session')) activate(ctx)
        else injection = activate
      },
      slots: { inject: (_name, activate) => activate(), register: (entry, Component) => {
        if (entry.name === 'conversation.input.model') seat = { entry, Component }
      } },
      locale: {
        bind: () => (key, parameters) => [key, parameters?.message].filter(Boolean).join(': '),
        register: () => () => {}, subscribe: () => () => {}, getSnapshot: () => ({ active: 'en' }),
      },
      modelDirectories: { directoryFor: () => ({ store: binding.directory, load: async () => {} }) },
      sessions: { subagentAddress: () => undefined },
      commandUi: { live: { contributions: new Map() } },
    }
    const calls = []
    window.fixture = {
      mount({ visibleModel = true, team = true, enabled = true, lastUsed = {}, listedChild = false, defer = false } = {}) {
        ReactDOM.flushSync(() => root.render(null))
        removeTeam?.()
        dispose.splice(0).reverse().forEach((stop) => stop())
        calls.length = 0
        const state = {
          status: 'ready', failures: [], error: null, pending: null,
          current: { provider: 'example', model: visibleModel ? 'visible' : 'hidden' },
          groups: [{ id: 'example', name: 'Example', models: [{ id: 'visible', name: 'Visible model' }] }],
        }
        binding = { directory: { subscribe: () => () => {}, getSnapshot: () => state } }
        picker.apply(ctx)
        if (team) {
          injection({ effect: (start) => { removeTeam = start() }, remote: { agentTeams: { setEnabled: async (id, next) => {
            calls.push([id, next])
            if (defer) return new Promise((resolve) => { reply = resolve })
            setEnabled(next)
            return { ok: true }
          } } } })
        }
        let setEnabled
        function Session() {
          const [mode, setMode] = React.useState(enabled)
          setEnabled = setMode
          return React.createElement(seat.Component, {
            ...seat.entry.inject('root-session'), locked: false,
            useSession: (select) => select({ subagent: null }),
            useSessions: (select) => select({ byId: { 'root-session': { origin: listedChild ? 'subagent' : 'root' } } }),
            useProjection: (key) => key === 'agentTeam' ? { enabled: mode } : { lastUsed },
          })
        }
        ReactDOM.flushSync(() => root.render(React.createElement(Session)))
      },
      removeTeam: () => removeTeam?.(),
      rejectPending: () => reply({ ok: false, error: { message: 'old service failure' } }),
      calls,
    }
  })
  const trigger = page.locator('.mpc-trigger')
  const team = page.getByText('team.mode.label', { exact: true })
  const dialog = page.getByRole('alertdialog')
  const failures = []
  async function check(name, run) {
    try { await run() } catch (error) { failures.push(`${name}: ${error.message}`) }
  }
  const mount = (options) => page.evaluate((input) => fixture.mount(input), options)
  const assert = (condition, message) => { if (!condition) throw new Error(message) }

  await check('Team remains reachable without a visible current model', async () => {
    await mount({ visibleModel: false })
    await trigger.click()
    await team.waitFor({ timeout: 1200 })
    await page.getByRole('menuitem', { name: /menu.model/ }).click()
    await page.getByRole('menuitemradio', { name: 'Visible model' }).press('Escape')
    await team.waitFor({ timeout: 1200 })
  })
  await check('An unavailable Team service leaves the direct model list intact', async () => {
    await mount({ visibleModel: false, team: false })
    await trigger.click()
    await page.getByRole('menuitemradio', { name: 'Visible model' }).waitFor({ timeout: 1200 })
    assert(await team.count() === 0, 'Team must not appear without its remote service')
  })
  await check('A listed subagent never gets Team mode', async () => {
    await mount({ listedChild: true })
    await trigger.click()
    await page.getByRole('menuitem', { name: /menu.model/ }).waitFor({ timeout: 1200 })
    assert(await team.count() === 0, 'Team unexpectedly appears for a subagent')
  })
  await check('Turning off after use requires confirmation, which cancels without saving', async () => {
    await mount()
    await trigger.click()
    await team.click()
    await dialog.waitFor({ timeout: 1200 })
    await dialog.getByRole('button', { name: 'team.disable.cancel' }).press('Escape')
    await dialog.waitFor({ state: 'hidden', timeout: 1200 })
    assert(await trigger.evaluate((el) => el === document.activeElement), 'focus was not restored to the trigger')
    assert((await page.evaluate(() => fixture.calls)).length === 0, 'cancel must not call the host')
  })
  await check('First-use Team toggles follow the saved session projection', async () => {
    await mount({ enabled: false, lastUsed: null })
    await trigger.click()
    const track = page.getByRole('menuitemcheckbox', { name: 'team.mode.label', checked: false }).locator('.mpc-teamSwitchTrack')
    const box = await track.boundingBox()
    assert(box?.width === 36 && box.height === 20, 'expected the full-size DSH switch')
    await track.click()
    await page.getByRole('menuitemcheckbox', { name: 'team.mode.label', checked: true }).press('Space')
    await page.getByRole('menuitemcheckbox', { name: 'team.mode.label', checked: false }).waitFor()
    assert(await dialog.count() === 0, 'turning off before first use must not ask for confirmation')
    assert(JSON.stringify(await page.evaluate(() => fixture.calls)) === '[["root-session",true],["root-session",false]]', 'both changes must address the displayed session')
  })
  await check('Confirming disables Teams and returns to the picker', async () => {
    await mount()
    await trigger.click()
    await team.click()
    await dialog.getByRole('button', { name: 'team.disable.confirm' }).click()
    await dialog.waitFor({ state: 'hidden' })
    await trigger.click()
    await page.getByRole('menuitemcheckbox', { name: 'team.mode.label', checked: false }).waitFor()
  })
  await check('Service removal closes pending confirmation and discards the old result', async () => {
    await mount({ defer: true })
    await trigger.click()
    await team.click()
    await dialog.getByRole('button', { name: 'team.disable.confirm' }).click()
    assert(JSON.stringify(await page.evaluate(() => fixture.calls)) === '[["root-session",false]]', 'must save the addressed root session')
    await page.evaluate(() => fixture.removeTeam())
    await dialog.waitFor({ state: 'hidden', timeout: 1200 })
    await page.evaluate(() => fixture.rejectPending())
    await trigger.click()
    assert(await team.count() === 0, 'Team must disappear after the service is removed')
    assert(await page.getByText('old service failure', { exact: false }).count() === 0, 'a late failure must not reach the picker')
  })
  await check('Tab leaves the Team menu item without changing the setting', async () => {
    await mount({ enabled: false })
    await trigger.click()
    const checkbox = page.getByRole('menuitemcheckbox', { name: 'team.mode.label' })
    await checkbox.press('Tab', { timeout: 1200 })
    assert(await page.locator('#after').evaluate((el) => el === document.activeElement), 'Tab should continue after the picker')
    assert((await page.evaluate(() => fixture.calls)).length === 0, 'Tab must not toggle Team mode')
  })
  if (pageErrors.length > 0) failures.push(...pageErrors)
  if (failures.length > 0) throw new Error(failures.join('\n'))
  return 'Passed 8 Team menu browser checks'
}
