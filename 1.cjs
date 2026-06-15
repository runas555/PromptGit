const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

function log(msg) {
  console.log(`[PromptGit Patch] ${msg}`);
}

try {
  log('Запуск исправления путей и ресурсов...');

  // 1. Обновление провайдера SidebarProvider.ts с корректным регулярным выражением
  const sidebarProviderPath = path.join(__dirname, 'src', 'providers', 'SidebarProvider.ts');
  
  const updatedSidebarProvider = `import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { CoreVCS } from '../vcs/CoreVCS';

export class SidebarProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'promptgit.sidebar';
  private _view?: vscode.WebviewView;
  private vcs?: CoreVCS;

  constructor(private readonly _extensionUri: vscode.Uri) {
    if (vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0) {
      this.vcs = new CoreVCS(vscode.workspace.workspaceFolders[0].uri.fsPath);
    }
  }

  public resolveWebviewView(
    webviewView: vscode.WebviewView,
    context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken
  ) {
    this._view = webviewView;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this._extensionUri]
    };

    webviewView.webview.html = this._getHtmlForWebview(webviewView.webview);

    webviewView.webview.onDidReceiveMessage(async (data) => {
      if (!this.vcs) {
        vscode.window.showErrorMessage('Рабочая область не открыта.');
        return;
      }

      try {
        switch (data.type) {
          case 'getStatus': {
            const status = await this.vcs.getStatus();
            webviewView.webview.postMessage({ type: 'statusUpdate', data: status });
            break;
          }
          case 'stageFile': {
            await this.vcs.stageFile(data.path);
            const status = await this.vcs.getStatus();
            webviewView.webview.postMessage({ type: 'statusUpdate', data: status });
            break;
          }
          case 'unstageFile': {
            await this.vcs.unstageFile(data.path);
            const status = await this.vcs.getStatus();
            webviewView.webview.postMessage({ type: 'statusUpdate', data: status });
            break;
          }
          case 'commit': {
            await this.vcs.commit(data.message);
            vscode.window.showInformationMessage('Коммит успешно создан.');
            const status = await this.vcs.getStatus();
            const history = await this.vcs.getHistory();
            webviewView.webview.postMessage({ type: 'statusUpdate', data: status });
            webviewView.webview.postMessage({ type: 'historyUpdate', data: history });
            break;
          }
          case 'getHistory': {
            const history = await this.vcs.getHistory();
            webviewView.webview.postMessage({ type: 'historyUpdate', data: history });
            break;
          }
          case 'checkoutFile': {
            await this.vcs.checkoutFile(data.commitId, data.path);
            vscode.window.showInformationMessage(\`Файл \${data.path} откачен.\`);
            const status = await this.vcs.getStatus();
            webviewView.webview.postMessage({ type: 'statusUpdate', data: status });
            break;
          }
          case 'viewDiff': {
            await this.openDiffWindow(data.path, data.commitId);
            break;
          }
        }
      } catch (err) {
        vscode.window.showErrorMessage('Ошибка PromptGit: ' + String(err));
      }
    });
  }

  public async refresh() {
    if (this._view && this.vcs) {
      const status = await this.vcs.getStatus();
      const history = await this.vcs.getHistory();
      this._view.webview.postMessage({ type: 'statusUpdate', data: status });
      this._view.webview.postMessage({ type: 'historyUpdate', data: history });
    }
  }

  private async openDiffWindow(relPath: string, commitId?: string) {
    if (!this.vcs || !vscode.workspace.workspaceFolders) return;
    const rootPath = vscode.workspace.workspaceFolders[0].uri.fsPath;
    const localFileUri = vscode.Uri.file(path.join(rootPath, relPath));

    let title = \`Сравнение \${path.basename(relPath)}\`;
    let originalUri: vscode.Uri;

    if (commitId) {
      const tempContent = await this.vcs.getFileContentFromCommit(commitId, relPath);
      const tempUri = vscode.Uri.parse(\`promptgit-temp:\${commitId}/\${relPath}\`);
      
      this.registerTempDocProvider(tempUri.scheme, tempContent);
      originalUri = tempUri;
      title = \`\${path.basename(relPath)} (Коммит \${commitId.substring(7, 13)})\`;
    } else {
      const history = await this.vcs.getHistory();
      if (history.length === 0) {
        vscode.window.showInformationMessage('Нет коммитов для сравнения.');
        return;
      }
      const lastCommit = history[history.length - 1];
      const tempContent = await this.vcs.getFileContentFromCommit(lastCommit.id, relPath);
      const tempUri = vscode.Uri.parse(\`promptgit-temp:last/\${relPath}\`);
      
      this.registerTempDocProvider(tempUri.scheme, tempContent);
      originalUri = tempUri;
      title = \`\${path.basename(relPath)} ↔ Последний коммит\`;
    }

    await vscode.commands.executeCommand('vscode.diff', originalUri, localFileUri, title);
  }

  private registerTempDocProvider(scheme: string, content: string) {
    vscode.workspace.registerTextDocumentContentProvider(scheme, {
      provideTextDocumentContent(): string {
        return content;
      }
    });
  }

  private _getHtmlForWebview(webview: vscode.Webview): string {
    const distPath = path.join(this._extensionUri.fsPath, 'dist', 'webview');
    const htmlPath = path.join(distPath, 'index.html');
    
    let html = '';
    try {
      html = fs.readFileSync(htmlPath, 'utf8');
    } catch {
      return \`<html><body><h3>Ошибка сборки Webview. Запустите сборку заново.</h3></body></html>\`;
    }

    const webviewRootUri = webview.asWebviewUri(vscode.Uri.file(distPath));

    // Регулярное выражение, корректно обрабатывающее как "./assets/...", так и "assets/...", "/assets/..."
    const assetRegex = new RegExp('(href|src)="(?:\\\\.\\\\/|\\\\/)?assets\\\\/([^"]+)"', 'g');

    html = html.replace(assetRegex, (match, p1, p2) => {
      return p1 + '="' + webviewRootUri.toString() + '/assets/' + p2 + '"';
    });

    return html;
  }
}`;

  fs.writeFileSync(sidebarProviderPath, updatedSidebarProvider, 'utf8');
  log('Файл SidebarProvider.ts успешно обновлен.');

  // 2. Проверка и принудительное создание директории media для иконки
  const mediaDir = path.join(__dirname, 'media');
  if (!fs.existsSync(mediaDir)) {
    fs.mkdirSync(mediaDir);
    log('Создана папка media.');
  }

  const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">
  <rect width="100" height="100" rx="20" fill="#1e1e2e"/>
  <path d="M50 20 L25 45 H40 V80 H60 V45 H75 Z" fill="#cdd6f4"/>
  <circle cx="50" cy="50" r="10" fill="#f5c2e7"/>
</svg>`;
  fs.writeFileSync(path.join(mediaDir, 'icon.svg'), iconSvg, 'utf8');
  log('Иконка icon.svg успешно создана в папке media.');

  // 3. Запуск пересборки проекта
  log('Запуск пересборки проекта для применения изменений...');
  execSync('npm run build', { stdio: 'inherit' });
  log('Проект успешно пересобран. Перезапустите отладку в VS Code (F5).');

} catch (err) {
  console.error('[Patch Error] Не удалось применить исправления: ', err);
}