declare function acquireVsCodeApi(): any;

let vscodeInstance: any = null;
if (typeof window !== 'undefined') {
  if ((window as any).vsCodeApi) {
    vscodeInstance = (window as any).vsCodeApi;
  } else {
    try {
      vscodeInstance = acquireVsCodeApi();
      (window as any).vsCodeApi = vscodeInstance;
    } catch {
      // Фолбек для локального тестирования в браузере вне VS Code
      vscodeInstance = {
        postMessage: (msg: any) => console.log('Mock PostMessage:', msg),
        getState: () => ({}),
        setState: (state: any) => console.log('Mock SetState:', state)
      };
    }
  }
}

export const vscode = vscodeInstance;
