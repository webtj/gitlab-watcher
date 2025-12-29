import * as vscode from "vscode";
import { GitLabCommit } from "./gitlab-service";

export class NotificationCenter {
  static async notifyNewCommit(
    projectName: string,
    branch: string,
    commit: GitLabCommit,
    baseUrl: string
  ) {
    // Format date nicely
    const date = new Date(commit.created_at).toLocaleString();

    // Modal Title (Short & Clear)
    const message = `新提交 (New Commit): ${projectName}`;

    // Modal Detail (Clean & Minimal)
    // Removed emojis to reduce visual noise as requested
    const detail =
      `${commit.title}\n\n` +
      `提交人 (Author): ${commit.author_name}\n` +
      `时间 (Date):   ${date}\n` +
      `Hash:   ${commit.short_id}`;

    const viewAction = "在 GitLab 查看 (View)";
    // Removed explicit "Close" action to make it cleaner.
    // Users can still close the modal via the 'X' or Esc key.

    // Use modal: true to make it persistent
    const selection = await vscode.window.showInformationMessage(
      message,
      {
        modal: true,
        detail: detail,
      },
      viewAction
    );

    if (selection === viewAction) {
      let targetUrl = commit.web_url;

      // Fallback if web_url is missing
      if (!targetUrl && commit.id) {
        const cleanBase = baseUrl.replace(/\/$/, "");
        // Fix: Use /commit/ instead of /-/commit/ for some GitLab versions,
        // OR better yet, check if project URL already contains group/project
        // The user reported: https://host/group/project/commit/hash
        // NOT https://host/group/project/-/commit/hash
        // Let's try the standard path without /-/ first as requested by user's example
        targetUrl = `${cleanBase}/${projectName}/commit/${commit.id}`;
      }

      try {
        if (!targetUrl) {
          throw new Error("Commit URL is empty");
        }
        if (!targetUrl.startsWith("http")) {
          targetUrl = `https://${targetUrl}`;
        }

        const uri = vscode.Uri.parse(targetUrl, true);
        const success = await vscode.env.openExternal(uri);
        if (!success) {
          vscode.window.showErrorMessage(`Failed to open URL: ${targetUrl}`);
        }
      } catch (e: any) {
        console.error(`Error opening URL: ${targetUrl}`, e);
        vscode.window.showErrorMessage(`Error opening URL: ${e.message}`);
      }
    }
  }

  static showStatusMessage(message: string) {
    vscode.window.setStatusBarMessage(message, 3000);
  }
}
