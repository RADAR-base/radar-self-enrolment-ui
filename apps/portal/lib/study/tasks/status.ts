"use server"
import { ArmtStatus } from "./types"
import { ActiveTaskResponse } from "../../armt/response/response.interface"
import StudyProtocolRepository from "../protocol/repository"
import { getStudyTask, getStudyTasks } from "@/lib/backend"
import { taskCompletedAt } from "./completion"

/** Stored tasks by ID: full responses or { completedAt } markers (see ./completion). */
export async function getExistingTasks(studyId: string, userId: string) {
  const resp = await getStudyTasks(studyId, userId)
  if (!resp.ok) return {} as {[key: string]: ActiveTaskResponse | { completedAt: string }}
  return await resp.json() as {[key: string]: ActiveTaskResponse | { completedAt: string }}
}

export async function getExistingTask(studyId: string, userId: string, taskId: string) {
  const resp = await getStudyTask(studyId, userId, taskId)
  if (!resp.ok) return undefined
  return await resp.json()
}

export async function allTaskStatus(studyId: string, userId: string): Promise<{[key: string]: ArmtStatus} | null> {
  const registery: StudyProtocolRepository = new StudyProtocolRepository()
  const protocol = await registery.getStudyProtocol(studyId)
  if (protocol == undefined) {
    return null
  }
  const existingTasks = await getExistingTasks(studyId, userId)
  let status: {[key: string]: ArmtStatus} = {}

  for (let index = 0; index < protocol.protocols.length; index++) {
    const armt = protocol.protocols[index]
    status[armt.id] = {
      id: armt.id,
      due: !(armt.id in existingTasks),
      lastCompleted: (armt.id in existingTasks) ? taskCompletedAt(existingTasks[armt.id]) : undefined
    }
  }
  return status
}
