import React, { useState } from 'react';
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
                  <span className={`text-[9px] font-semibold ${
                    file.status === 'modified' ? 'text-blue-400' :
                    file.status === 'untracked' ? 'text-yellow-500' : 'text-green-400'
                  }`}>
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
}