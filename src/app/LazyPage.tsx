import { Component, Suspense } from 'react';
import type { ReactNode } from 'react';
import { Button } from '../components/ui';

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
}

class LoadFailureBoundary extends Component<{ readonly children: ReactNode }, BoundaryState> {
  override state: BoundaryState = { failed: false };

  static getDerivedStateFromError(): BoundaryState {
    return { failed: true };
  }

  override render(): ReactNode {
    if (this.state.failed) {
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
