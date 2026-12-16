import 'server-only'
/**
 * Keto read API. Fail-closed contract: an unconfigured, unreachable, slow (10 s) or failing Keto
 * makes these functions throw; they never answer "no relationships" or "allowed" for an error, so
 * a caller cannot mistake an outage for an empty permission set.
 */
import { upstreamFetch } from "@radar/shared/util/upstream"

const KETO_READ_URL = process.env.KETO_READ_URL

function ketoUrl(path: string): URL {
  if (!KETO_READ_URL) throw new Error("KETO_READ_URL is not configured")
  return new URL(KETO_READ_URL + path)
}

// Ory Keto relationship tuple
export interface RelationTuple {
  namespace: string
  object: string
  relation: string
  subject_id?: string
  subject_set?: {
    namespace: string
    object: string
    relation: string
  }
}

export interface RelationshipPage {
  relation_tuples: RelationTuple[]
  next_page_token?: string
}

/**
 * List all relationships for a given subject.
 * Used at consent time to build JWT claims (roles, authorities, sources).
 */
export async function listRelationships(params: {
  namespace?: string
  subject_id: string
  relation?: string
  object?: string
  page_token?: string
  page_size?: number
}): Promise<RelationshipPage> {
  const searchParams = new URLSearchParams()
  if (params.namespace) searchParams.set("namespace", params.namespace)
  searchParams.set("subject_id", params.subject_id)
  if (params.relation) searchParams.set("relation", params.relation)
  if (params.object) searchParams.set("object", params.object)
  if (params.page_token) searchParams.set("page_token", params.page_token)
  if (params.page_size) searchParams.set("page_size", String(params.page_size))

  const url = ketoUrl("/relation-tuples")
  url.search = searchParams.toString()

  const res = await upstreamFetch(url, {
    cache: "no-store",
    headers: { accept: "application/json" },
  })

  if (!res.ok) {
    throw new Error(`Keto list relationships failed: ${res.status}`)
  }

  return res.json()
}

/**
 * List ALL relationships for a subject, handling pagination.
 */
export async function listAllRelationships(params: {
  namespace?: string
  subject_id: string
  relation?: string
  object?: string
}): Promise<RelationTuple[]> {
  const all: RelationTuple[] = []
  let pageToken: string | undefined

  // 50 pages of 100 is far beyond one subject's tuples; more means Keto is misbehaving: fail closed.
  for (let pages = 0; pages < 50; pages++) {
    const page = await listRelationships({ ...params, page_token: pageToken, page_size: 100 })
    all.push(...page.relation_tuples)
    pageToken = page.next_page_token
    if (!pageToken) return all
  }
  throw new Error("Keto list relationships: too many pages")
}

/**
 * Check whether a specific relationship exists.
 * Used for authorization checks (e.g. "is user X a participant of project Y?").
 */
export async function checkRelationship(params: {
  namespace: string
  object: string
  relation: string
  subject_id: string
}): Promise<boolean> {
  const searchParams = new URLSearchParams({
    namespace: params.namespace,
    object: params.object,
    relation: params.relation,
    subject_id: params.subject_id,
  })

  // The /openapi variant answers 200 with {allowed} for both outcomes, so any other status is an error.
  const url = ketoUrl("/relation-tuples/check/openapi")
  url.search = searchParams.toString()

  const res = await upstreamFetch(url, {
    cache: "no-store",
    headers: { accept: "application/json" },
  })

  if (!res.ok) throw new Error(`Keto check failed: ${res.status}`)
  const data = await res.json()
  return data.allowed === true
}

// -- Claim building utilities --

export interface TokenClaims {
  roles: string[]
  authorities: string[]
  sources: string[]
  scope: string[]
}

/**
 * Build JWT token claims from Keto relationships.
 * Called during the consent flow to populate access_token and id_token session.
 *
 * Expected Keto namespace/relation conventions:
 *   projects:{projectId}#participant@{userId}
 *   projects:{projectId}#researcher@{userId}
 *   roles:{roleName}#member@{userId}
 *   sources:{sourceType}#granted@{userId}
 */
export async function buildClaimsFromKeto(subjectId: string): Promise<TokenClaims> {
  const tuples = await listAllRelationships({ subject_id: subjectId })

  const roles = new Set<string>()
  const authorities = new Set<string>()
  const sources = new Set<string>()

  for (const t of tuples) {
    switch (t.namespace) {
      case "roles":
        roles.add(t.object)
        authorities.add(t.object)
        break
      case "projects":
        if (t.relation === "participant") {
          roles.add("ROLE_PARTICIPANT")
          authorities.add("ROLE_PARTICIPANT")
        } else if (t.relation === "researcher") {
          roles.add("ROLE_RESEARCHER")
          authorities.add("ROLE_RESEARCHER")
        }
        break
      case "sources":
        sources.add(t.object)
        break
    }
  }

  return {
    roles: [...roles],
    authorities: [...authorities],
    sources: [...sources],
    scope: [], // populated from the consent grant_scope
  }
}
