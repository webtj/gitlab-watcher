# GitLab Watcher (GitLab 提交监控助手)

👋 **GitLab Watcher** 是一款专为开发者打造的 VS Code 插件，让你**不用切浏览器**，在编辑器底部就能实时看到 GitLab 仓库的最新代码提交。

告别“忘记 Pull 代码”导致的冲突，告别“不知道同事代码合没合”的焦虑！

---

## 📦 如何安装

1.  获取安装包：**`gitlab-watcher-x.x.x.vsix`**
2.  在 VS Code 中，点击左侧扩展图标 (Extensions)。
3.  点击右上角的 `...` (更多) 菜单。
4.  选择 **Install from VSIX...**，选中安装包即可。

---

## 🚀 三步极速上手 (傻瓜版)

### 第一步：告诉插件你是谁 (配置 Token)
插件需要权限去访问你的 GitLab。

1.  打开你的 GitLab 网页，点击右上角头像 -> **Edit profile** (或 Settings)。
2.  左侧菜单点击 **Access Tokens**。
3.  **Token Name**: 随便填 (例如 `vscode`)。
4.  **Scopes**: 勾选 **`read_api`** (只读权限，很安全)。
5.  点击 **Create personal access token**，复制生成的字符串（例如 `glpat-xxxxxx`）。
6.  回到 VS Code：
    *   按下 `Cmd+Shift+P` (Win: `Ctrl+Shift+P`) 打开命令面板。
    *   输入 **`Set Token`**，选择 **`GitLab Watcher: 配置 Token`**。
    *   粘贴 Token，回车！

### 第二步：告诉插件看哪里 (添加仓库)
1.  打开你想监控的 GitLab 仓库页面 (浏览器地址栏那个 URL)。
    *   例如：`https://gitlab.com/my-group/my-project/tree/main`
2.  回到 VS Code：
    *   按下 `Cmd+Shift+P`。
    *   输入 **`Add Repository`**，选择 **`GitLab Watcher: 添加监控仓库`**。
    *   粘贴 URL，回车！

### 第三步：看状态栏 (完工！)
看 VS Code 底部右下角（通知铃铛旁边）：
*   👁 **`GitLab: watching`**：表示正在工作中，有新提交会弹窗通知。
*   🚫 **`GitLab: off work`**：表示现在是下班时间，插件正在休息。

---

## 🎮 常用功能

所有功能都在命令面板 (`Cmd+Shift+P`) 里，输入 `GitLab` 就能看到：

*   **手动检查** (`Check Now`)：
    *   想立刻看看有没有新代码？点一下状态栏图标，或者运行此命令。
    *   它会列出最近 **10条** (可配置) 提交记录，点击就能去浏览器看详情。

*   **设置工作时间** (`Set Work Hours`)：
    *   拒绝内卷！设置你的上下班时间 (例如 `09:30` - `18:30`)。
    *   下班后插件会自动静音，不再弹窗打扰你。

*   **移除仓库** (`Remove Repository`)：
    *   项目做完了？用这个命令把它从监控列表里删掉。

---

## ⚙️ 高级设置 (可选)

觉得默认设置不爽？都可以改：

*   **轮询间隔**：默认 **60秒** 查一次。觉得太慢或太快？
    *   运行命令：**`GitLab Watcher: 设置轮询间隔`** (范围 60-3600秒)。
*   **历史记录数量**：默认看最近 **10条**。
    *   运行命令：**`GitLab Watcher: 设置历史记录数量`** (范围 1-50条)。

---

## ❓ 常见问题

**Q: 我打开了 5 个 VS Code 窗口，会发 5 次请求吗？**
A: **绝对不会**。插件有智能锁，所有窗口共享一个大脑，同一时间只有一个在干活，放心用，不卡顿。

**Q: 状态栏显示 `Auth Failed` 怎么办？**
A: 说明 Token 过期或者填错了。直接点击那个报错图标，它会弹窗让你重新输入 Token。

**Q: 为什么添加仓库提示 URL 不对？**
A: 请直接复制浏览器地址栏的完整链接，支持项目主页 (`/`) 或特定分支页面 (`/tree/dev`)。

---
**Enjoy Coding!** 🚀
