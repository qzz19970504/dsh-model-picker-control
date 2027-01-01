import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import semver from 'semver'

const { engines, peerDependencies } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

for (const version of ['0.2.1-rc.1', '0.4.0-rc.1', '0.4.0-rc.2', '0.4.1-alpha.2']) {
  test(`DSH ${version} satisfies both the host and npm peer requirements`, () => {
    assert.ok(semver.satisfies(version, engines.dsh, { includePrerelease: true }), 'DSH loader')
    for (const [name, range] of Object.entries(peerDependencies)) {
      if (name.startsWith('@deepseek-ai/dsh-')) assert.ok(semver.satisfies(version, range), name)
    }
  })
}

test('the alpha host can provide its own Cordis without installing another copy', () => {
  assert.ok(semver.satisfies('4.3.1-alpha.3', peerDependencies['@deepseek-ai/cordis']))
})

test('npm peers do not opt into other prereleases or unsupported DSH lines', () => {
  for (const version of ['0.3.0-rc.1', '0.3.0', '0.4.1-alpha.1', '0.4.2-alpha.1', '0.5.0']) {
    for (const [name, range] of Object.entries(peerDependencies)) {
      if (name.startsWith('@deepseek-ai/dsh-')) assert.equal(semver.satisfies(version, range), false, `${name} ${version}`)
    }
  }
})
