import { redirect } from 'next/navigation'
import { studyLoginUrl } from '@radar/shared/util/links'

// Sign-in moved to the auth app ({basePath}/auth/login). Keep old /{studyId}/login links working.
export default async function Page({ params }: { params: Promise<{ studyId: string }> }) {
  const { studyId } = await params
  redirect(studyLoginUrl(studyId))
}
