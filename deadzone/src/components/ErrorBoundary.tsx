import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = error?.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(friendly) as { error?: string; operationType?: string; path?: string };
      if (parsed && typeof parsed.error === 'string') {
        friendly = `Cloud sync error (${parsed.operationType || 'operation'} on ${parsed.path || 'database'}): ${parsed.error}`;
      }
    } catch {
      // Not a JSON-wrapped Firestore error
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info.componentStack);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="dz-horror-corridor fixed inset-0 z-50 flex items-center justify-center bg-[#07090b] p-4 text-[#e4e1d6]">
          <div className="horror-panel w-full max-w-md border-[#9e2222]/60 p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center border border-[#9e2222]/65 bg-[#9e2222]/18 text-[#c95656]">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="dz-hero-shadow-sm mt-4 font-display text-2xl tracking-[0.1em] text-[#e4e1d6]">
              FEED INTERRUPTED
            </h2>
            <p className="mt-2 break-words font-mono text-xs text-[#e4e1d6]/70">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="horror-btn-primary mt-5 inline-flex cursor-pointer items-center justify-center gap-2 px-5 py-2.5 font-mono text-xs font-semibold tracking-[0.12em] uppercase"
            >
              <RotateCcw className="h-4 w-4" />
              <span>RELOAD DEAD ZONE 3D</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
