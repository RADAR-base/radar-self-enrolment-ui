"use server"
import { TaskPanel } from '@/_ui/portal/taskPanel';
import { ArmtStatus } from '@/lib/study/tasks/types';
import { getSession, getStudyTasks } from '@/lib/backend';
import { redirect } from 'next/navigation';
import { withBasePath } from '@radar/shared/util/links';

export default async function Page(props: { params: Promise<{ studyId: string }> }) {
  const params = await props.params;

  const sessionResponse = await getSession()
  if (!sessionResponse.ok) {
    redirect(withBasePath(`/auth/login?redirect_to=${encodeURIComponent(withBasePath(`/${params.studyId}/portal`))}`))
  }
  const session = await sessionResponse.json()

  const tasksResponse = await getStudyTasks(params.studyId, session.userId)
  const status: {[key: string]: ArmtStatus} | undefined = tasksResponse.ok
    ? await tasksResponse.json()
    : undefined

  return (
    <main>
      <TaskPanel armtStatuses={status} />
    </main>
  )
}
