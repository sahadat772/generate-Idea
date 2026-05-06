import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCcw, Home } from 'lucide-react';
import { cn } from '../lib/utils';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  theme?: 'dark' | 'light' | 'high-contrast';
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      const isDark = this.props.theme === 'dark' || !this.props.theme;
      const isHC = this.props.theme === 'high-contrast';

      return (
        <div className={cn(
          "min-h-[400px] flex flex-col items-center justify-center p-8 text-center rounded-3xl border animate-in fade-in zoom-in duration-300",
          isHC ? "bg-black border-[#0f0] font-mono text-[#0f0]" :
          isDark ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
        )}>
          <div className={cn(
            "w-16 h-16 rounded-full flex items-center justify-center mb-6",
            isHC ? "bg-[#0f0]/10" : "bg-red-500/10"
          )}>
            <AlertTriangle className={cn("w-8 h-8", isHC ? "text-[#0f0]" : "text-red-500")} />
          </div>
          
          <h2 className={cn(
            "text-2xl font-bold mb-2",
            isHC ? "text-[#0f0]" : isDark ? "text-white" : "text-slate-900"
          )}>
            Something went wrong
          </h2>
          
          <p className={cn(
            "max-w-md mb-8",
            isHC ? "text-[#0f0]/70" : "text-slate-500"
          )}>
            The application encountered an unexpected error. Don't worry, your progress might still be saved.
          </p>

          <div className={cn(
            "w-full max-w-lg p-4 rounded-xl font-mono text-xs mb-8 text-left overflow-auto max-h-40 border",
            isHC ? "bg-black text-[#0f0] border-[#0f0]/50" :
            isDark ? "bg-black/50 text-red-400 border-red-500/20" : 
            "bg-red-50 text-red-600 border-red-100"
          )}>
            {this.state.error?.message}
            {this.state.error?.stack && (
              <pre className={cn(
                "mt-2 whitespace-pre-wrap",
                isHC ? "opacity-100" : "opacity-50"
              )}>
                {this.state.error.stack.split('\n').slice(0, 3).join('\n')}
              </pre>
            )}
          </div>

          <div className="flex gap-4">
            <button
              onClick={this.handleReset}
              className={cn(
                "flex items-center gap-2 px-6 py-3 rounded-xl font-bold transition-all active:scale-95 shadow-lg",
                isHC ? "bg-[#0f0] text-black hover:bg-[#0f0]/80 shadow-[#0f0]/20" :
                "bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-500/20"
              )}
            >
              <RefreshCcw className="w-4 h-4" />
              Reload App
            </button>
            <button
              onClick={() => window.location.href = '/'}
              className={cn(
                "flex items-center gap-2 px-6 py-3 rounded-xl font-bold transition-all border shadow-sm",
                isHC ? "bg-black border-[#0f0] text-[#0f0] hover:bg-[#0f0]/10" :
                isDark ? "bg-slate-800 border-slate-700 text-white hover:bg-slate-700" : 
                "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
              )}
            >
              <Home className="w-4 h-4" />
              Go Home
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
