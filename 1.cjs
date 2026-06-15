const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

function log(msg) {
  console.log(`[PromptGit Patch V2] ${msg}`);
}

try {
  log('Обновление логики коммитов и упрощение интерфейса...');

  // 1. Обновление CoreVCS.ts — авто-коммит всех измененных файлов
  const coreVcsPath = path.join(__dirname, 'src', 'vcs', 'CoreVCS.ts');
  const updatedCoreVcs = `import * as fs from 'fs/promises';
import * as path from 'path';
import * as crypto from 'crypto';
import * as vscode from 'vscode';

export interface PromptCommit {
  id: string;
  timestamp: number;
  message: string;
  files: { [relativeFilePath: string]: string }; // path -> object hash
}

export interface PromptIndex {
  staged: string[];
  tracked: string[];
}

export class CoreVCS {
  private workspaceRoot: string;
  private promptsDir: string;
  private objectsDir: string;
  private indexPath: string;
  private historyPath: string;

  constructor(workspaceRoot: string) {
    this.workspaceRoot = this.normalizePath(workspaceRoot);
    this.promptsDir = path.join(this.workspaceRoot, '.prompts');
    this.objectsDir = path.join(this.promptsDir, 'objects');
    this.indexPath = path.join(this.promptsDir, 'index.json');
    this.historyPath = path.join(this.promptsDir, 'history.json');
  }

  private normalizePath(filePath: string): string {
    return filePath.replace(/\\\\/g, '/');
  }

  public async init(): Promise<void> {
    try {
      await fs.mkdir(this.promptsDir, { recursive: true });
      await fs.mkdir(this.objectsDir, { recursive: true });

      try {
        await fs.access(this.indexPath);
      } catch {
        const defaultIndex: PromptIndex = { staged: [], tracked: [] };
        await fs.writeFile(this.indexPath, JSON.stringify(defaultIndex, null, 2), 'utf8');
      }

      try {
        await fs.access(this.historyPath);
      } catch {
        await fs.writeFile(this.historyPath, JSON.stringify([], null, 2), 'utf8');
      }
    } catch (err) {
      vscode.window.showErrorMessage('Не удалось инициализировать репозиторий промтов: ' + String(err));
    }
  }

  public async getWorkspaceFiles(): Promise<string[]> {
    const files = await vscode.workspace.findFiles('**/*.{prompt,md}', '**/node_modules/**');
    return files.map(uri => this.normalizePath(path.relative(this.workspaceRoot, uri.fsPath)));
  }

  public async getStatus(): Promise<{
    staged: string[];
    modified: string[];
    untracked: string[];
  }> {
    await this.init();

    const workspaceFiles = await this.getWorkspaceFiles();
    const index: PromptIndex = JSON.parse(await fs.readFile(this.indexPath, 'utf8'));
    const history: PromptCommit[] = JSON.parse(await fs.readFile(this.historyPath, 'utf8'));
    
    const lastCommit = history[history.length - 1];
    
    const staged = index.staged;
    const modified: string[] = [];
    const untracked: string[] = [];

    for (const relPath of workspaceFiles) {
      const fullPath = path.join(this.workspaceRoot, relPath);
      
      let fileContent = '';
      try {
        fileContent = await fs.readFile(fullPath, 'utf8');
      } catch {
        continue;
      }

      const fileHash = this.calculateHash(fileContent);

      if (staged.includes(relPath)) {
        continue;
      }

      if (!lastCommit || !lastCommit.files[relPath]) {
        untracked.push(relPath);
      } else {
        const objectHash = lastCommit.files[relPath];
        const objectPath = path.join(this.objectsDir, objectHash + '.txt');
        
        let originalContent = '';
        try {
          originalContent = await fs.readFile(objectPath, 'utf8');
        } catch {
          untracked.push(relPath);
          continue;
        }

        const originalHash = this.calculateHash(originalContent);
        if (fileHash !== originalHash) {
          modified.push(relPath);
        }
      }
    }

    return { staged, modified, untracked };
  }

  public async stageFile(relPath: string): Promise<void> {
    const index: PromptIndex = JSON.parse(await fs.readFile(this.indexPath, 'utf8'));
    const normalized = this.normalizePath(relPath);
    if (!index.staged.includes(normalized)) {
      index.staged.push(normalized);
      await fs.writeFile(this.indexPath, JSON.stringify(index, null, 2), 'utf8');
    }
  }

  public async unstageFile(relPath: string): Promise<void> {
    const index: PromptIndex = JSON.parse(await fs.readFile(this.indexPath, 'utf8'));
    const normalized = this.normalizePath(relPath);
    index.staged = index.staged.filter(p => p !== normalized);
    await fs.writeFile(this.indexPath, JSON.stringify(index, null, 2), 'utf8');
  }

  public async commit(message: string): Promise<void> {
    const index: PromptIndex = JSON.parse(await fs.readFile(this.indexPath, 'utf8'));
    const history: PromptCommit[] = JSON.parse(await fs.readFile(this.historyPath, 'utf8'));

    const status = await this.getStatus();
    // Собираем абсолютно все измененные, новые и подготовленные файлы для автоматического коммита
    const allChanges = Array.from(new Set([...status.staged, ...status.modified, ...status.untracked]));

    if (allChanges.length === 0) {
      throw new Error('Нет измененных файлов для коммита.');
    }

    const lastCommit = history[history.length - 1];
    const newCommitFiles: { [key: string]: string } = lastCommit ? { ...lastCommit.files } : {};

    for (const relPath of allChanges) {
      const fullPath = path.join(this.workspaceRoot, relPath);
      let content = '';
      try {
        content = await fs.readFile(fullPath, 'utf8');
      } catch (err) {
        throw new Error('Не удалось прочитать файл ' + relPath);
      }

      const hash = this.calculateHash(content);
      const objectPath = path.join(this.objectsDir, hash + '.txt');
      await fs.writeFile(objectPath, content, 'utf8');
      
      newCommitFiles[relPath] = hash;
    }

    const newCommit: PromptCommit = {
      id: 'commit_' + Date.now(),
      timestamp: Date.now(),
      message,
      files: newCommitFiles
    };

    history.push(newCommit);
    await fs.writeFile(this.historyPath, JSON.stringify(history, null, 2), 'utf8');

    // Очищаем индекс
    index.staged = [];
    await fs.writeFile(this.indexPath, JSON.stringify(index, null, 2), 'utf8');
  }

  public async getHistory(): Promise<PromptCommit[]> {
    await this.init();
    try {
      const content = await fs.readFile(this.historyPath, 'utf8');
      return JSON.parse(content);
    } catch {
      return [];
    }
  }

  public async getFileContentFromCommit(commitId: string, relPath: string): Promise<string> {
    const history: PromptCommit[] = JSON.parse(await fs.readFile(this.historyPath, 'utf8'));
    const commit = history.find(c => c.id === commitId);
    if (!commit) {
      throw new Error('Коммит не найден');
    }

    const hash = commit.files[relPath];
    if (!hash) {
      return '';
    }

    const objectPath = path.join(this.objectsDir, hash + '.txt');
    try {
      return await fs.readFile(objectPath, 'utf8');
    } catch {
      return '';
    }
  }

  public async checkoutFile(commitId: string, relPath: string): Promise<void> {
    const content = await this.getFileContentFromCommit(commitId, relPath);
    const fullPath = path.join(this.workspaceRoot, relPath);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, content, 'utf8');
  }

  private calculateHash(content: string): string {
    return crypto.createHash('sha1').update(content, 'utf8').digest('hex').substring(0, 12);
  }
}`;
  fs.writeFileSync(coreVcsPath, updatedCoreVcs, 'utf8');
  log('CoreVCS.ts обновлен.');

  // 2. Обновление UI-компонента StageTab.tsx — единый список изменений с автоактивацией кнопки коммита
  const stageTabPath = path.join(__dirname, 'src', 'webview', 'components', 'StageTab.tsx');
  const updatedStageTab = `import React, { useState } from 'react';
import { vscode } from '../vscode';
import { VCSStatus } from './Dashboard';

interface StageTabProps {
  status: VCSStatus;
}

export function StageTab({ status }: StageTabProps) {
  const [commitMsg, setCommitMsg] = useState('');

  // Объединяем все измененные, новые и подготовленные файлы в один список
  const allChanges = [
    ...status.modified.map(file => ({ path: file, status: 'modified', label: 'Изменен' })),
    ...status.untracked.map(file => ({ path: file, status: 'untracked', label: 'Новый' })),
    ...status.staged.map(file => ({ path: file, status: 'staged', label: 'Подготовлен' }))
  ];

  const handleCommit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commitMsg.trim()) return;
    vscode.postMessage({ type: 'commit', message: commitMsg });
    setCommitMsg('');
  };

  const handleViewDiff = (path: string) => {
    vscode.postMessage({ type: 'viewDiff', path });
  };

  const hasChanges = allChanges.length > 0;

  return (
    <div className="flex flex-col space-y-4">
      {/* Форма коммита */}
      <form onSubmit={handleCommit} className="flex flex-col space-y-2 bg-gray-900 p-2.5 rounded border border-gray-800">
        <textarea
          value={commitMsg}
          onChange={(e) => setCommitMsg(e.target.value)}
          placeholder="Что изменилось в промтах?"
          className="w-full bg-gray-950 border border-gray-700 rounded p-1.5 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 resize-none h-16 text-xs"
          required
        />
        <button
          type="submit"
          disabled={!hasChanges}
          className="w-full py-1.5 bg-green-700 hover:bg-green-600 disabled:bg-gray-800 disabled:text-gray-500 text-white font-bold rounded transition-colors text-xs"
        >
          Зафиксировать изменения ({allChanges.length})
        </button>
      </form>

      {/* Список обнаруженных измененных файлов */}
      {!hasChanges ? (
        <div className="text-center py-8 text-gray-500">
          <p>Изменений не обнаружено.</p>
          <p className="mt-1 text-[10px]">Отредактируйте файлы .prompt или .md в рабочей области.</p>
        </div>
      ) : (
        <div className="space-y-2">
          <h4 className="text-[10px] font-bold tracking-wider text-gray-400 uppercase mb-1">
            Обнаруженные изменения
          </h4>
          <div className="space-y-1">
            {allChanges.map(file => (
              <div key={file.path} className="flex items-center justify-between bg-gray-900 px-2 py-1.5 rounded border border-gray-850">
                <div className="flex flex-col min-w-0 pr-2">
                  <span className="truncate text-gray-200 font-mono text-xs" title={file.path}>
                    {file.path.split('/').pop()}
                  </span>
                  <span className={\`text-[9px] font-semibold \${
                    file.status === 'modified' ? 'text-blue-400' :
                    file.status === 'untracked' ? 'text-yellow-500' : 'text-green-400'
                  }\`}>
                    {file.label}
                  </span>
                </div>
                <button
                  onClick={() => handleViewDiff(file.path)}
                  className="p-1 text-gray-400 hover:text-white hover:bg-gray-800 rounded transition-colors shrink-0"
                  title="Посмотреть изменения"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10"/>
                    <line x1="12" y1="8" x2="12" y2="12"/>
                    <line x1="12" y1="16" x2="12.01" y2="16"/>
                  </svg>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}`;
  fs.writeFileSync(stageTabPath, updatedStageTab, 'utf8');
  log('StageTab.tsx обновлен.');

  // 3. Сборка проекта для применения изменений
  log('Сборка обновленного приложения...');
  execSync('npm run build', { stdio: 'inherit' });
  log('Изменения успешно применены! Перезапустите отладку (клавиша F5).');

} catch (err) {
  console.error('[Patch Error] Не удалось применить изменения: ', err);
}