import * as vscode from "vscode";
import { ConfigManager } from "./config";
import { StorageManager } from "./storage";
import { GitLabService } from "./gitlab-service";
import { NotificationCenter } from "./notifier";

export class PollingScheduler {
  private timeoutId: NodeJS.Timeout | undefined;
  private isRunning: boolean = false;
  private statusBarItem: vscode.StatusBarItem;

  constructor(private storageManager: StorageManager) {
    this.statusBarItem = vscode.window.createStatusBarItem(
      vscode.StatusBarAlignment.Right,
      100
    );
    this.statusBarItem.command = "gitlabWatcher.checkNow";
  }

  start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.scheduleNext(true);
    this.updateStatusBar(true);
  }

  stop() {
    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
      this.timeoutId = undefined;
    }
    this.isRunning = false;
    this.updateStatusBar(false);
  }

  restart() {
    this.stop();
    this.start();
  }

  private scheduleNext(immediate: boolean = false) {
    if (!this.isRunning) return;

    const intervalSeconds = ConfigManager.getPollInterval();
    const delay = immediate ? 0 : Math.max(intervalSeconds, 10) * 1000;

    console.log(`Next check in ${delay}ms`);

    this.timeoutId = setTimeout(async () => {
      await this.checkNow(false); // Scheduled checks are not forced
      if (this.isRunning) {
        this.scheduleNext();
      }
    }, delay);
  }

  private isWithinWorkHours(): boolean {
    const workHours = ConfigManager.getWorkHours();

    // If workHours is undefined (not configured), we are always "within" work hours (i.e., running 24/7)
    if (!workHours) {
      return true;
    }

    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    const [startH, startM] = workHours.start.split(":").map(Number);
    const [endH, endM] = workHours.end.split(":").map(Number);

    const startMinutes = startH * 60 + startM;
    const endMinutes = endH * 60 + endM;

    if (startMinutes <= endMinutes) {
      // Standard day shift (e.g., 09:00 - 18:00)
      return currentMinutes >= startMinutes && currentMinutes <= endMinutes;
    } else {
      // Overnight shift (e.g., 22:00 - 06:00)
      return currentMinutes >= startMinutes || currentMinutes <= endMinutes;
    }
  }

  /**
   * Perform a check for new commits.
   * @param force If true, ignores work hours restrictions.
   */
  async checkNow(force: boolean = false) {
    // Check Work Hours (unless forced)
    if (!force && !this.isWithinWorkHours()) {
      this.updateStatusBar(false); // Update text to Off Work
      return; // Skip checking
    }

    // Shared Lock Check (Multi-window coordination)
    // If another window has polled recently (within the interval), we skip this poll.
    // NOTE: If force=true, we skip this lock to allow immediate manual check.
    if (!force) {
      const lastPollTime = this.storageManager.getLastPollTime();
      const intervalMs = ConfigManager.getPollInterval() * 1000;
      // We use a small buffer (e.g. 2s) to account for execution time
      if (lastPollTime && Date.now() - lastPollTime < intervalMs - 2000) {
        console.log("Skipping poll - handled by another window recently.");
        this.updateStatusBar(true);
        return;
      }
    }

    // Update global timestamp to claim this poll slot
    await this.storageManager.setLastPollTime(Date.now());

    this.statusBarItem.text = "$(sync~spin) GitLab: 检查中 (Checking)...";
    this.statusBarItem.show();

    const token = ConfigManager.getToken();
    if (!token) {
      console.warn("No GitLab token found in settings.");
      this.statusBarItem.text = "$(alert) GitLab: 未配置 Token";
      this.statusBarItem.tooltip =
        "请在设置中配置 gitlabWatcher.token (Please configure token)";
      this.statusBarItem.command = "gitlabWatcher.setToken";
      this.statusBarItem.show();
      this.stop();
      return;
    }

    const configs = ConfigManager.getConfigs();
    if (configs.length === 0) {
      this.statusBarItem.text = "$(eye-closed) GitLab: 未配置仓库";
      this.statusBarItem.tooltip = "请添加监控仓库 (Please add repository)";
      this.statusBarItem.command = "gitlabWatcher.addRepository";
      this.statusBarItem.show();
      return;
    }

    const promises = configs.map(async (config) => {
      try {
        const latestCommit = await GitLabService.getLatestCommit(
          config.baseUrl,
          config.projectId,
          config.branch,
          token
        );

        if (latestCommit) {
          const lastSha = this.storageManager.getLastCommit(
            config.projectId,
            config.branch
          );

          if (lastSha && lastSha !== latestCommit.id) {
            await NotificationCenter.notifyNewCommit(
              config.projectId,
              config.branch,
              latestCommit,
              config.baseUrl // Pass baseUrl here
            );
          }

          if (lastSha !== latestCommit.id) {
            await this.storageManager.setLastCommit(
              config.projectId,
              config.branch,
              latestCommit.id
            );
          }
        }
      } catch (err: any) {
        console.error(`Error checking ${config.projectId}:`, err);

        if (err.message === "Unauthorized") {
          const action = await vscode.window.showErrorMessage(
            `GitLab 认证失败 (Auth Failed): ${config.projectId}。请检查 Token。`,
            "配置 Token (Set Token)"
          );
          if (action === "配置 Token (Set Token)") {
            vscode.commands.executeCommand("gitlabWatcher.setToken");
          }
          this.stop();
          this.statusBarItem.text = "$(alert) GitLab: Auth Failed";
          this.statusBarItem.command = "gitlabWatcher.setToken";
          return;
        }

        // Handle 404 (Project Not Found)
        if (err.response?.status === 404) {
          vscode.window.showWarningMessage(
            `GitLab 项目未找到 (Project Not Found): ${config.projectId}。请检查 URL 配置。`
          );
          // We don't stop polling for 404, just warn, maybe the project is temporarily unavailable
          // But logging it to status bar might be helpful
          this.statusBarItem.tooltip = `上次错误 (Last Error): 404 - ${config.projectId}`;
        }
      }
    });

    await Promise.all(promises);

    if (this.isRunning) {
      // If forced, we still update status bar to "Watching".
      // Next scheduled check will revert to "Off Work" if still outside hours.
      // Fix: If off-work, we should revert to Off Work immediately, unless we are "watching" which implies active polling.
      // But user wants manual check to NOT enable polling.
      if (this.isWithinWorkHours()) {
        this.updateStatusBar(true);
      } else {
        this.updateStatusBar(false);
      }
    }
  }

  private updateStatusBar(active: boolean) {
    const pollInterval = ConfigManager.getPollInterval();
    const workHours = ConfigManager.getWorkHours();
    const workHoursText = workHours
      ? `${workHours.start}-${workHours.end}`
      : "全天 (24h)";

    if (active) {
      this.statusBarItem.text = "$(eye) GitLab: watching";
      this.statusBarItem.tooltip = `监控中 (Watching)\n刷新频次: ${pollInterval}秒/次\n生效时间: ${workHoursText}\n\n点击立即检查更新`;
      this.statusBarItem.command = "gitlabWatcher.checkNow";
    } else {
      // Logic for inactive state
      if (!this.isWithinWorkHours()) {
        this.statusBarItem.text = "$(eye-closed) GitLab: off work";
        this.statusBarItem.tooltip = `下班休息中 (Off Work)\n刷新频次: 已暂停\n生效时间: ${workHoursText}\n\n点击仅查看历史记录`;
        this.statusBarItem.command = "gitlabWatcher.checkNow"; // Still clickable
      } else {
        if (
          !this.statusBarItem.text.includes("Auth Failed") &&
          !this.statusBarItem.text.includes("未配置 Token")
        ) {
          this.statusBarItem.text = "$(eye-closed) GitLab: 已暂停 (Paused)";
        }
      }
    }
    this.statusBarItem.show();
  }
}
