import { StudyProtocol } from "..";
import { StudyProtocolRepository } from "./interface";
import { GitHubProtocolRepository } from "./github";
import { LocalProtocolRepository } from "./local";
import { DEFAULT_STUDY_ID } from "@/lib/study/config";

export class FallbackProtocolRepository implements StudyProtocolRepository {
    private primary: GitHubProtocolRepository | LocalProtocolRepository;
    private localRepo: LocalProtocolRepository;
    private githubRepo: GitHubProtocolRepository;

    constructor() {
        const repositoryType = process.env.STUDY_DEFINITION_REPOSITORY || "GITHUB";
        this.githubRepo = new GitHubProtocolRepository();
        this.localRepo = new LocalProtocolRepository();
        this.primary = repositoryType === "LOCAL" ? this.localRepo : this.githubRepo;
    }

    /**
     * The study's own protocol from GitHub or local definitions, or undefined if
     * there is none. Unlike getStudyProtocol, never falls back to the default study.
     */
    async getExistingStudyProtocol(studyId: string): Promise<StudyProtocol | undefined> {
        for (const repo of [this.primary, this.primary === this.localRepo ? this.githubRepo : this.localRepo]) {
            try {
                const protocol = await repo.getStudyProtocol(studyId);
                if (protocol) return protocol;
            } catch (_) { }
        }
        return undefined;
    }

    async getStudyProtocol(studyId: string): Promise<StudyProtocol | undefined> {
        const repoType = this.primary instanceof GitHubProtocolRepository ? "GITHUB" : "LOCAL";
        console.log("[FallbackProtocolRepository] getStudyProtocol:start", {
            studyId,
            primary: repoType,
            defaultStudyId: DEFAULT_STUDY_ID,
        });

        // 1) Try primary (GitHub by default)
        try {
            const protocol = await this.primary.getStudyProtocol(studyId);
            if (protocol) return protocol;
        } catch (err) {
            console.warn("[FallbackProtocolRepository] primary repository failed", {
                studyId,
                primary: repoType,
                error: err instanceof Error ? err.message : String(err),
            });
        }

        // 2) Try the other source explicitly if primary failed (GitHub <-> Local)
        try {
            const secondary =
                this.primary instanceof GitHubProtocolRepository
                    ? this.localRepo
                    : this.githubRepo;
            const protocol = await secondary.getStudyProtocol(studyId);
            if (protocol) return protocol;
        } catch (err) {
            console.warn("[FallbackProtocolRepository] secondary repository failed", {
                studyId,
                secondary:
                    this.primary instanceof GitHubProtocolRepository ? "LOCAL" : "GITHUB",
                error: err instanceof Error ? err.message : String(err),
            });
        }

        // 3) Fallback to default bundled study definition
        try {
            const defaultProtocol = await this.localRepo.getStudyProtocol(
                DEFAULT_STUDY_ID
            );
            // Return default UI but keep the requested studyId for routing and API calls
            const result = defaultProtocol
                ? { ...defaultProtocol, studyId, name: studyId }
                : undefined;
            console.log("[FallbackProtocolRepository] getStudyProtocol:usingDefault", {
                studyId,
                defaultStudyId: DEFAULT_STUDY_ID,
                hasDefault: !!defaultProtocol,
            });
            return result;
        } catch (err) {
            console.error(
                "[FallbackProtocolRepository] default fallback failed",
                {
                    studyId,
                    defaultStudyId: DEFAULT_STUDY_ID,
                    error: err instanceof Error ? err.message : String(err),
                },
            );
            return undefined;
        }
    }

    async getStudies(): Promise<string[]> {
        const results = new Set<string>();
        try {
            for (const id of await this.githubRepo.getStudies()) results.add(id);
        } catch (_) { }
        try {
            for (const id of await this.localRepo.getStudies()) results.add(id);
        } catch (_) { }
        // Always include the default study id so the app can run out-of-the-box
        results.add(DEFAULT_STUDY_ID);
        return Array.from(results);
    }
}


