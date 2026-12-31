/**
 * What a project-status response means for enrolment. Kept free of imports so it can be tested
 * with plain `node --test`.
 */
export interface ProjectStatus {
  projectName: string
  acceptingEnrolment: boolean
  tags: string[]
}

export type ProjectStatusResult =
  | { status: 'found', data: ProjectStatus }
  // The backend says there is no such project
  | { status: 'not_found' }
  // The backend couldn't be asked or failed: not the same as the study not existing
  | { status: 'unavailable' }

export async function projectStatusResult(response: Response | null): Promise<ProjectStatusResult> {
  if (response == null) return { status: 'unavailable' }
  if (response.status === 404) return { status: 'not_found' }
  if (!response.ok) return { status: 'unavailable' }
  const data = await response.json().catch(() => null)
  if (data == null || typeof data.acceptingEnrolment !== 'boolean') return { status: 'unavailable' }
  return { status: 'found', data: data as ProjectStatus }
}
