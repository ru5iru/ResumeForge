import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { Button } from '../components/ui';

export interface ErrorFallbackProps {
  onReload: () => void;
  onReturnHome: () => void;
}

export function ErrorFallback({ onReload, onReturnHome }: ErrorFallbackProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4 py-10 text-text">
      <main
        role="alert"
        aria-labelledby="error-boundary-heading"
        className="w-full max-w-lg rounded-lg border border-danger bg-surface p-6"
      >
        <p className="mt-0 mb-2 text-xs font-semibold tracking-[0.12em] text-danger">
          APPLICATION RECOVERY
        </p>
        <h1 id="error-boundary-heading" className="mt-0 mb-3 text-2xl font-bold text-text">
          Something went wrong
        </h1>
        <p className="mt-0 mb-3 text-sm text-text">
          ResumeForge encountered an unexpected display error. Your data remains local in this
          browser and was not transmitted anywhere.
        </p>
        <p className="mt-0 mb-5 text-xs text-text-muted">
          Technical error details are intentionally omitted so personal resume content is never
          exposed on screen or in error output.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button variant="primary" onClick={onReload}>
            Reload application
          </Button>
          <Button variant="secondary" onClick={onReturnHome}>
            Return to Dashboard
          </Button>
        </div>
      </main>
    </div>
  );
}

export interface ErrorBoundaryProps {
  children: ReactNode;
  onError?: (sanitizedErrorName: string) => void;
  onReload?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(error: Error, _info: ErrorInfo): void {
    const sanitizedName =
      typeof error?.name === 'string' && /^[A-Za-z0-9_]+$/.test(error.name) ? error.name : 'Error';

    if (this.props.onError) {
      this.props.onError(sanitizedName);
      return;
    }

    console.error('[ResumeForge] Unhandled render error:', sanitizedName);
  }

  private handleReload = (): void => {
    if (this.props.onReload) {
      this.props.onReload();
      return;
    }
    window.location.reload();
  };

  private handleReturnHome = (): void => {
    window.location.hash = '#/';
    this.setState({ hasError: false });
  };

  override render(): ReactNode {
    if (this.state.hasError) {
      return <ErrorFallback onReload={this.handleReload} onReturnHome={this.handleReturnHome} />;
    }
    return this.props.children;
  }
}
