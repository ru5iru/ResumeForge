import { Component, Suspense } from 'react';
import type { ReactNode } from 'react';

interface OptionalRegionState {
  readonly failed: boolean;
}

export class OptionalRegionBoundary extends Component<
  { children: ReactNode },
  OptionalRegionState
> {
  override state: OptionalRegionState = { failed: false };

  static getDerivedStateFromError(): OptionalRegionState {
    return { failed: true };
  }

  override render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * Wrapper for optional, lazily loaded status UI (update banner, offline indicator). While the chunk
 * loads, and if it cannot load (offline without a cached shell, or a stale tab after a deploy), it
 * renders nothing instead of replacing the page with the application error screen (RF-308).
 */
export function OptionalRegion({ children }: { children: ReactNode }) {
  return (
    <OptionalRegionBoundary>
      <Suspense fallback={null}>{children}</Suspense>
    </OptionalRegionBoundary>
  );
}
