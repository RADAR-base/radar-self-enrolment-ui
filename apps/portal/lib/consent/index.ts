import type { StudyProtocol } from '@/lib/study/protocol'
import { genericConsentPdf } from './pdf'
import { paprkaConsentPdf } from './templates/paprka'

/**
 * Studies whose consent PDF is their own signed form filled in, by study id. Every other study
 * gets the generic PDF built from its consent questions.
 */
const TEMPLATES: Record<string, (data: unknown) => Promise<Uint8Array>> = {
  paprka: paprkaConsentPdf,
}

export function consentPdf(studyId: string, protocol: StudyProtocol | undefined, data: unknown): Promise<Uint8Array> {
  const template = TEMPLATES[studyId]
  if (template) return template(data)
  return genericConsentPdf({
    studyName: protocol?.name || studyId,
    consent: protocol?.enrolment?.consent,
    data,
  })
}
