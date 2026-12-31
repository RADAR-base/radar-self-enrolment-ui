/**
 * Server-side checks on what the enrolment wizard submits, so a participant can't join by
 * posting to the join API directly without being eligible or consenting. The wizard runs the
 * same rules in the browser; this is the one that counts.
 */
import type { EnrolmentProtocol } from './protocol'
import { asksForConsent } from './protocol/consent.ts'
import { itemText } from '../consent/text.ts'

type Answers = { [id: string]: unknown }

/**
 * What to store for the participant (in their account's admin metadata, which they can't
 * change): their signed consent, with each item's wording at signing, and their answers to
 * the study's additional questions. Eligibility isn't stored: everyone who joins met it.
 */
export type EnrolmentRecord = {
  consent?: Answers
  additional?: Answers
}

export type EnrolmentAnswersResult =
  | ({ ok: true } & EnrolmentRecord)
  | { ok: false, error: string }

// A drawn signature is a PNG of a few tens of KB; anything far bigger isn't one
const MAX_SIGNATURE_LENGTH = 512 * 1024

const isAnswers = (value: unknown): value is Answers => value != null && typeof value === 'object' && !Array.isArray(value)
const filled = (value: unknown) => typeof value === 'string' && value.trim() !== ''

/** The date consent was given, as the wizard shows it (e.g. "30 Dec 2026"), in UTC. */
export function consentDate(now: Date): string {
  return now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}

/**
 * Checks the submitted answers against the study's enrolment and returns what to store:
 * consent dated by the server with the wording signed, or no consent at all for a study
 * without a consent step.
 */
export function checkEnrolmentAnswers(
  enrolment: Partial<EnrolmentProtocol> | undefined,
  submitted: unknown,
  now: Date = new Date(),
): EnrolmentAnswersResult {
  const answers: Answers = isAnswers(submitted) ? submitted : {}
  const additional = isAnswers(answers.additional) && Object.keys(answers.additional).length > 0
    ? { ...answers.additional }
    : undefined

  const eligibilityItems = enrolment?.eligibility?.items ?? []
  if (eligibilityItems.length > 0) {
    const eligibility = isAnswers(answers.eligibility) ? answers.eligibility : {}
    if (!eligibilityItems.every((item) => eligibility[item.id] === true)) {
      return { ok: false, error: "You don't meet this study's criteria for taking part" }
    }
  }

  if (!asksForConsent(enrolment)) {
    return { ok: true, additional }
  }

  const consent = isAnswers(answers.consent) ? answers.consent : {}
  const required = enrolment?.consent?.requiredItems ?? []
  if (!required.every((item) => consent[item.id] === true)) {
    return { ok: false, error: 'You need to agree to every required consent statement to take part' }
  }
  if (!filled(consent.first_name) || !filled(consent.last_name)) {
    return { ok: false, error: 'Please give your first and last name on the consent form' }
  }
  const signature = consent.signature
  if (typeof signature !== 'string' || !/^data:image\/(png|jpe?g);base64,/.test(signature) || signature.length > MAX_SIGNATURE_LENGTH) {
    return { ok: false, error: 'Please sign the consent form' }
  }

  const items = [
    ...required.map((item) => ({ item, required: true })),
    ...(enrolment?.consent?.optionalItems ?? []).map((item) => ({ item, required: false })),
  ].map(({ item, required }) => ({ id: item.id, text: itemText(item), required, answer: consent[item.id] === true }))

  return {
    ok: true,
    additional,
    consent: {
      ...consent,
      // The participant's clock can be wrong or changed: the server records when consent was given
      date: consentDate(now),
      consentedAt: now.toISOString(),
      version: enrolment?.version,
      // The wording they agreed to, so later edits to the study's consent don't change the record
      items,
    },
  }
}
