import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  scopeLabel?: string;
  compact?: boolean;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Erro inesperado ao renderizar este bloco.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`[ErrorBoundary:${this.props.scopeLabel || 'app'}]`, error, info.componentStack);
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    if (this.props.compact) {
      return (
        <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-rose-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold">
                Falha ao exibir {this.props.scopeLabel || 'esta área'}
              </div>
              <div className="text-[11px] text-rose-700 truncate">{this.state.message}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={this.handleReset}
            className="px-2.5 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Tentar novamente
          </button>
        </div>
      );
    }

    return (
      <div className="min-h-screen w-full bg-[#09090B] text-[#F4F4F5] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-white/10 bg-[#18181B] p-6 space-y-4 shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-rose-400" />
            </div>
            <div>
              <h1 className="text-base font-semibold">
                Algo falhou em {this.props.scopeLabel || 'esta tela'}
              </h1>
              <p className="text-xs text-[#A1A1AA]">
                Seus dados salvos no servidor continuam seguros.
              </p>
            </div>
          </div>
          <div className="rounded-lg bg-black/40 border border-white/10 px-3 py-2 text-xs text-rose-300 font-mono break-words">
            {this.state.message}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={this.handleReset}
              className="flex-1 px-3 py-2 rounded-lg bg-[#F4F4F5] hover:bg-white text-[#09090B] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Tentar novamente
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-[#F4F4F5] text-xs font-medium cursor-pointer"
            >
              Recarregar
            </button>
          </div>
        </div>
      </div>
    );
  }
}
