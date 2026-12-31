/**
 * A completed questionnaire as platform-backend's questionnaire-responses endpoint takes it
 * (data-service encodes it as an org.radarcns.active.questionnaire.Questionnaire record):
 * times in seconds, answers as an ordered list of number or string values.
 * Kept free of imports so it can be tested with plain `node --test`.
 */

export interface QuestionnaireResponseRequest {
  name: string
  version: string
  time: number
  timeCompleted: number
  answers: { questionId: string, value: number | string, startTime: number, endTime: number }[]
}

/** A value the record can hold, or undefined to leave the question out (unanswered). */
function answerValue(value: unknown): number | string | undefined {
  if (value === null || value === undefined || value === '') return undefined
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (typeof value === 'string') return value
  if (typeof value === 'boolean') return value ? 1 : 0
  if (Array.isArray(value)) {
    const parts = value.filter((v) => v !== null && v !== undefined && v !== '').map(String)
    return parts.length > 0 ? parts.join(',') : undefined
  }
  return JSON.stringify(value)
}

/**
 * The request for a task the participant completed at `completedAt`. The portal doesn't time
 * each question, so every answer gets the task's start and completion times. Returns null
 * when nothing was answered (the record needs at least one answer).
 */
export function toQuestionnaireResponse(
  task: { name: string, version?: string, time: number, answers: { [id: string]: unknown } },
  fallbackVersion: string,
  completedAt: Date = new Date(),
): QuestionnaireResponseRequest | null {
  const start = task.time / 1000
  const end = Math.max(start, completedAt.getTime() / 1000)
  const answers = Object.entries(task.answers ?? {}).flatMap(([questionId, raw]) => {
    const value = answerValue(raw)
    return value === undefined ? [] : [{ questionId, value, startTime: start, endTime: end }]
  })
  if (answers.length === 0) return null
  return {
    name: task.name,
    version: task.version || fallbackVersion || '1',
    time: start,
    timeCompleted: end,
    answers,
  }
}
