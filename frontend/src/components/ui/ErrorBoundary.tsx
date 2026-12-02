import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Something went wrong' };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('SkillSwap ErrorBoundary caught:', error, info);
  }

  private handleReset = async () => {
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch {
      // Ignore cleanup errors
    }
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#FFFDF9] px-4 text-center text-[#1E1B18]">
          <div className="max-w-sm space-y-4 rounded-3xl border border-[#FFE4E9] bg-white p-6 shadow-md">
            <div className="text-3xl">🍉</div>
            <h1 className="text-base font-extrabold">Oops, something blinked!</h1>
            <p className="text-xs text-[#57534E]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => void this.handleReset()}
              className="w-full rounded-full bg-[#FF4D6D] py-3 text-xs font-extrabold text-white shadow-sm cursor-pointer"
            >
              Clear Cache &amp; Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
