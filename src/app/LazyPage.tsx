import { Component, Suspense } from 'react';
import type { ReactNode } from 'react';
import { Button } from '../components/ui';
import { isChunkLoadFailure } from './chunkLoadFailure';

function PageLoading() {
  return (
    <p role="status" className="mx-auto max-w-5xl p-6 text-sm text-text-secondary">
      Loading…
    </p>
  );
}

function PageLoadFailed({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <section
      role="alert"
      className="mx-auto w-full max-w-5xl rounded-md border border-danger/40 bg-surface p-6 text-text shadow-sm"
    >
      <h1 className="mt-0 mb-2 text-xl font-medium">This page could not load</h1>
      <p className="mt-0 mb-4 text-sm text-text-secondary">
        Part of the app did not download. Check your connection and try again. Your resumes are
        stored on this device and are not affected.
      </p>
      <Button variant="primary" onClick={onRetry}>
        Reload
      </Button>
    </section>
  );
}

interface BoundaryState {
  readonly failed: boolean;
  readonly error: unknown;
}

class LoadFailureBoundary extends Component<{ readonly children: ReactNode }, BoundaryState> {
  override state: BoundaryState = { failed: false, error: null };

  static getDerivedStateFromError(error: unknown): BoundaryState {
    return { failed: true, error };
  }

  override render(): ReactNode {
    if (this.state.failed) {
      // Real render errors go to the application error boundary, which hides details safely.
      if (!isChunkLoadFailure(this.state.error)) throw this.state.error;
      return <PageLoadFailed onRetry={() => window.location.reload()} />;
    }
    return this.props.children;
  }
}

/** Wraps a code-split page: loading indicator while it downloads, recoverable message if it cannot. */
export function LazyPage({ children }: { readonly children: ReactNode }) {
  return (
    <LoadFailureBoundary>
      <Suspense fallback={<PageLoading />}>{children}</Suspense>
    </LoadFailureBoundary>
  );
}

interface PanelBoundaryProps {
  readonly children: ReactNode;
  /** Names the part that failed, for example "The LaTeX editor". */
  readonly label: string;
}

class PanelLoadFailureBoundary extends Component<PanelBoundaryProps, BoundaryState> {
  override state: BoundaryState = { failed: false, error: null };

  static getDerivedStateFromError(error: unknown): BoundaryState {
    return { failed: true, error };
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    if (!isChunkLoadFailure(this.state.error)) throw this.state.error;
    return (
      <div
        role="alert"
        data-slot="panel-load-failed"
        className="flex flex-col gap-2 rounded-md border border-danger/40 bg-danger-bg p-4 text-sm text-danger"
      >
        <p className="m-0 font-medium">{this.props.label} could not load.</p>
        <p className="m-0">
          That part of the app did not download, so the rest of this page still works. Check your
          connection and try again. Your resume is stored on this device and is not affected.
        </p>
        <div>
          <Button variant="secondary" onClick={() => window.location.reload()}>
            Reload the app
          </Button>
        </div>
      </div>
    );
  }
}

/** Contains a failed code-split download to one panel instead of replacing the whole page. */
export function PanelLoadBoundary({ children, label }: PanelBoundaryProps) {
  return <PanelLoadFailureBoundary label={label}>{children}</PanelLoadFailureBoundary>;
}
