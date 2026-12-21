import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Terjadi kesalahan sistem.' };
  }

  componentDidCatch(error: Error): void {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F5F0E6] p-6">
          <div className="max-w-md w-full bg-white rounded-xl border border-[#E2E5EA] p-6 text-center">
            <h2 className="text-lg font-semibold text-[#243B64]">Terjadi Gangguan Aplikasi</h2>
            <p className="text-sm text-[#5F6672] mt-2 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 px-5 py-2.5 rounded-lg bg-[#243B64] text-white text-sm font-medium hover:bg-[#1B2D4D] cursor-pointer"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
