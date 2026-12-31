"use server"
import { getProjectStatus as backendGetProjectStatus } from "@/lib/backend"
import { projectStatusResult, type ProjectStatusResult } from "./projectStatusResult"

/** Whether the study exists and accepts enrolment; 'unavailable' when that can't be found out. */
export async function getProjectStatus(projectId: string): Promise<ProjectStatusResult> {
  const response = await backendGetProjectStatus(projectId).catch((e) => {
    console.error(`Could not get the status of project ${projectId}:`, e)
    return null
  })
  if (response && !response.ok && response.status !== 404) {
    console.error(`Project status for ${projectId} failed: ${response.status}`)
  }
  return projectStatusResult(response)
}
