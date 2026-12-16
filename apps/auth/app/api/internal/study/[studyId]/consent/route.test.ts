import { beforeEach, expect, test, vi } from 'vitest'

const { sessionIdentity, getStudyRecord } = vi.hoisted(() => ({ sessionIdentity: vi.fn(), getStudyRecord: vi.fn() }))
vi.mock('@/lib/internal', () => ({ internal: (h: any) => h, sessionIdentity }))
vi.mock('@/lib/studyRecords', () => ({ getStudyRecord }))

import { NextRequest } from 'next/server'
import { GET } from './route'

const call = () => GET(new NextRequest('http://auth/api/internal/study/paprka/consent'), { params: Promise.resolve({ studyId: 'paprka' }) })

beforeEach(() => {
  sessionIdentity.mockReset().mockResolvedValue({ id: 'k1', traits: { projects: [{ id: 'paprka', consent: { signature: 'EDITED BY PARTICIPANT' } }] } })
  getStudyRecord.mockReset()
})

test('the consent record comes from metadata_admin, never from editable traits (security M8)', async () => {
  getStudyRecord.mockResolvedValue({ status: 'enrolled', consent: { signature: 'signed at join' } })
  const res = await call()
  expect(await res.json()).toEqual({ signature: 'signed at join' })
  expect(getStudyRecord).toHaveBeenCalledWith('k1', 'paprka')
})

test('no record -> 404, even when traits carry one', async () => {
  getStudyRecord.mockResolvedValue({ status: 'enrolled' })
  expect((await call()).status).toBe(404)
})
