import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AppUpdateBanner } from './AppUpdateBanner';

const noop = () => undefined;

describe('AppUpdateBanner (RF-205)', () => {
  it('renders nothing when there is no update or it was postponed', () => {
    for (const snapshot of [
      { status: 'none', message: null, dismissed: false },
      { status: 'available', message: null, dismissed: true },
    ] as const) {
      expect(
        renderToStaticMarkup(
          <AppUpdateBanner snapshot={snapshot} onApply={noop} onDismiss={noop} />,
        ),
      ).toBe('');
    }
  });

  it('offers Update now and Later, and states that data stays on the device', () => {
    const html = renderToStaticMarkup(
      <AppUpdateBanner
        snapshot={{ status: 'available', message: null, dismissed: false }}
        onApply={noop}
        onDismiss={noop}
      />,
    );
    expect(html).toContain('A new version of ResumeForge is ready.');
    expect(html).toContain('Update now');
    expect(html).toContain('Later');
    expect(html).toContain('stay on this device');
    expect(html).not.toContain(' disabled=""');
  });

  it('disables both actions while applying and announces a blocked reason as an alert', () => {
    const applying = renderToStaticMarkup(
      <AppUpdateBanner
        snapshot={{ status: 'applying', message: null, dismissed: false }}
        onApply={noop}
        onDismiss={noop}
      />,
    );
    expect(applying).toContain('Updating…');
    expect(applying.match(/ disabled=""/g)?.length).toBe(2);

    const blocked = renderToStaticMarkup(
      <AppUpdateBanner
        snapshot={{ status: 'available', message: 'A PDF is being generated.', dismissed: false }}
        onApply={noop}
        onDismiss={noop}
      />,
    );
    expect(blocked).toContain('role="alert"');
    expect(blocked).toContain('A PDF is being generated.');
  });
});
