import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import semver from 'semver'

const { engines, peerDependencies } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const dshPeers = ['client-locale', 'client-ui-model-selection', 'client-ui-slots', 'host-webserver', 'settings']
  .map((suffix) => `@deepseek-ai/dsh-${suffix}`)

for (const version of ['0.2.1-rc.1', '0.4.0-rc.1', '0.4.0-rc.2', '0.4.1-alpha.2']) {
  test(`DSH ${version} satisfies both the host and npm peer requirements`, () => {
    assert.ok(semver.satisfies(version, engines.dsh, { includePrerelease: true }), 'DSH loader')
    for (const name of dshPeers) {
      assert.ok(semver.satisfies(version, peerDependencies[name]), name)
    }
  })
}

test('both rc.2 and alpha.2 can provide their own Cordis', () => {
  for (const version of ['4.3.0', '4.3.1-alpha.3']) {
    assert.ok(semver.satisfies(version, peerDependencies['@deepseek-ai/cordis']), version)
  }
})

test('npm peers do not opt into other prereleases or unsupported DSH lines', () => {
  for (const version of ['0.3.0-rc.1', '0.3.0', '0.4.1-alpha.1', '0.4.2-alpha.1', '0.5.0']) {
    for (const name of dshPeers) {
      assert.equal(semver.satisfies(version, peerDependencies[name]), false, `${name} ${version}`)
    }
  }
})
