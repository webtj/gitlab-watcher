import * as vscode from "vscode";

export interface ParsedGitLabConfig {
  baseUrl: string;
  projectId: string;
  branch: string;
}

export class ConfigManager {
  static getConfigs(): ParsedGitLabConfig[] {
    const config = vscode.workspace.getConfiguration("gitlabWatcher");
    const urls = config.get<string[]>("repositories") || [];

    return urls
      .map((url) => this.parseGitLabUrl(url))
      .filter((c): c is ParsedGitLabConfig => c !== null);
  }

  static getPollInterval(): number {
    const config = vscode.workspace.getConfiguration("gitlabWatcher");
    return config.get<number>("pollInterval") || 60;
  }

  static getMaxRecentCommits(): number {
    const config = vscode.workspace.getConfiguration("gitlabWatcher");
    return config.get<number>("maxRecentCommits") || 10;
  }

  static getToken(): string | undefined {
    const config = vscode.workspace.getConfiguration("gitlabWatcher");
    return config.get<string>("token");
  }

  static getWorkHours(): { start: string; end: string } | undefined {
    const config = vscode.workspace.getConfiguration("gitlabWatcher");
    // Explicitly check for undefined or null to ensure we don't return a default if not set
    const workHours = config.get<{ start: string; end: string }>("workHours");

    // Ensure that both start and end are present if the object exists
    if (workHours && workHours.start && workHours.end) {
      return workHours;
    }
    return undefined;
  }

  private static parseGitLabUrl(urlStr: string): ParsedGitLabConfig | null {
    try {
      // Trim whitespace and backticks/quotes
      urlStr = urlStr.trim().replace(/^['"`]+|['"`]+$/g, "");
      if (!urlStr) return null;

      const url = new URL(urlStr);
      const baseUrl = url.origin; // https://host.com

      let path = url.pathname; // /group/project/tree/branch or /commits/branch
      // Remove leading slash
      if (path.startsWith("/")) {
        path = path.substring(1);
      }

      let branch = "main"; // Default branch
      let projectId = path;

      // Check for /-/tree/ or /tree/ or /-/commits/ or /commits/
      const treeMatch = path.match(
        /^(.*?)(?:\/-\/tree\/|\/tree\/|\/-\/commits\/|\/commits\/)(.*)$/
      );

      if (treeMatch) {
        projectId = treeMatch[1];
        branch = treeMatch[2];
      } else {
        // No tree/ branch info, assume root project url.
        // We keep projectId as is.
        if (projectId.endsWith("/")) {
          projectId = projectId.substring(0, projectId.length - 1);
        }
      }

      // Clean projectId (remove any trailing slashes)
      if (projectId.endsWith("/")) {
        projectId = projectId.substring(0, projectId.length - 1);
      }

      if (!projectId) return null;

      return {
        baseUrl,
        projectId,
        branch,
      };
    } catch (e) {
      console.error(`Invalid GitLab URL: ${urlStr}`, e);
      return null;
    }
  }
}
