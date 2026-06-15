import * as vscode from 'vscode';
import { SidebarProvider } from './providers/SidebarProvider';

export function activate(context: vscode.ExtensionContext) {
  const provider = new SidebarProvider(context.extensionUri);

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(
      SidebarProvider.viewType,
      provider
    )
  );

  // Регистрация команды обновления
  context.subscriptions.push(
    vscode.commands.registerCommand('promptgit.refresh', () => {
      provider.refresh();
    })
  );

  // Автоматическое обновление при сохранении файлов промтов
  const watcher = vscode.workspace.createFileSystemWatcher('**/*.{prompt,md}');
  watcher.onDidChange(() => provider.refresh());
  watcher.onDidCreate(() => provider.refresh());
  watcher.onDidDelete(() => provider.refresh());
  context.subscriptions.push(watcher);
}

export function deactivate() {}
