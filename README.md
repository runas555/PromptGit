# PromptGit 🚀

**PromptGit** is a lightweight, offline-first local version control system (VCS) designed specifically for LLM prompts. Embedded directly into your VS Code sidebar, it replicates the native Git experience, allowing you to track, compare, and rollback prompt changes without cluttering your main codebase's repository history.

<p align="center">
  <img src="media/icon.svg" width="120" height="120" alt="PromptGit Logo">
</p>

---

## 📦 Why PromptGit?

Prompt engineering is highly iterative. Minor tweaks to a word or system variable can significantly change LLM behavior. Saving these experimental revisions to your main Git history leads to bloated commits. 

**PromptGit** solves this by:
* 📁 **Isolated Storage**: Storing your revisions in a local hidden `.prompts/` directory.
* ⚡ **Git-Like Workflow**: Instant tracking of `.prompt` and `.md` files in your workspace.
* 🧩 **Visual Integrity**: Merging seamlessly with the VS Code color palette and layout.
* 🏷️ **Native Badge Counts**: Displaying active modification counts directly on the Activity Bar icon.

---

## 🛠️ Key Features

* **Instant Detection & Auto-Commit**: Modified or newly added prompts are instantly detected. Enter a message and commit with one click.
* **Side-by-Side Diff Comparison**: Double-click any modified file to open the native VS Code split-screen diff editor.
* **Point-in-Time Checkout**: Browse your commit history, view file state at any commit, and restore past iterations easily.
* **Native VS Code Theme Matching**: Implements native VS Code CSS variables (`var(--vscode-...)`) to match light, dark, and high-contrast themes.
* **Zero Dependencies**: Pure JavaScript/TypeScript core with zero binary compilation (`node-gyp`) overhead. Highly compatible across Windows, macOS, and Linux.

---

## 🏗️ Architecture & Storage

PromptGit mirrors Git's low-level content-addressable storage mechanism inside your workspace:

```
YOUR_WORKSPACE/
├── .prompts/              <-- Hidden offline repository (excluded from VS Code tree)
│   ├── index.json         <-- Index tracking changes
│   ├── history.json       <-- Chronological commit log (metadata, tree states)
│   └── objects/           <-- Content snapshots named by content hash
│       ├── a1b2c3d4e5f6.txt
│       └── f8e7d6c5b4a3.txt
```

---

## 🚀 Quick Start

### Installation & Run

1. Open the project root folder in VS Code.
2. Build the extension and Webview assets:
   ```bash
   npm run build
   ```
3. Press **`F5`** to launch a development host window.
4. VS Code will open a secure sandboxed environment bound to the `/test-workspace` directory containing pre-configured demo prompts.

### Basic Workflow

1. Open any `.prompt` or `.md` file in `test-workspace/` and make changes (e.g., update a system instruction).
2. Save the file.
3. Look at the Activity Bar: the **PromptGit** icon badge will display the updated count of modified files.
4. Open the PromptGit panel, type a short message (e.g., `"Optimize code refactoring prompt"`), and click **Commit**.
5. Your change is saved, and your history is updated. Switch to the **History** tab to see your progress or checkout previous versions.

---

## ⚙️ Extension Settings

PromptGit automatically excludes its database directory from the explorer tree to avoid visual clutter. It registers these workspace settings automatically in `.vscode/settings.json`:

```json
{
  "files.exclude": {
    "**/.prompts": true,
    "dist": true
  }
}
```

---

## 🛠️ Technical Implementation Highlights

* **Cross-Platform Path Integrity**: File paths are normalized to POSIX format (`/` separators) before indexing, ensuring seamless sharing across Windows, macOS, and Linux environments.
* **Asynchronous File Scanning**: Directories are scanned using VS Code's background search worker process (`vscode.workspace.findFiles`), preventing main event loop blockages in large workspaces.
* **Dynamic Badge Synchronization**: Updates badge counts asynchronously via the `WebviewView.badge` API on file-save events.

---

## 📄 License

This project is licensed under the MIT License.