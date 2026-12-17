import { upstreamFetch } from './upstream'

/** Without PLATFORM_BACKEND_URL enrolment is closed unless this variable is exactly `true`. */
export function enrolmentOpenWithoutStatus(): boolean {
  return process.env.ALLOW_ENROLMENT_WITHOUT_STATUS === 'true'
}

/**
 * GET <base>/projects/<id>/status on platform-backend: the enrolment gate both apps use (R82). The id
 * is one encoded segment; dot segments and separators are refused (404) and the resolved URL must stay
 * under the configured base path (R64). Anonymous: no cookies are sent.
 */
export async function fetchProjectStatus(baseUrl: string, projectId: string): Promise<Response> {
  if (!projectId || projectId === '.' || projectId === '..' || /[/\\]/.test(projectId)) {
    return Response.json({ error: 'Invalid project id' }, { status: 404 })
  }
  const base = new URL(baseUrl.endsWith('/') ? baseUrl : baseUrl + '/')
  const url = new URL(`projects/${encodeURIComponent(projectId)}/status`, base)
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) {
    return Response.json({ error: 'Invalid project id' }, { status: 404 })
  }
  return upstreamFetch(url, { cache: 'no-store', headers: { accept: 'application/json' } })
}
