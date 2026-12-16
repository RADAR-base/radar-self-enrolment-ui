import 'server-only'
import { getProjectStatus as backendGetProjectStatus } from "@/lib/backend"

export interface ProjectStatus {
  projectName: string
  acceptingEnrolment: boolean
  tags: string[]
}

export type ProjectStatusResult =
  | { status: 'found', data: ProjectStatus }
  | { status: 'not_found' }
  | { status: 'unavailable' }

export async function getProjectStatus(projectId: string): Promise<ProjectStatusResult> {
  const resp = await backendGetProjectStatus(projectId)
  if (resp.status === 503) return { status: 'unavailable' }
  if (!resp.ok) return { status: 'not_found' }
  return { status: 'found', data: await resp.json() as ProjectStatus }
}
