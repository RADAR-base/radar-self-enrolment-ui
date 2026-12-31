// Run with `npm test` (Node's built-in test runner; Node >= 22.18 runs .ts directly).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pointer, setInMetadataAdmin } from './metadataPatch.ts'

test('pointers escape ~ and /', () => {
  assert.equal(pointer(['study', 'a/b', 'c~d']), '/study/a~1b/c~0d')
})

test('only the value changes when its parent exists', () => {
  const metadata = { other: 1, study: { s1: { status: 'enrolled', tasks: { t1: { a: 1 } } } } }
  assert.deepEqual(setInMetadataAdmin(metadata, ['study', 's1', 'tasks', 't2'], { a: 2 }), [
    { op: 'add', path: '/metadata_admin/study/s1/tasks/t2', value: { a: 2 } },
  ])
  assert.deepEqual(setInMetadataAdmin(metadata, ['study', 's1', 'status'], 'active'), [
    { op: 'add', path: '/metadata_admin/study/s1/status', value: 'active' },
  ])
})

test('missing parents are added from the nearest existing one, guarded by a test', () => {
  const metadata = { study: { s1: { status: 'enrolled' } } }
  assert.deepEqual(setInMetadataAdmin(metadata, ['study', 's1', 'tasks', 't1'], { a: 1 }), [
    { op: 'test', path: '/metadata_admin/study/s1', value: { status: 'enrolled' } },
    { op: 'add', path: '/metadata_admin/study/s1/tasks', value: { t1: { a: 1 } } },
  ])
  assert.deepEqual(setInMetadataAdmin({ other: true }, ['study', 's2', 'status'], 'enrolled'), [
    { op: 'test', path: '/metadata_admin', value: { other: true } },
    { op: 'add', path: '/metadata_admin/study', value: { s2: { status: 'enrolled' } } },
  ])
})

test('a non-object in the way is replaced, guarded by its parent', () => {
  const metadata = { study: 'corrupt' }
  assert.deepEqual(setInMetadataAdmin(metadata, ['study', 's1', 'status'], 'enrolled'), [
    { op: 'test', path: '/metadata_admin', value: { study: 'corrupt' } },
    { op: 'add', path: '/metadata_admin/study', value: { s1: { status: 'enrolled' } } },
  ])
})

test('an identity with nothing stored gets the whole object', () => {
  for (const empty of [null, undefined]) {
    assert.deepEqual(setInMetadataAdmin(empty, ['study', 's1', 'status'], 'enrolled'), [
      { op: 'add', path: '/metadata_admin', value: { study: { s1: { status: 'enrolled' } } } },
    ])
  }
})
