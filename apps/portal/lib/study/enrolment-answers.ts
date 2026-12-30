/**
 * Server-side checks on what the enrolment wizard submits, so a participant can't join by
 * posting to the join API directly without being eligible or consenting. The wizard runs the
 * same rules in the browser; this is the one that counts.
 */
import type { EnrolmentProtocol } from './protocol'
import { asksForConsent } from './protocol/consent.ts'

type Answers = { [id: string]: unknown }

export type EnrolmentAnswersResult =
  | { ok: true, traits: Answers }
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
 * Checks the submitted answers against the study's enrolment and returns the traits to store:
 * consent dated by the server, or no consent at all for a study without a consent step.
 */
export function checkEnrolmentAnswers(
  enrolment: Partial<EnrolmentProtocol> | undefined,
  submitted: unknown,
  now: Date = new Date(),
): EnrolmentAnswersResult {
  const traits: Answers = isAnswers(submitted) ? { ...submitted } : {}

  const eligibilityItems = enrolment?.eligibility?.items ?? []
  if (eligibilityItems.length > 0) {
    const answers = isAnswers(traits.eligibility) ? traits.eligibility : {}
    if (!eligibilityItems.every((item) => answers[item.id] === true)) {
      return { ok: false, error: "You don't meet this study's criteria for taking part" }
    }
  }

  if (!asksForConsent(enrolment)) {
    delete traits.consent
    return { ok: true, traits }
  }

  const consent = isAnswers(traits.consent) ? traits.consent : {}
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

  traits.consent = {
    ...consent,
    // The participant's clock can be wrong or changed: the server records when consent was given
    date: consentDate(now),
    consentedAt: now.toISOString(),
  }
  return { ok: true, traits }
}
