import { t } from '../systems/Localization';

export type Attrs = Record<string, string | number | boolean | undefined>;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  children: (Node | string)[] = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === false) continue;
    if (key === 'class') node.className = String(value);
    else if (key === 'text') node.textContent = String(value);
    else if (key === 'html') node.innerHTML = String(value);
    else node.setAttribute(key, String(value));
  }
  for (const child of children) {
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

/** Button with a translated label and a minimum touch target (see styles.css). */
export function button(labelKey: string, onClick: () => void, opts: { class?: string; disabled?: boolean; raw?: boolean } = {}): HTMLButtonElement {
  const b = el('button', {
    class: `btn ${opts.class ?? ''}`.trim(),
    type: 'button',
    disabled: opts.disabled,
  }, [opts.raw ? labelKey : t(labelKey)]);
  b.addEventListener('click', (e) => {
    e.preventDefault();
    if (!opts.disabled) onClick();
  });
  return b;
}

export function clear(node: HTMLElement): void {
  while (node.firstChild) node.removeChild(node.firstChild);
}

export function uiRoot(): HTMLElement {
  const root = document.getElementById('ui-root');
  if (!root) throw new Error('#ui-root missing');
  return root;
}

/** Progress bar used for spiritual strength, qualities and vulnerabilities. */
export function meter(value: number, max = 100, variant = ''): HTMLElement {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return el('div', { class: `meter ${variant}`.trim() }, [
    el('div', { class: 'meter-fill', style: `width:${pct}%` }),
  ]);
}

export function signed(n: number): string {
  return n > 0 ? `+${n}` : String(n);
}
