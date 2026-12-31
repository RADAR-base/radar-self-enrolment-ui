import githubService, { GithubService } from "@/lib/github/services/github-service"
import { StudyProtocol } from "../index"
import { StudyProtocolRepository } from "./interface"
import { REMOTE_DEFINITIONS_CONFIG } from "@/lib/github/config/github-config"

export class GitHubProtocolRepository implements StudyProtocolRepository {
    private githubService: GithubService

    constructor() {
        // Shared, so its cache lasts between requests
        this.githubService = githubService
    }

    async getStudyProtocol(studyId: string): Promise<StudyProtocol | undefined> {
        try {
            const fileName = REMOTE_DEFINITIONS_CONFIG.PROTOCOL_DEFINITION_FILE_NAME_CONTENT
            const landingPageContentJson = await this.githubService.initiateFetch(studyId, fileName)
            return JSON.parse(landingPageContentJson!!) as StudyProtocol
        } catch (error) {
            console.warn(
                `Study protocol not found or failed on GitHub for studyId ${studyId}. Proceeding without remote definitions.`,
                {
                    error: error instanceof Error ? error.message : String(error),
                },
            )
            return undefined
        }
    }

    async getStudies(): Promise<string[]> {
        try {
            // Fetch the list of study directories from GitHub using the GithubService
            const studyUriMap = await this.githubService.getProjectDirectoriesMap()

            // Return the study IDs (keys in the map)
            return Array.from(studyUriMap.keys())
        } catch (error) {
            console.error("Error fetching studies:", error)
            return []
        }
    }
}
