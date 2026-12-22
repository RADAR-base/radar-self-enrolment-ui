import { GITHUB_CONFIG } from "../config/github-config"
import { DataCache, DataCacheOptions } from "../utils/data-cache"
import { NoContentError } from "../utils/errors/NoContentError"

import githubClient from "./github-client"

// File contents are fetched by blob URL, which contains the content's SHA: a
// changed file gets a new URL when the tree refreshes, so a cached entry never
// goes stale. Keep them long (bounded by CACHE_SIZE) so pages keep working
// while GitHub is unavailable.
const BLOB_CACHE_DURATION = 24 * 60 * 60 * 1000

const options: DataCacheOptions = {
  cacheDuration: Math.max(GITHUB_CONFIG.CACHE_DURATION, BLOB_CACHE_DURATION),
  maxSize: GITHUB_CONFIG.CACHE_SIZE,
}

interface TreeNode {
  path: string
  mode?: string
  type?: string
  sha?: string
  size?: number
  url: string
}

interface TreeResponse {
  sha?: string
  url?: string
  tree: TreeNode[]
  truncated?: boolean
}

interface GithubFileContent {
  sha?: string
  nodeId?: string
  size?: number
  url?: string
  content: string
  encoding?: string
}

const orgName = GITHUB_CONFIG.ORGANIZATION_NAME
const definitionsRepo = `${orgName}/${GITHUB_CONFIG.REPOSITORY_NAME}`
const definitionsBranch = GITHUB_CONFIG.DEFINITIONS_BRANCH

export class GithubService {
  // File contents, keyed by GitHub blob URL (see BLOB_CACHE_DURATION)
  private dataCache: DataCache<string, string>

  // The definitions repository's file tree: the same for every study, so it is
  // fetched once per CACHE_DURATION and each study's files are filtered from it
  private tree?: { response: TreeResponse, fetchTime: number }
  private treeRequest?: Promise<TreeResponse>

  constructor() {
    this.dataCache = new DataCache<string, string>(
      githubClient.getData,
      options,
    )
  }

  /** Files whose path contains the first finder (usually a study id): file name → blob URL. */
  async getDefinitionUriMap(
    ...projectFinders: string[]
  ): Promise<Map<string, string>> {
    const [projectName] = projectFinders
    return this.extractFileUrlMap(await this.getTree(), projectName)
  }

  async getProjectDirectoriesMap(): Promise<Map<string, string>> {
    return this.extractProjectDirectoryMap(await this.getTree(), "projects")
  }

  /**
   * The repository tree, from cache while it is younger than CACHE_DURATION.
   * Concurrent callers share one request. If GitHub fails (e.g. rate limit) and
   * an older tree exists, that is used rather than failing the page.
   */
  private async getTree(): Promise<TreeResponse> {
    if (this.tree && Date.now() - this.tree.fetchTime < GITHUB_CONFIG.CACHE_DURATION) {
      return this.tree.response
    }
    if (!this.treeRequest) {
      this.treeRequest = this.fetchTree()
        .then((response) => {
          this.tree = { response, fetchTime: Date.now() }
          return response
        })
        .catch((error) => {
          if (this.tree) {
            console.warn(`Using cached definitions tree; refresh failed: ${error}`)
            return this.tree.response
          }
          throw error
        })
        .finally(() => {
          this.treeRequest = undefined
        })
    }
    return this.treeRequest
  }

  private async fetchTree(): Promise<TreeResponse> {
    const content = await this.fetchDataWithoutCache(this.SHAUrl())
    const data = JSON.parse(JSON.stringify(content))
    const sha = this.findPathTo(data, "tree", "sha")
    const apiUrl = `${GITHUB_CONFIG.API_URL}/repos/${definitionsRepo}/git/trees/${sha}?recursive=true`
    const treeContent = await this.fetchDataWithoutCache(apiUrl)
    return JSON.parse(JSON.stringify(treeContent)) as TreeResponse
  }

  private SHAUrl(): string {
    return `${GITHUB_CONFIG.API_URL}/repos/${definitionsRepo}/branches/${definitionsBranch}`
  }

  async fetchGithubContent(
    url: string,
    needsDecoding: boolean,
  ): Promise<string> {
    try {
      if (!needsDecoding) {
        return this.dataCache.executeOrThrow(url)
      }
      const fileContent = await this.dataCache.executeOrThrow(url)
      const parsedContent = JSON.parse(
        JSON.stringify(fileContent),
      ) as GithubFileContent
      return this.base64Decoder(parsedContent.content)
    } catch (error) {
      console.error(
        `Failed to fetch or cache content from github url ${url}. Error: ${error}`,
      )
      return ""
    }
  }

  base64Decoder(encodedString: string): string {
    const buffer = Buffer.from(encodedString, "base64")
    return buffer.toString("utf-8")
  }

  /**
   * Use this function if caching is not preferred
   * @param url url to fetch data definitions from
   */
  async fetchDataWithoutCache(url: string): Promise<string> {
    return githubClient.getData(url)
  }

  private findPathTo(
    data: any,
    keyToFind: string,
    valueToFind: string,
  ): string | null {
    if (typeof data !== "object" || data === null) return null

    if (data[keyToFind]) return data[keyToFind][valueToFind] || null

    for (const key in data) {
      if (data.hasOwnProperty(key)) {
        const value = data[key]
        const result: string | null = this.findPathTo(
          value,
          keyToFind,
          valueToFind,
        )
        if (result) return result
      }
    }
    return null
  }

  async initiateFetch(
    projectId: string,
    fileNameSubset: string,
  ): Promise<string | undefined> {
    const fileName = `${fileNameSubset}.json`
    const definitionFileUrl: string | undefined =
      (await this.getDefinitionUriMap(projectId, fileNameSubset, "json")).get(fileName)

    if (definitionFileUrl !== undefined) {
      return await this.fetchGithubContent(definitionFileUrl, true)
    } else {
      throw new NoContentError(
        `No File exists with the name "${fileName}" in the remote definitions repository`,
      )
    }
  }

  private extractProjectDirectoryMap = (
    data: TreeResponse,
    projectsPath: string,
  ): Map<string, string> => {
    const projectDirs = new Set<string>()

    // Extract unique project directory names
    data.tree
      .filter(
        (node: TreeNode) =>
          node.path.includes(projectsPath) &&
          node.path.endsWith(".json")
      )
      .forEach((node: TreeNode) => {
        // Extract project directory name from path like "projects/study1/protocol.json"
        const pathParts = node.path.split("/")
        const projectsIndex = pathParts.indexOf(projectsPath)
        if (projectsIndex >= 0 && projectsIndex + 1 < pathParts.length) {
          const projectDir = pathParts[projectsIndex + 1]
          projectDirs.add(projectDir)
        }
      })

    // Create map with project directory names as both key and value
    const projectMap = new Map<string, string>()
    projectDirs.forEach(dir => {
      projectMap.set(dir, dir)
    })

    return projectMap
  }

  private extractFileUrlMap = (
    data: TreeResponse,
    projectName: string,
  ): Map<string, string> => {
    return data.tree
      .filter(
        (node: TreeNode) =>
          node.path.includes(projectName) &&
          node.path.endsWith(".json"),
      )
      .reduce((map: Map<string, string>, node: TreeNode) => {
        const fileName = node.path.split("/").pop()
        if (fileName && node.url) {
          map.set(fileName, node.url)
        }
        return map
      }, new Map<string, string>())
  }
}

/** One instance for the whole server, so its caches last between requests. */
const githubService = new GithubService()
export default githubService
