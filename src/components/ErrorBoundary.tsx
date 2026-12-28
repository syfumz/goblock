import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let message = error.message || 'Terjadi kesalahan tidak terduga.';
    try {
      const parsed = JSON.parse(message) as { error?: string; path?: string };
      if (parsed && typeof parsed.error === 'string') {
        message = parsed.path
          ? `Kesalahan Firestore (${parsed.path}): ${parsed.error}`
          : parsed.error;
      }
    } catch {
      // Not a JSON-wrapped Firestore error
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('GOBLOCK ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-slate-950 text-slate-100">
          <div className="voxel-panel max-w-md w-full p-6 text-center flex flex-col gap-3">
            <h1 className="font-display font-bold text-xl text-red-400">Terjadi Gangguan</h1>
            <p className="text-xs text-slate-300 break-words font-mono">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="voxel-btn mt-2 px-4 py-2.5 bg-emerald-600 text-white font-semibold text-sm cursor-pointer"
            >
              Muat Ulang Game
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
