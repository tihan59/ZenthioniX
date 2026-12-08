import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#f8fafc] p-6 text-slate-900 dark:bg-[#070913] dark:text-slate-100">
          <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xl dark:border-slate-400/20 dark:bg-[#0d1225] dark:shadow-none">
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-50">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              ZenthioniX encountered an unexpected problem while rendering this view.
            </p>
            <p className="mt-3 break-words rounded-lg border border-orange-200 bg-orange-50 p-3 font-mono text-xs text-orange-800 dark:border-transparent dark:bg-[#131932] dark:text-orange-300">
              {this.state.message.slice(0, 260)}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex min-h-[42px] items-center rounded-lg bg-cyan-600 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-700 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
            >
              Reload application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
