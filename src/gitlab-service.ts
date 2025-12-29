import axios from "axios";

export interface GitLabCommit {
  id: string;
  short_id: string;
  title: string;
  author_name: string;
  web_url: string;
  created_at: string;
}

export class GitLabService {
  static async getLatestCommit(
    baseUrl: string,
    projectId: string,
    branch: string,
    token: string
  ): Promise<GitLabCommit | null> {
    const commits = await this.getRecentCommits(baseUrl, projectId, branch, token, 1);
    return commits.length > 0 ? commits[0] : null;
  }

  static async getRecentCommits(
    baseUrl: string,
    projectId: string,
    branch: string,
    token: string,
    perPage: number = 10
  ): Promise<GitLabCommit[]> {
    try {
      // Clean up base URL (remove trailing slash)
      const cleanUrl = baseUrl.replace(/\/$/, "");
      // Encode projectId if it contains slashes (e.g. group/project)
      const encodedProjectId = encodeURIComponent(projectId);

      const url = `${cleanUrl}/api/v4/projects/${encodedProjectId}/repository/commits`;

      const response = await axios.get(url, {
        headers: {
          "PRIVATE-TOKEN": token,
        },
        params: {
          ref_name: branch,
          per_page: perPage,
        },
        timeout: 10000, // 10s timeout
      });

      if (response.data && Array.isArray(response.data)) {
        return response.data as GitLabCommit[];
      }
      return [];
    } catch (error: any) {
      if (axios.isAxiosError(error)) {
        if (error.response?.status === 401 || error.response?.status === 403) {
          throw new Error("Unauthorized");
        }
        if (error.response?.status === 404) {
             // Pass 404 up to be handled by caller
             error.message = "Project Not Found";
             throw error;
        }
      }
      console.error(`Error fetching commits for ${projectId}:`, error.message);
      return [];
    }
  }
}
