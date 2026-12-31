/**
 * A stored task is either the full response (direct mode: { name, version, time, answers })
 * or, when the answers were sent to the data pipeline instead, just { completedAt }.
 * Either way the task is done. Kept free of imports so it can be tested with `node --test`.
 */

/** When a stored task was completed, if it says; undefined for anything unreadable. */
export function taskCompletedAt(stored: unknown): Date | undefined {
  if (stored == null || typeof stored !== 'object') return undefined
  const { time, completedAt } = stored as { time?: unknown, completedAt?: unknown }
  for (const value of [completedAt, time]) {
    if (typeof value === 'number' || typeof value === 'string') {
      const date = new Date(value)
      if (!Number.isNaN(date.getTime())) return date
    }
  }
  return undefined
}

/** The stored answers, when the full response was kept; undefined for a completion marker. */
export function taskAnswers(stored: unknown): { [key: string]: unknown } | undefined {
  const answers = (stored as { answers?: unknown } | null | undefined)?.answers
  return answers != null && typeof answers === 'object' && !Array.isArray(answers)
    ? answers as { [key: string]: unknown }
    : undefined
}
