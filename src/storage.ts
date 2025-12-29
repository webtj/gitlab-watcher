import * as vscode from "vscode";

export class StorageManager {
  constructor(private context: vscode.ExtensionContext) {}

  getLastCommit(projectId: string, branch: string): string | undefined {
    const key = `last_commit_${projectId}_${branch}`;
    return this.context.globalState.get<string>(key);
  }

  getLastPollTime(): number | undefined {
    return this.context.globalState.get<number>(
      "gitlab_watcher_last_poll_time"
    );
  }

  async setLastPollTime(time: number): Promise<void> {
    await this.context.globalState.update(
      "gitlab_watcher_last_poll_time",
      time
    );
  }

  async setLastCommit(
    projectId: string,
    branch: string,
    sha: string
  ): Promise<void> {
    const key = `last_commit_${projectId}_${branch}`;
    await this.context.globalState.update(key, sha);
  }
}
