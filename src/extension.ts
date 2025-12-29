import * as vscode from "vscode";
import { StorageManager } from "./storage";
import { PollingScheduler } from "./scheduler";
import { ConfigManager, ParsedGitLabConfig } from "./config";
import { GitLabService } from "./gitlab-service";

let scheduler: PollingScheduler;

export function activate(context: vscode.ExtensionContext) {
  console.log("GitLab Watcher is now active!");

  const storageManager = new StorageManager(context);

  // Command: Check Now & Show History
  let checkNowCommand = vscode.commands.registerCommand(
    "gitlabWatcher.checkNow",
    async () => {
      // 1. Trigger background check (FORCE = true)
      if (scheduler) {
        scheduler
          .checkNow(true) // Force check, ignoring work hours
          .catch((err) => console.error("Manual check failed", err));
      } else {
        vscode.window.showWarningMessage(
          "调度器未初始化 (Scheduler not initialized)"
        );
      }

      // 2. Show History Interaction
      const configs = ConfigManager.getConfigs();
      const token = ConfigManager.getToken();

      if (!token) {
        vscode.window.showErrorMessage(
          "请先配置 GitLab Token (Please configure Token first)"
        );
        return;
      }

      if (configs.length === 0) {
        vscode.window.showErrorMessage(
          "尚未配置监控仓库 (No repositories configured)"
        );
        return;
      }

      let selectedConfig: ParsedGitLabConfig | undefined;

      // If multiple repos, ask user to pick one
      if (configs.length > 1) {
        const items = configs.map((c) => ({
          label: `[${c.branch}] ${c.projectId}`,
          description: c.baseUrl,
          config: c,
        }));

        const picked = await vscode.window.showQuickPick(items, {
          placeHolder: "选择要查看历史提交的仓库 (Select Repository)",
        });

        if (picked) {
          selectedConfig = picked.config;
        }
      } else {
        selectedConfig = configs[0];
      }

      if (!selectedConfig) return; // User cancelled

      // Fetch recent commits
      await showRecentCommits(selectedConfig, token);
    }
  );
  context.subscriptions.push(checkNowCommand);

  // Command: Set Token
  let setTokenCommand = vscode.commands.registerCommand(
    "gitlabWatcher.setToken",
    async () => {
      const token = await vscode.window.showInputBox({
        placeHolder: "请输入您的 GitLab Personal Access Token",
        password: true,
        ignoreFocusOut: true,
      });

      if (token) {
        // Save to Global User Settings by default
        await vscode.workspace
          .getConfiguration("gitlabWatcher")
          .update("token", token, vscode.ConfigurationTarget.Global);
        vscode.window.showInformationMessage(
          "GitLab Token 已全局保存 (Saved globally)"
        );
      }
    }
  );
  context.subscriptions.push(setTokenCommand);

  // Command: Add Repository
  let addRepoCommand = vscode.commands.registerCommand(
    "gitlabWatcher.addRepository",
    async () => {
      const url = await vscode.window.showInputBox({
        placeHolder:
          "粘贴 GitLab 仓库 URL (例如 https://gitlab.com/group/project/tree/main)",
        ignoreFocusOut: true,
      });

      if (url) {
        const config = vscode.workspace.getConfiguration("gitlabWatcher");
        const existingRepos = config.get<string[]>("repositories") || [];

        // Avoid duplicates
        if (!existingRepos.includes(url)) {
          const newRepos = [...existingRepos, url];
          // Save to Global User Settings
          await config.update(
            "repositories",
            newRepos,
            vscode.ConfigurationTarget.Global
          );
          vscode.window.showInformationMessage(
            `已添加监控仓库 (Added): ${url}`
          );
        } else {
          vscode.window.showInformationMessage(
            "该仓库已存在配置中 (Repository already exists)"
          );
        }
      }
    }
  );
  context.subscriptions.push(addRepoCommand);

  // Command: Remove Repository
  let removeRepoCommand = vscode.commands.registerCommand(
    "gitlabWatcher.removeRepository",
    async () => {
      const config = vscode.workspace.getConfiguration("gitlabWatcher");
      const existingRepos = config.get<string[]>("repositories") || [];

      if (existingRepos.length === 0) {
        vscode.window.showInformationMessage(
          "没有可移除的仓库配置 (No repositories to remove)"
        );
        return;
      }

      const picked = await vscode.window.showQuickPick(existingRepos, {
        placeHolder: "选择要移除的仓库 (Select to Remove)",
      });

      if (picked) {
        const newRepos = existingRepos.filter((r) => r !== picked);
        await config.update(
          "repositories",
          newRepos,
          vscode.ConfigurationTarget.Global
        );
        vscode.window.showInformationMessage(`已移除仓库 (Removed): ${picked}`);
      }
    }
  );
  context.subscriptions.push(removeRepoCommand);

  // Command: Set Work Hours
  let setWorkHoursCommand = vscode.commands.registerCommand(
    "gitlabWatcher.setWorkHours",
    async () => {
      const config = vscode.workspace.getConfiguration("gitlabWatcher");
      const currentHours = config.get<{ start: string; end: string }>(
        "workHours"
      );

      const start = await vscode.window.showInputBox({
        placeHolder: "设置上班时间 (Start Time)，格式 HH:MM，例如 09:00",
        value: currentHours?.start || "09:00",
        validateInput: (text) => {
          return /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/.test(text)
            ? null
            : "时间格式错误，请输入 HH:MM (Invalid format)";
        },
        ignoreFocusOut: true,
      });

      if (!start) return;

      const end = await vscode.window.showInputBox({
        placeHolder: "设置下班时间 (End Time)，格式 HH:MM，例如 18:00",
        value: currentHours?.end || "18:00",
        validateInput: (text) => {
          return /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/.test(text)
            ? null
            : "时间格式错误，请输入 HH:MM (Invalid format)";
        },
        ignoreFocusOut: true,
      });

      if (!end) return;

      await config.update(
        "workHours",
        { start, end },
        vscode.ConfigurationTarget.Global
      );
      vscode.window.showInformationMessage(
        `工作时间已设置为 (Work Hours Set): ${start} - ${end}`
      );
    }
  );
  context.subscriptions.push(setWorkHoursCommand);

  // Command: Set Poll Interval
  let setPollIntervalCommand = vscode.commands.registerCommand(
    "gitlabWatcher.setPollInterval",
    async () => {
      const config = vscode.workspace.getConfiguration("gitlabWatcher");
      const currentInterval = config.get<number>("pollInterval") || 60;

      const input = await vscode.window.showInputBox({
        placeHolder: "设置轮询间隔 (秒)，范围 60-3600，默认 60",
        value: currentInterval.toString(),
        validateInput: (text) => {
          const val = parseInt(text, 10);
          if (isNaN(val)) {
            return "请输入有效的数字 (Invalid number)";
          }
          if (val < 60 || val > 3600) {
            return "间隔必须在 60 到 3600 秒之间 (Must be between 60 and 3600)";
          }
          return null;
        },
        ignoreFocusOut: true,
      });

      if (input) {
        const interval = parseInt(input, 10);
        await config.update(
          "pollInterval",
          interval,
          vscode.ConfigurationTarget.Global
        );
        vscode.window.showInformationMessage(
          `轮询间隔已设置为 (Poll Interval Set): ${interval} 秒`
        );
      }
    }
  );
  context.subscriptions.push(setPollIntervalCommand);

  // Command: Set Max Recent Commits
  let setMaxRecentCommitsCommand = vscode.commands.registerCommand(
    "gitlabWatcher.setMaxRecentCommits",
    async () => {
      const config = vscode.workspace.getConfiguration("gitlabWatcher");
      const currentLimit = config.get<number>("maxRecentCommits") || 10;

      const input = await vscode.window.showInputBox({
        placeHolder: "设置历史提交记录数量 (1-50)，默认 10",
        value: currentLimit.toString(),
        validateInput: (text) => {
          const val = parseInt(text, 10);
          if (isNaN(val)) {
            return "请输入有效的数字 (Invalid number)";
          }
          if (val < 1 || val > 50) {
            return "数量必须在 1 到 50 之间 (Must be between 1 and 50)";
          }
          return null;
        },
        ignoreFocusOut: true,
      });

      if (input) {
        const limit = parseInt(input, 10);
        await config.update(
          "maxRecentCommits",
          limit,
          vscode.ConfigurationTarget.Global
        );
        vscode.window.showInformationMessage(
          `历史记录数量已设置为 (Max Commits Set): ${limit}`
        );
      }
    }
  );
  context.subscriptions.push(setMaxRecentCommitsCommand);

  // Listen for configuration changes
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("gitlabWatcher")) {
        if (scheduler) {
          console.log("Configuration changed, restarting scheduler...");
          scheduler.restart();
        }
      }
    })
  );

  // Initialize Scheduler
  scheduler = new PollingScheduler(storageManager);
  scheduler.start();
}

async function showRecentCommits(config: ParsedGitLabConfig, token: string) {
  const p = vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: `正在获取提交记录 (Fetching)... ${config.projectId}`,
      cancellable: false,
    },
    async () => {
      const limit = ConfigManager.getMaxRecentCommits();
      return await GitLabService.getRecentCommits(
        config.baseUrl,
        config.projectId,
        config.branch,
        token,
        limit
      );
    }
  );

  const commits = await p;

  if (commits.length === 0) {
    vscode.window.showInformationMessage(
      `未找到提交记录 (No commits found): ${config.projectId} (${config.branch})`
    );
    return;
  }

  const items = commits.map((c) => ({
    label: `$(git-commit) ${c.title}`,
    description: `$(account) ${c.author_name} • $(clock) ${new Date(
      c.created_at
    ).toLocaleString()}`,
    detail: `Hash: ${c.short_id}`,
    commit: c,
  }));

  const picked = await vscode.window.showQuickPick(items, {
    placeHolder: `最近提交记录 (Recent Commits): ${config.projectId}`,
    matchOnDescription: true,
    matchOnDetail: true,
  });

  if (picked) {
    // Validate and Clean URL
    let targetUrl = picked.commit.web_url;

    // Fallback if web_url is missing
    if (!targetUrl && picked.commit.id) {
      const cleanBase = config.baseUrl.replace(/\/$/, "");
      // Fix URL construction here too: remove /-/
      targetUrl = `${cleanBase}/${config.projectId}/commit/${picked.commit.id}`;
    }

    try {
      if (!targetUrl) {
        throw new Error("Commit URL is empty and could not be constructed");
      }
      // Ensure protocol
      if (!targetUrl.startsWith("http")) {
        // Try to fallback to base url schema if possible, or default https
        targetUrl = `https://${targetUrl}`;
      }

      const uri = vscode.Uri.parse(targetUrl, true); // strict mode
      await vscode.env.openExternal(uri);
    } catch (e: any) {
      console.error(`Failed to open URL: ${targetUrl}`, e);
      vscode.window.showErrorMessage(
        `Failed to open URL: ${targetUrl}. Error: ${e.message}`
      );
    }
  }
}

export function deactivate() {
  if (scheduler) {
    scheduler.stop();
  }
}
