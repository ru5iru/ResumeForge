/**
 * After the control someone was using disappears, the browser drops focus on the page
 * body. Moves it somewhere useful, without ever taking it from another control (RF-254).
 */
export function focusIfLost(find: () => HTMLElement | null | undefined): () => void {
  const timer = setTimeout(() => {
    const active = document.activeElement;
    if (active && active !== document.body) return;
    find()?.focus();
  }, 0);
  return () => clearTimeout(timer);
}

export function focusPageHeading(): void {
  focusIfLost(() => {
    const heading = document.querySelector<HTMLElement>('#main-content h1');
    heading?.setAttribute('tabindex', '-1');
    return heading ?? document.getElementById('main-content');
  });
}
