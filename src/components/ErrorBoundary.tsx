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
        <div className="dz-dot-grid fixed inset-0 z-50 flex items-center justify-center bg-[#140808] p-4 text-[#fdeaea]">
          <div className="w-full max-w-md border-2 border-[#e62e2e] bg-[#1b0a0a] p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center border border-[#e62e2e]/60 bg-[#e62e2e]/15 text-[#e62e2e]">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="dz-hero-shadow-sm mt-4 font-display text-2xl tracking-wider text-[#fdeaea]">
              SYSTEM INTERRUPTED
            </h2>
            <p className="mt-2 break-words font-mono text-xs text-[#fdeaea]/70">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex cursor-pointer items-center justify-center gap-2 border-2 border-[#e62e2e] bg-[#e62e2e] px-5 py-2.5 font-mono text-xs font-bold tracking-wider text-[#140808] transition hover:bg-[#fdeaea] hover:border-[#fdeaea]"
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
