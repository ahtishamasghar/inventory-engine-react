import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getHashForSection,
  getSectionMeta,
  NAV_GROUPS,
  parseSectionFromHash,
} from '../src/navigation.js'

test('navigation defines all four department-oriented groups', () => {
  assert.deepEqual(
    NAV_GROUPS.map((group) => group.label),
    ['Overview', 'Departments', 'Operations', 'System'],
  )
  const ids = NAV_GROUPS.flatMap((group) => group.items.map((item) => item.id))
  assert.deepEqual(ids, [
    'dashboard',
    'low',
    'receiving',
    'verification',
    'inventory',
    'catalog',
    'shipments',
    'qr',
    'reports',
    'activity',
    'settings',
  ])
})

test('hash parsing and section metadata resolve every route and fall back safely', () => {
  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      const hash = getHashForSection(item.id)
      assert.equal(parseSectionFromHash(hash), item.id)
      assert.equal(getSectionMeta(item.id).groupLabel, group.label)
    }
  }
  assert.equal(parseSectionFromHash(''), 'dashboard')
  assert.equal(parseSectionFromHash('#main'), 'dashboard')
  assert.equal(parseSectionFromHash('#unknown-route'), 'dashboard')
})
