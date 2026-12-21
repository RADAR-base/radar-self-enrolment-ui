import { whoAmI } from '@/app/_lib/auth/ory/kratos';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { InvalidTokenError, jwtDecode } from "jwt-decode";
import React from 'react';
import StudyProtocolRepository from '@/app/_lib/study/protocol/repository';
import { OrySessionResponse } from '@/app/_lib/auth/ory/types';
import { participantProjects, participantSubject } from '@/app/_lib/auth/participant';
import { GetOauthToken } from '@/app/_ui/auth/oauthToken';
import { NotEnrolled } from '@/app/_ui/auth/notEnrolled';


export async function generateMetadata(props: {params: Promise<{studyId: string}>}) {
  const params = await props.params;
  const registery: StudyProtocolRepository = new StudyProtocolRepository()
  const protocol = await registery.getStudyProtocol(params.studyId)
  if (protocol == undefined){ return }
  return {
    title: protocol.name + ' Tasks',
  }
}

function token_matches_session(token: string, session: OrySessionResponse): boolean {
  const env = process.env.NODE_ENV
  if (env == 'development') {
    return true
  }

  try {
    const jwtToken = jwtDecode(token)
    const tokenUserId = jwtToken.sub
    const sessionUserId = participantSubject(session.identity)
    return ((sessionUserId != undefined) && (tokenUserId != undefined) && (sessionUserId == tokenUserId))
  } catch (err) {
    if (err instanceof InvalidTokenError) {
      console.warn('An invalid JWT token was used')
    }
    return false
  }
}

export default async function StudyLayout(props: LayoutProps<'/[studyId]/portal'>) {
  const params = await props.params;
  const children = props.children;

  const cookieStore = await cookies()
  const kratos_cookie = cookieStore.get('ory_kratos_session')
  if (kratos_cookie == undefined) {redirect(`/${params.studyId}/login`)}
  const userSessionResponse = await whoAmI()
  if (!userSessionResponse.ok) { redirect(`/${params.studyId}/login`)}
  const userSession = (await userSessionResponse.json()) as OrySessionResponse
  const verifiableAddress = userSession.identity.verifiable_addresses.find((a) => a.value == userSession.identity.traits.email)
  if (verifiableAddress != undefined) {
      if (!verifiableAddress.verified) {
        redirect(`/${params.studyId}/verification`)
      }
  }

  const enrolledProjects = participantProjects(userSession.identity)
  if (!enrolledProjects.includes(params.studyId)) {
    const traitProjects = userSession.identity.traits.projects ?? []
    const projects = enrolledProjects.map(
      (id) => ({ id, name: traitProjects.find((p) => p.id === id)?.name ?? id })
    )
    return <NotEnrolled studyId={params.studyId} projects={projects} />
  }

  const accessToken = (cookieStore.get('sep_access_token'))
  const hasAccess = ((accessToken != undefined) && (token_matches_session(accessToken.value, userSession)))
  return <React.Fragment>{hasAccess ? <React.Fragment>{children}</React.Fragment> : <GetOauthToken />}</React.Fragment>
}