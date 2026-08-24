import { bus, EVENTS } from '../systems/EventBus';
import { t } from '../systems/Localization';
import { el, uiRoot } from './dom';

/** Transient notice for discoveries and achievements. */
export function showToast(key: string, params?: Record<string, string | number>): void {
  const node = el('div', { class: 'toast', text: t(key, params) });
  uiRoot().appendChild(node);
  setTimeout(() => node.remove(), 2600);
}

export function initToasts(): void {
  bus.on(EVENTS.TOAST, (payload) => {
    const p = payload as { key: string; params?: Record<string, string | number> };
    if (p?.key) showToast(p.key, p.params);
  });
  bus.on(EVENTS.ACHIEVEMENT_UNLOCKED, (id) => {
    showToast('ui.achievement_unlocked', { name: t(`achievement.${String(id).replace('ach_', '')}.title`) });
  });
  bus.on(EVENTS.CHAIN_BROKEN, () => showToast('ui.chain_broken'));
}
