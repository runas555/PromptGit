const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

function log(msg) {
  console.log(`[PromptGit UI Patch] ${msg}`);
}

try {
  log('Запуск обновления интерфейса под стиль Source Control...');

  // 1. Обновление SidebarProvider.ts для управления бейджем на иконке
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
            await this.updateStatusAndBadge();
            break;
          }
          case 'stageFile': {
            await this.vcs.stageFile(data.path);
            await this.updateStatusAndBadge();
            break;
          }
          case 'unstageFile': {
            await this.vcs.unstageFile(data.path);
            await this.updateStatusAndBadge();
            break;
          }
          case 'commit': {
            await this.vcs.commit(data.message);
            vscode.window.showInformationMessage('Коммит создан успешно.');
            await this.updateStatusAndBadge();
            const history = await this.vcs.getHistory();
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
            vscode.window.showInformationMessage(\`Файл \${data.path} успешно откатан.\`);
            await this.updateStatusAndBadge();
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

  private async updateStatusAndBadge() {
    if (!this._view || !this.vcs) return;
    const status = await this.vcs.getStatus();
    this._view.webview.postMessage({ type: 'statusUpdate', data: status });

    // Рассчитываем общее число изменений для бейджа
    const totalChanges = status.staged.length + status.modified.length + status.untracked.length;
    
    // Обновляем нативный бейдж на иконке боковой панели
    if (totalChanges > 0) {
      this._view.badge = { value: totalChanges, tooltip: \`Изменено промтов: \${totalChanges}\` };
    } else {
      this._view.badge = undefined;
    }
  }

  public async refresh() {
    if (this._view && this.vcs) {
      await this.updateStatusAndBadge();
      const history = await this.vcs.getHistory();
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
      return \`<html><body><h3>Ошибка сборки Webview.</h3></body></html>\`;
    }

    const webviewRootUri = webview.asWebviewUri(vscode.Uri.file(distPath));
    const assetRegex = new RegExp('(href|src)="(?:\\\\.\\\\/|\\\\/)?assets\\\\/([^"]+)"', 'g');

    html = html.replace(assetRegex, (match, p1, p2) => {
      return p1 + '="' + webviewRootUri.toString() + '/assets/' + p2 + '"';
    });

    return html;
  }
}`;
  fs.writeFileSync(sidebarProviderPath, updatedSidebarProvider, 'utf8');
  log('Провайдер SidebarProvider.ts успешно обновлен.');

  // 2. Обновление StageTab.tsx — Полная пиксельная копия Source Control (Git) UI
  const stageTabPath = path.join(__dirname, 'src', 'webview', 'components', 'StageTab.tsx');
  const updatedStageTab = `import React, { useState } from 'react';
import { vscode } from '../vscode';
import { VCSStatus } from './Dashboard';

interface StageTabProps {
  status: VCSStatus;
}

export function StageTab({ status }: StageTabProps) {
  const [commitMsg, setCommitMsg] = useState('');
  const [isCollapsed, setIsCollapsed] = useState(false);

  // Объединяем все измененные и новые файлы
  const allChanges = [
    ...status.modified.map(file => ({ path: file, status: 'M', label: 'M', color: 'text-yellow-500 hover:text-yellow-400' })),
    ...status.untracked.map(file => ({ path: file, status: 'U', label: 'U', color: 'text-green-500 hover:text-green-400' })),
    ...status.staged.map(file => ({ path: file, status: 'S', label: 'A', color: 'text-emerald-400 hover:text-emerald-300' }))
  ];

  const handleCommit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commitMsg.trim() || allChanges.length === 0) return;
    vscode.postMessage({ type: 'commit', message: commitMsg });
    setCommitMsg('');
  };

  const handleViewDiff = (path: string) => {
    vscode.postMessage({ type: 'viewDiff', path });
  };

  return (
    <div className="flex flex-col h-full select-none text-[11px] font-sans">
      
      {/* Стилизованный блок коммита под Git */}
      <form onSubmit={handleCommit} className="flex flex-col px-1 pb-3 pt-1 space-y-1.5 border-b border-gray-800">
        <div className="relative">
          <textarea
            value={commitMsg}
            onChange={(e) => setCommitMsg(e.target.value)}
            placeholder="Message (Ctrl+Enter to commit...)"
            className="w-full bg-gray-950 text-gray-200 border border-gray-800 rounded px-2 py-1 h-14 resize-none text-[11px] placeholder-gray-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                handleCommit(e);
              }
            }}
          />
        </div>

        {/* Сплит-кнопка Commit */}
        <div className="flex rounded overflow-hidden">
          <button
            type="submit"
            disabled={allChanges.length === 0}
            className="flex-1 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-800 disabled:text-gray-500 text-white font-medium py-1 px-3 flex items-center justify-center space-x-1 transition-colors border-r border-blue-700 disabled:border-gray-800"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="mr-1">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
            Commit
          </button>
          <button
            type="button"
            disabled={allChanges.length === 0}
            className="bg-blue-600 hover:bg-blue-500 disabled:bg-gray-800 disabled:text-gray-500 text-white p-1 flex items-center justify-center transition-colors"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="6 9 12 15 18 9"/>
            </svg>
          </button>
        </div>
      </form>

      {/* Секция Changes */}
      <div className="flex flex-col mt-2">
        <div 
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="flex items-center justify-between px-2 py-1 cursor-pointer hover:bg-gray-900 text-gray-400 font-bold tracking-wide uppercase select-none"
        >
          <div className="flex items-center space-x-1">
            <svg 
              xmlns="http://www.w3.org/2000/svg" 
              width="10" 
              height="10" 
              viewBox="0 0 24 24" 
              fill="none" 
              stroke="currentColor" 
              strokeWidth="2.5" 
              className={\`transform transition-transform \${isCollapsed ? '-rotate-90' : ''}\`}
            >
              <polyline points="6 9 12 15 18 9"/>
            </svg>
            <span>Changes</span>
          </div>
          {allChanges.length > 0 && (
            <span className="bg-gray-800 text-gray-300 rounded-full px-1.5 py-0.2 text-[10px] font-bold min-w-[16px] text-center">
              {allChanges.length}
            </span>
          )}
        </div>

        {/* Список файлов */}
        {!isCollapsed && (
          <div className="mt-1 flex flex-col">
            {allChanges.length === 0 ? (
              <div className="text-center py-6 text-gray-500 italic text-[10px]">
                No changes detected in prompt files
              </div>
            ) : (
              allChanges.map(file => {
                const dir = file.path.includes('/') ? file.path.substring(0, file.path.lastIndexOf('/')) : '';
                return (
                  <div 
                    key={file.path} 
                    onClick={() => handleViewDiff(file.path)}
                    className="group flex items-center justify-between px-3 py-1 hover:bg-gray-900 cursor-pointer transition-colors"
                  >
                    {/* Левая часть: Иконка и имя */}
                    <div className="flex items-center space-x-2 min-w-0 flex-1">
                      {/* Иконка файла */}
                      <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-gray-400 shrink-0">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                        <polyline points="14 2 14 8 20 8"/>
                        <line x1="16" y1="13" x2="8" y2="13"/>
                        <line x1="16" y1="17" x2="8" y2="17"/>
                        <polyline points="10 9 9 9 8 9"/>
                      </svg>
                      
                      <span className="text-gray-200 truncate font-medium text-xs">
                        {file.path.split('/').pop()}
                      </span>
                      
                      {dir && (
                        <span className="text-gray-500 truncate text-[10px] font-normal font-mono">
                          {dir}
                        </span>
                      )}
                    </div>

                    {/* Правая часть: действия при наведении и постоянный индикатор M/U */}
                    <div className="flex items-center space-x-2 shrink-0">
                      {/* Кнопка Diff (Появляется только при наведении) */}
                      <div className="hidden group-hover:flex items-center">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleViewDiff(file.path);
                          }}
                          className="p-0.5 text-gray-400 hover:text-white rounded hover:bg-gray-800"
                          title="Open Changes"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="10"/>
                            <line x1="12" y1="8" x2="12" y2="12"/>
                            <line x1="12" y1="16" x2="12.01" y2="16"/>
                          </svg>
                        </button>
                      </div>

                      {/* Буквенный индикатор статуса (Желтый 'M', Зеленый 'U') */}
                      <span className={\`font-bold font-mono text-[10px] w-4 text-center select-none \${file.color}\`}>
                        {file.label}
                      </span>
                    </div>

                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

    </div>
  );
}`;
  fs.writeFileSync(stageTabPath, updatedStageTab, 'utf8');
  log('Компонент StageTab.tsx успешно обновлен.');

  // 3. Пересборка
  log('Запуск финальной компиляции для применения изменений...');
  execSync('npm run build', { stdio: 'inherit' });
  log('Обновление завершено! Нажмите F5 в VS Code для запуска расширения.');

} catch (err) {
  console.error('[UI Patch Error] Не удалось применить изменения: ', err);
}