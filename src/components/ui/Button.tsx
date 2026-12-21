import type { ButtonHTMLAttributes, MouseEvent, Ref } from 'react';
import { cn } from './cn';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-accent-fg border-transparent shadow-sm hover:bg-accent-hover hover:shadow-md active:bg-accent-active active:shadow-none active:scale-[0.98]',
  secondary:
    'bg-surface text-text border-border-strong shadow-sm hover:bg-hover-surface hover:border-accent hover:text-accent active:bg-accent-subtle-strong active:shadow-none active:scale-[0.98]',
  ghost:
    'bg-transparent text-text-secondary border-transparent hover:bg-hover-surface hover:text-accent active:bg-accent-subtle-strong',
  danger:
    'bg-danger text-accent-fg border-transparent shadow-sm hover:bg-danger-hover hover:shadow-md active:bg-danger-active active:shadow-none active:scale-[0.98]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-11 px-3 text-xs sm:min-h-0 sm:h-8',
  md: 'min-h-11 px-4 text-sm sm:min-h-0 sm:h-9',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  type = 'button',
  disabled,
  className,
  children,
  ref,
  onMouseDown,
  ...rest
}: ButtonProps) {
  const isDisabled = Boolean(disabled || loading);

  // RF-262: pressing a submit button normally blurs the focused field first. A blur error that
  // appears at that moment pushes the button down before the mouse is released, and the browser
  // then drops the click. Keeping focus in the field until the click completes avoids the layout
  // shift; submitting still validates the whole form and focuses the first invalid field.
  const handleMouseDown = (event: MouseEvent<HTMLButtonElement>) => {
    onMouseDown?.(event);
    if (type === 'submit' && !event.defaultPrevented) {
      event.preventDefault();
    }
  };

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      onMouseDown={handleMouseDown}
      className={cn(
        'rf-interactive inline-flex cursor-pointer items-center justify-center gap-2 rounded-sm border font-medium whitespace-nowrap',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
        'disabled:cursor-not-allowed disabled:opacity-55 disabled:shadow-none disabled:active:scale-100',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
