import React from 'react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#08080c] text-white p-6">
          <div className="max-w-lg w-full rounded-2xl border border-white/10 bg-[#111118] p-6">
            <h2 className="font-display text-xl font-bold text-rose-400">VEXORA Recovery Guard</h2>
            <p className="mt-2 text-sm text-slate-300 leading-relaxed">
              VEXORA caught an unexpected error to prevent data loss: {this.state.errorMessage}
            </p>
            <div className="mt-5 flex gap-3">
              <button
                onClick={() => this.setState({ hasError: false, errorMessage: '' })}
                className="px-4 py-2 rounded-lg bg-violet-600 text-white text-sm font-semibold hover:bg-violet-500"
              >
                Recover Workspace
              </button>
              <button
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-lg border border-white/15 bg-white/5 text-sm font-medium"
              >
                Reload App
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
