import { useEffect, useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import { cn } from './cn';
import { Textarea, type TextareaProps } from './Field';

function fitToContent(node: HTMLTextAreaElement) {
  node.style.height = 'auto';
  node.style.height = `${node.scrollHeight + node.offsetHeight - node.clientHeight}px`;
}

/**
 * A one-paragraph field that grows with its text, so long bullets are fully visible on
 * narrow screens (RF-255). The value stays a single line: pasted line breaks become
 * spaces, and Enter submits the surrounding form as it did with a text input.
 */
export function AutoGrowTextarea({ className, ref, onChange, onKeyDown, ...rest }: TextareaProps) {
  const node = useRef<HTMLTextAreaElement | null>(null);

  useLayoutEffect(() => {
    if (node.current) fitToContent(node.current);
  });

  // Rewrap when the width changes, including when a hidden panel is shown.
  useEffect(() => {
    const element = node.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    let width = element.clientWidth;
    const observer = new ResizeObserver(() => {
      if (element.clientWidth === width) return;
      width = element.clientWidth;
      fitToContent(element);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    onKeyDown?.(event);
    if (event.defaultPrevented || event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }

  return (
    <Textarea
      {...rest}
      ref={(element) => {
        node.current = element;
        if (typeof ref === 'function') ref(element);
        else if (ref) ref.current = element;
      }}
      rows={1}
      className={cn('min-h-11! resize-none! overflow-hidden sm:min-h-9!', className)}
      onKeyDown={handleKeyDown}
      onChange={(event) => {
        const field = event.target;
        if (/[\r\n]/.test(field.value)) {
          field.value = field.value.replace(/[ \t]*[\r\n]+[ \t]*/g, ' ');
        }
        onChange?.(event);
      }}
    />
  );
}
