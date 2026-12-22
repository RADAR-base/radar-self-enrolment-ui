import { getSession } from '@/lib/backend';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { withBasePath } from '@radar/shared/util/links';
import { InvalidTokenError, jwtDecode } from "jwt-decode";
import React from 'react';
import StudyProtocolRepository from '@/lib/study/protocol/repository';
import { GetOauthToken } from '@/_ui/auth/oauthToken';
import { NotEnrolled } from '@/_ui/auth/notEnrolled';


export async function generateMetadata(props: {params: Promise<{studyId: string}>}) {
  const params = await props.params;
  const registery: StudyProtocolRepository = new StudyProtocolRepository()
  const protocol = await registery.getStudyProtocol(params.studyId)
  if (protocol == undefined){ return }
  return {
    title: protocol.name + ' Tasks',
  }
}

function isEnrolledInStudy(session: any, studyId: string): boolean {
  const projects = session.projects ?? []
  return projects.some((project: any) => project.id === studyId)
}

function token_matches_session(token: string, session: any, studyId: string): boolean {
  const env = process.env.NODE_ENV
  if (env == 'development') {
    return true
  }

  try {
    const jwtToken = jwtDecode(token)
    const tokenUserId = jwtToken.sub
    const projects = session.projects ?? []
    const sessionUserId = projects.find((project: any) => project.id === studyId)?.userId
    return ((sessionUserId != undefined) && (tokenUserId != undefined) && (sessionUserId == tokenUserId))
  } catch (err) {
    if (err instanceof InvalidTokenError) {
      console.warn('An invalid JWT token was used')
    }
    return false
  }
}

export default async function StudyLayout(props: { params: Promise<{ studyId: string }>, children: React.ReactNode }) {
  const params = await props.params;
  const children = props.children;

  const loginUrl = withBasePath(`/auth/login?redirect_to=${encodeURIComponent(withBasePath(`/${params.studyId}/portal`))}`)

  const sessionResponse = await getSession()
  if (!sessionResponse.ok) { redirect(loginUrl) }
  const session = await sessionResponse.json()

  if (!session.verified) {
    redirect(withBasePath(`/auth/verification?return_to=${encodeURIComponent(withBasePath(`/${params.studyId}/portal`))}`))
  }

  if (!isEnrolledInStudy(session, params.studyId)) {
    const projects = (session.projects ?? []).map(
      (p: any) => ({ id: p.id, name: p.name })
    )
    return <NotEnrolled studyId={params.studyId} projects={projects} />
  }

  const cookieStore = await cookies()
  const accessToken = (cookieStore.get('sep_access_token'))
  const hasAccess = ((accessToken != undefined) && (token_matches_session(accessToken.value, session, params.studyId)))
  return <React.Fragment>{hasAccess ? <React.Fragment>{children}</React.Fragment> : <GetOauthToken />}</React.Fragment>
}
