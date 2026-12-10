import type { ReactNode } from 'react';
import { cn } from './cn';

export interface SplitPaneProps {
  primary: ReactNode;
  secondary: ReactNode;
  primaryLabel: string;
  secondaryLabel: string;
  className?: string;
}

export function SplitPane({
  primary,
  secondary,
  primaryLabel,
  secondaryLabel,
  className,
}: SplitPaneProps) {
  return (
    <div className={cn('grid grid-cols-1 gap-6 lg:grid-cols-2', className)}>
      <section aria-label={primaryLabel} data-slot="split-primary" className="min-w-0">
        {primary}
      </section>
      <section aria-label={secondaryLabel} data-slot="split-secondary" className="min-w-0">
        {secondary}
      </section>
    </div>
  );
}
