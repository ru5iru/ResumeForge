import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ErrorBoundary, ErrorFallback } from './ErrorBoundary';

describe('ErrorBoundary and recovery screen', () => {
  it('derives error state without retaining raw error messages or PII', () => {
    const nextState = ErrorBoundary.getDerivedStateFromError();
    expect(nextState).toEqual({ hasError: true });
    expect(Object.keys(nextState)).toEqual(['hasError']);
  });

  it('sanitizes componentDidCatch callback to error name only (never raw message)', () => {
    const onError = vi.fn();
    const boundary = new ErrorBoundary({ children: null, onError });
    const sensitiveError = new TypeError(
      'Parse failed for alex.private@example.invalid phone 555-0199',
    );

    boundary.componentDidCatch(sensitiveError, { componentStack: 'in ResumeEditor' });

    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith('TypeError');

    const malformedNameError = new Error('Sensitive message');
    malformedNameError.name = 'Leak alex.private@example.invalid';
    boundary.componentDidCatch(malformedNameError, { componentStack: '' });
    expect(onError).toHaveBeenLastCalledWith('Error');
  });

  it('renders accessible recovery screen with reload and dashboard actions without PII', () => {
    const html = renderToStaticMarkup(
      <ErrorFallback onReload={() => undefined} onReturnHome={() => undefined} />,
    );

    expect(html).toContain('role="alert"');
    expect(html).toContain('Something went wrong');
    expect(html).toContain('Reload application');
    expect(html).toContain('Return to Dashboard');
    expect(html).not.toContain('example.invalid');
    expect(html).not.toContain('555-0199');
  });
});
