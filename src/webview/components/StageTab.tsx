import React, { useState } from 'react';
import { vscode } from '../vscode';
import { VCSStatus } from './Dashboard';

interface StageTabProps {
  status: VCSStatus;
}

export function StageTab({ status }: StageTabProps) {
  const [commitMsg, setCommitMsg] = useState('');

  const handleStage = (path: string) => {
    vscode.postMessage({ type: 'stageFile', path });
  };

  const handleUnstage = (path: string) => {
    vscode.postMessage({ type: 'unstageFile', path });
  };

  const handleCommit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commitMsg.trim()) return;
    vscode.postMessage({ type: 'commit', message: commitMsg });
    setCommitMsg('');
  };

  const handleViewDiff = (path: string) => {
    vscode.postMessage({ type: 'viewDiff', path });
  };

  const hasChanges = status.staged.length > 0 || status.modified.length > 0 || status.untracked.length > 0;

  return (
    <div className="flex flex-col space-y-4">
      {/* Форма коммита */}
      <form onSubmit={handleCommit} className="flex flex-col space-y-2 bg-gray-900 p-2.5 rounded border border-gray-800">
        <textarea
          value={commitMsg}
          onChange={(e) => setCommitMsg(e.target.value)}
          placeholder="Что изменилось в промтах?"
          className="w-full bg-gray-950 border border-gray-700 rounded p-1.5 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 resize-none h-16"
          required
        />
        <button
          type="submit"
          disabled={status.staged.length === 0}
          className="w-full py-1.5 bg-green-700 hover:bg-green-600 disabled:bg-gray-800 disabled:text-gray-500 text-white font-bold rounded transition-colors"
        >
          Зафиксировать коммит ({status.staged.length})
        </button>
      </form>

      {/* Список изменений */}
      {!hasChanges ? (
        <div className="text-center py-8 text-gray-500">
          <p>Все промты синхронизированы.</p>
          <p className="mt-1 text-[10px]">Внесите изменения в файлы .prompt или .md</p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Staged */}
          {status.staged.length > 0 && (
            <div>
              <h4 className="text-[10px] font-bold tracking-wider text-green-400 uppercase mb-1">Подготовлено для коммита</h4>
              <div className="space-y-1">
                {status.staged.map(file => (
                  <div key={file} className="flex items-center justify-between bg-gray-900 px-2 py-1 rounded">
                    <span className="truncate text-green-100 font-mono" title={file}>{file.split('/').pop()}</span>
                    <div className="flex space-x-1">
                      <button
                        onClick={() => handleUnstage(file)}
                        className="p-1 text-red-400 hover:bg-gray-800 rounded"
                        title="Убрать"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <line x1="18" y1="6" x2="6" y2="18"/>
                          <line x1="6" y1="6" x2="18" y2="18"/>
                        </svg>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Modified */}
          {status.modified.length > 0 && (
            <div>
              <h4 className="text-[10px] font-bold tracking-wider text-blue-400 uppercase mb-1">Измененные</h4>
              <div className="space-y-1">
                {status.modified.map(file => (
                  <div key={file} className="flex items-center justify-between bg-gray-900 px-2 py-1 rounded">
                    <span className="truncate text-blue-200 font-mono" title={file}>{file.split('/').pop()}</span>
                    <div className="flex space-x-1">
                      <button
                        onClick={() => handleViewDiff(file)}
                        className="p-1 text-gray-400 hover:text-white hover:bg-gray-800 rounded"
                        title="Посмотреть изменения"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="12" cy="12" r="10"/>
                          <line x1="12" y1="8" x2="12" y2="12"/>
                          <line x1="12" y1="16" x2="12.01" y2="16"/>
                        </svg>
                      </button>
                      <button
                        onClick={() => handleStage(file)}
                        className="p-1 text-green-400 hover:bg-gray-800 rounded"
                        title="Подготовить"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <line x1="12" y1="5" x2="12" y2="19"/>
                          <line x1="5" y1="12" x2="19" y2="12"/>
                        </svg>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Untracked */}
          {status.untracked.length > 0 && (
            <div>
              <h4 className="text-[10px] font-bold tracking-wider text-gray-400 uppercase mb-1">Новые</h4>
              <div className="space-y-1">
                {status.untracked.map(file => (
                  <div key={file} className="flex items-center justify-between bg-gray-900 px-2 py-1 rounded">
                    <span className="truncate text-gray-300 font-mono" title={file}>{file.split('/').pop()}</span>
                    <button
                      onClick={() => handleStage(file)}
                      className="p-1 text-green-400 hover:bg-gray-800 rounded"
                      title="Подготовить"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="12" y1="5" x2="12" y2="19"/>
                        <line x1="5" y1="12" x2="19" y2="12"/>
                      </svg>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}