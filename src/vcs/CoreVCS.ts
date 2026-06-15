import * as fs from 'fs/promises';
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
  staged: string[]; // array of normalized relative paths
  tracked: string[]; // files we are tracking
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
    return filePath.replace(/\\/g, '/');
  }

  public async init(): Promise<void> {
    try {
      await fs.mkdir(this.promptsDir, { recursive: true });
      await fs.mkdir(this.objectsDir, { recursive: true });

      // Инициализируем пустой индекс, если его нет
      try {
        await fs.access(this.indexPath);
      } catch {
        const defaultIndex: PromptIndex = { staged: [], tracked: [] };
        await fs.writeFile(this.indexPath, JSON.stringify(defaultIndex, null, 2), 'utf8');
      }

      // Инициализируем пустую историю коммитов, если ее нет
      try {
        await fs.access(this.historyPath);
      } catch {
        await fs.writeFile(this.historyPath, JSON.stringify([], null, 2), 'utf8');
      }
    } catch (err) {
      vscode.window.showErrorMessage('Не удалось инициализировать репозиторий промтов: ' + String(err));
    }
  }

  // Получить список всех файлов .prompt и .md в рабочей области асинхронно
  public async getWorkspaceFiles(): Promise<string[]> {
    const files = await vscode.workspace.findFiles('**/*.{prompt,md}', '**/node_modules/**');
    return files.map(uri => this.normalizePath(path.relative(this.workspaceRoot, uri.fsPath)));
  }

  // Получить статус изменений относительно последнего коммита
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

      // Если файл в staged, проверяем, изменился ли он относительно коммита
      if (staged.includes(relPath)) {
        continue; // Уже подготовлен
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

  // Добавить файл в стадию подготовки (Stage)
  public async stageFile(relPath: string): Promise<void> {
    const index: PromptIndex = JSON.parse(await fs.readFile(this.indexPath, 'utf8'));
    const normalized = this.normalizePath(relPath);
    if (!index.staged.includes(normalized)) {
      index.staged.push(normalized);
      await fs.writeFile(this.indexPath, JSON.stringify(index, null, 2), 'utf8');
    }
  }

  // Убрать файл из стадии подготовки (Unstage)
  public async unstageFile(relPath: string): Promise<void> {
    const index: PromptIndex = JSON.parse(await fs.readFile(this.indexPath, 'utf8'));
    const normalized = this.normalizePath(relPath);
    index.staged = index.staged.filter(p => p !== normalized);
    await fs.writeFile(this.indexPath, JSON.stringify(index, null, 2), 'utf8');
  }

  // Сделать коммит
  public async commit(message: string): Promise<void> {
    const index: PromptIndex = JSON.parse(await fs.readFile(this.indexPath, 'utf8'));
    const history: PromptCommit[] = JSON.parse(await fs.readFile(this.historyPath, 'utf8'));

    if (index.staged.length === 0) {
      throw new Error('Нет подготовленных файлов для коммита.');
    }

    const lastCommit = history[history.length - 1];
    const newCommitFiles: { [key: string]: string } = lastCommit ? { ...lastCommit.files } : {};

    for (const relPath of index.staged) {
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

    // Очищаем стадию подготовки
    index.staged = [];
    await fs.writeFile(this.indexPath, JSON.stringify(index, null, 2), 'utf8');
  }

  // Получить историю коммитов
  public async getHistory(): Promise<PromptCommit[]> {
    await this.init();
    try {
      const content = await fs.readFile(this.historyPath, 'utf8');
      return JSON.parse(content);
    } catch {
      return [];
    }
  }

  // Получить контент файла из конкретного коммита
  public async getFileContentFromCommit(commitId: string, relPath: string): Promise<string> {
    const history: PromptCommit[] = JSON.parse(await fs.readFile(this.historyPath, 'utf8'));
    const commit = history.find(c => c.id === commitId);
    if (!commit) {
      throw new Error('Коммит не найден');
    }

    const hash = commit.files[relPath];
    if (!hash) {
      return ''; // Файл не существовал в этом коммите
    }

    const objectPath = path.join(this.objectsDir, hash + '.txt');
    try {
      return await fs.readFile(objectPath, 'utf8');
    } catch {
      return '';
    }
  }

  // Откатить (Checkout) конкретный файл на версию из коммита
  public async checkoutFile(commitId: string, relPath: string): Promise<void> {
    const content = await this.getFileContentFromCommit(commitId, relPath);
    const fullPath = path.join(this.workspaceRoot, relPath);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, content, 'utf8');
  }

  private calculateHash(content: string): string {
    return crypto.createHash('sha1').update(content, 'utf8').digest('hex').substring(0, 12);
  }
}