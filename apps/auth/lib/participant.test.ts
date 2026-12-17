import { describe, expect, test } from 'vitest'
import { participantProjects, participantSubject } from './participant'

const identity = (schema_id: string, extra: any = {}) =>
  ({ id: 'kratos-id', schema_id, traits: { projects: [{ id: 'victim-study', userId: 'attacker-chosen' }] }, ...extra })

describe('participantSubject', () => {
  test('participant subject comes from metadata_public.mp_login, never traits', () => {
    expect(participantSubject(identity('subject', { metadata_public: { mp_login: 'mp-uuid' } }))).toBe('mp-uuid')
  })
  test('participant without mp_login is refused', () => {
    expect(participantSubject(identity('subject'))).toBeUndefined()
    expect(participantSubject(identity('subject', { metadata_public: {} }))).toBeUndefined()
    expect(participantSubject(identity('subject', { metadata_public: { mp_login: '' } }))).toBeUndefined()
    expect(participantSubject(identity('subject', { metadata_public: { mp_login: 42 } }))).toBeUndefined()
  })
  test('researcher subject is the identity id', () => {
    expect(participantSubject(identity('researcher'))).toBe('kratos-id')
  })
})

describe('participantProjects', () => {
  test('projects come from MP roles, not traits', () => {
    const i = identity('subject', { metadata_public: { roles: ['a:ROLE_PARTICIPANT', 'b:ROLE_PARTICIPANT', 'c:ROLE_PROJECT_ADMIN', 7] } })
    expect(participantProjects(i)).toEqual(['a', 'b'])
    expect(participantProjects(identity('subject'))).toEqual([])
  })
})
