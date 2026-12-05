import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Button, cn, Dialog, Field, Input, Textarea } from './index';

describe('accessible UI primitives', () => {
  it('cn joins truthy class names and omits falsy entries', () => {
    expect(cn('a', false, null, undefined, 'b')).toBe('a b');
  });

  it('Button defaults to type="button" and sets aria-busy + disabled when loading', () => {
    const defaultHtml = renderToStaticMarkup(<Button>Save</Button>);
    expect(defaultHtml).toContain('type="button"');
    expect(defaultHtml).not.toContain('disabled=""');
    expect(defaultHtml).not.toContain('aria-busy');

    const loadingHtml = renderToStaticMarkup(
      <Button type="submit" variant="danger" loading>
        Deleting
      </Button>,
    );
    expect(loadingHtml).toContain('type="submit"');
    expect(loadingHtml).toContain('disabled=""');
    expect(loadingHtml).toContain('aria-busy="true"');
  });

  it('Field connects label, hint, and error alert with aria-describedby and aria-invalid', () => {
    const errorHtml = renderToStaticMarkup(
      <Field
        id="email-field"
        label="Email address"
        hint="Never sent to any server."
        error="Enter a valid email."
        required
      >
        {(controlProps) => <Input type="email" {...controlProps} />}
      </Field>,
    );

    expect(errorHtml).toContain('for="email-field"');
    expect(errorHtml).toContain('id="email-field"');
    expect(errorHtml).toContain('aria-describedby="email-field-hint email-field-error"');
    expect(errorHtml).toContain('aria-invalid="true"');
    expect(errorHtml).toContain('required=""');
    expect(errorHtml).toContain('id="email-field-hint"');
    expect(errorHtml).toContain('id="email-field-error" role="alert"');
    expect(errorHtml).toContain('border-danger');

    const validHtml = renderToStaticMarkup(
      <Field id="summary-field" label="Summary">
        {(controlProps) => <Textarea {...controlProps} />}
      </Field>,
    );
    expect(validHtml).toContain('for="summary-field"');
    expect(validHtml).toContain('<textarea');
    expect(validHtml).not.toContain('aria-invalid');
    expect(validHtml).not.toContain('role="alert"');
  });

  it('Dialog wires aria-labelledby, aria-describedby, and accessible close control', () => {
    const html = renderToStaticMarkup(
      <Dialog
        open={false}
        onClose={() => undefined}
        title="Export PDF"
        description="Exports the compiled PDF locally."
      >
        <p>Body</p>
      </Dialog>,
    );

    const titleIdMatch = /aria-labelledby="([^"]+)"/.exec(html);
    const descIdMatch = /aria-describedby="([^"]+)"/.exec(html);
    expect(titleIdMatch?.[1]).toBeTruthy();
    expect(descIdMatch?.[1]).toBeTruthy();
    expect(html).toContain(`id="${titleIdMatch?.[1]}"`);
    expect(html).toContain(`id="${descIdMatch?.[1]}"`);
    expect(html).toContain('aria-label="Close dialog"');
  });
});
