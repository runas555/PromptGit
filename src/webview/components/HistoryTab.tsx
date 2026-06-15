import React, { useState } from 'react';
import { vscode } from '../vscode';
import { VCSCommit } from './Dashboard';

interface HistoryTabProps {
  history: VCSCommit[];
}

export function HistoryTab({ history }: HistoryTabProps) {
  const [selectedCommitId, setSelectedCommitId] = useState<string | null>(null);

  const handleCheckout = (commitId: string, path: string) => {
    vscode.postMessage({ type: 'checkoutFile', commitId, path });
  };

  const handleViewDiff = (path: string, commitId: string) => {
    vscode.postMessage({ type: 'viewDiff', path, commitId });
  };

  const formatDate = (ts: number) => {
    const d = new Date(ts);
    return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  if (history.length === 0) {
    return (
      <div className="text-center py-8 text-gray-500">
        История пуста. Сделайте первый коммит в изменениях.
      </div>
    );
  }

  // Сортируем историю от новых к старым
  const sortedHistory = [...history].reverse();

  return (
    <div className="flex flex-col space-y-3">
      {sortedHistory.map(commit => {
        const isSelected = selectedCommitId === commit.id;
        return (
          <div key={commit.id} className="bg-gray-900 border border-gray-800 rounded overflow-hidden">
            {/* Заголовок коммита */}
            <div
              onClick={() => setSelectedCommitId(isSelected ? null : commit.id)}
              className="p-2 cursor-pointer hover:bg-gray-800 flex flex-col space-y-1 transition-colors"
            >
              <div className="flex justify-between items-center">
                <span className="font-bold text-gray-200">{commit.message}</span>
                <span className="font-mono text-[9px] text-gray-400 bg-gray-850 px-1 rounded">
                  {commit.id.substring(7, 13)}
                </span>
              </div>
              <span className="text-[10px] text-gray-500">{formatDate(commit.timestamp)}</span>
            </div>

            {/* Детализированный список файлов при разворачивании */}
            {isSelected && (
              <div className="bg-gray-950 border-t border-gray-800 p-2 space-y-1">
                <div className="text-[10px] text-gray-500 mb-1 font-bold">Измененные файлы:</div>
                {Object.keys(commit.files).map(filePath => (
                  <div key={filePath} className="flex items-center justify-between py-1 px-1.5 hover:bg-gray-900 rounded">
                    <span className="font-mono text-gray-300 truncate" title={filePath}>{filePath.split('/').pop()}</span>
                    <div className="flex space-x-2">
                      <button
                        onClick={() => handleViewDiff(filePath, commit.id)}
                        className="text-blue-400 hover:underline"
                      >
                        Сравнить
                      </button>
                      <button
                        onClick={() => handleCheckout(commit.id, filePath)}
                        className="text-green-400 hover:underline"
                      >
                        Откатить
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}