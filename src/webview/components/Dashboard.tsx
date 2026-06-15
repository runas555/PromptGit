import React, { useState, useEffect } from 'react';
import { vscode } from '../vscode';
import { StageTab } from './StageTab';
import { HistoryTab } from './HistoryTab';

export interface VCSStatus {
  staged: string[];
  modified: string[];
  untracked: string[];
}

export interface VCSCommit {
  id: string;
  timestamp: number;
  message: string;
  files: { [key: string]: string };
}

export function Dashboard() {
  const [activeTab, setActiveTab] = useState<'stage' | 'history'>('stage');
  const [status, setStatus] = useState<VCSStatus>({ staged: [], modified: [], untracked: [] });
  const [history, setHistory] = useState<VCSCommit[]>([]);

  useEffect(() => {
    // Первичный запрос данных
    vscode.postMessage({ type: 'getStatus' });
    vscode.postMessage({ type: 'getHistory' });

    // Слушаем обновления от Extension Host
    const handler = (event: MessageEvent) => {
      const message = event.data;
      switch (message.type) {
        case 'statusUpdate':
          setStatus(message.data);
          break;
        case 'historyUpdate':
          setHistory(message.data);
          break;
      }
    };

    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, []);

  const refreshAll = () => {
    vscode.postMessage({ type: 'getStatus' });
    vscode.postMessage({ type: 'getHistory' });
  };

  return (
    <div className="flex flex-col h-screen overflow-hidden text-xs">
      {/* Навигация / Вкладки */}
      <div className="flex justify-between items-center border-b border-gray-700 bg-gray-900 px-2 py-1">
        <div className="flex space-x-2">
          <button
            onClick={() => setActiveTab('stage')}
            className={`px-3 py-1 font-semibold rounded-t transition-colors ${
              activeTab === 'stage'
                ? 'bg-blue-600 text-white border-b-2 border-blue-400'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            Изменения
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`px-3 py-1 font-semibold rounded-t transition-colors  shadow-md ${
              activeTab === 'history'
                ? 'bg-blue-600 text-white border-b-2 border-blue-400'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            История
          </button>
        </div>
        <button
          onClick={refreshAll}
          className="p-1 text-gray-400 hover:text-white hover:bg-gray-800 rounded"
          title="Обновить"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/>
          </svg>
        </button>
      </div>

      {/* Контент активной вкладки */}
      <div className="flex-1 overflow-y-auto p-3 bg-gray-950">
        {activeTab === 'stage' ? (
          <StageTab status={status} />
        ) : (
          <HistoryTab history={history} />
        )}
      </div>
    </div>
  );
}