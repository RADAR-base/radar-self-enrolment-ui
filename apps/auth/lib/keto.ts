"use server"

const KETO_READ_URL = process.env.KETO_READ_URL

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
  if (!KETO_READ_URL) {
    return { relation_tuples: [] }
  }

  const searchParams = new URLSearchParams()
  if (params.namespace) searchParams.set("namespace", params.namespace)
  searchParams.set("subject_id", params.subject_id)
  if (params.relation) searchParams.set("relation", params.relation)
  if (params.object) searchParams.set("object", params.object)
  if (params.page_token) searchParams.set("page_token", params.page_token)
  if (params.page_size) searchParams.set("page_size", String(params.page_size))

  const url = new URL(KETO_READ_URL + "/relation-tuples")
  url.search = searchParams.toString()

  const res = await fetch(url, {
    cache: "no-store",
    headers: { accept: "application/json" },
  })

  if (!res.ok) {
    console.error("Keto list relationships failed:", res.status, await res.text())
    return { relation_tuples: [] }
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

  do {
    const page = await listRelationships({ ...params, page_token: pageToken, page_size: 100 })
    all.push(...page.relation_tuples)
    pageToken = page.next_page_token
  } while (pageToken)

  return all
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
  if (!KETO_READ_URL) return false

  const searchParams = new URLSearchParams({
    namespace: params.namespace,
    object: params.object,
    relation: params.relation,
    subject_id: params.subject_id,
  })

  const url = new URL(KETO_READ_URL + "/check")
  url.search = searchParams.toString()

  const res = await fetch(url, {
    cache: "no-store",
    headers: { accept: "application/json" },
  })

  if (!res.ok) return false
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
