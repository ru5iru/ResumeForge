import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OptionalRegion, OptionalRegionBoundary } from './OptionalRegion';

describe('OptionalRegion', () => {
  it('renders its children when nothing has failed', () => {
    expect(
      renderToStaticMarkup(
        <OptionalRegion>
          <p>status</p>
        </OptionalRegion>,
      ),
    ).toContain('status');
  });

  it('derives a failed state from a chunk-load error, and then renders nothing', () => {
    expect(OptionalRegionBoundary.getDerivedStateFromError()).toEqual({ failed: true });
    const boundary = new OptionalRegionBoundary({ children: <p>status</p> });
    boundary.state = { failed: true };
    expect(boundary.render()).toBeNull();
    boundary.state = { failed: false };
    expect(boundary.render()).not.toBeNull();
  });
});
