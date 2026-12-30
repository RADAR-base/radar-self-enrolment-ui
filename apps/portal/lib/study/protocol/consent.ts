import type { EnrolmentProtocol } from './index'

/**
 * Whether the study's enrolment has a consent step. As in the Portal builder, a consent section
 * means consent is on, even with no statements to agree to (a "read this and sign" step).
 */
export function asksForConsent(enrolment: Partial<Pick<EnrolmentProtocol, 'consent'>> | undefined): boolean {
  const consent = enrolment?.consent
  return consent != null && (consent.requiredItems != null || consent.optionalItems != null)
}
