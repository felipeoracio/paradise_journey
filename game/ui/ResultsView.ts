import { t } from '../systems/Localization';
import { button, el, signed } from './dom';
import type { EncounterResult } from '../encounters/EncounterEngine';

/**
 * Contextual encounter feedback — never "CORRECT!".
 * Delayed consequences are counted but not spelled out.
 */
export function buildResultsView(result: EncounterResult, onClose: () => void): HTMLElement {
  const outcomeKey =
    result.outcome === 'resisted'
      ? 'ui.result.resisted'
      : result.outcome === 'yielded'
        ? 'ui.result.yielded'
        : 'ui.result.mixed';

  const panel = el('div', { class: 'panel' }, [
    el('div', { class: 'result-title', text: t(result.titleKey) }),
    el('div', { class: 'result-sub', text: t(outcomeKey) }),
  ]);

  for (const line of result.lines) {
    const params: Record<string, string | number> = {};
    for (const [key, value] of Object.entries(line.params ?? {})) {
      params[key] = typeof value === 'string' && value.includes('.') ? t(value) : value;
    }
    const label = t(line.key, params);
    const row = el('div', { class: 'result-line' }, [el('span', { text: label })]);
    if (typeof line.delta === 'number' && line.delta !== 0) {
      row.appendChild(
        el('span', { class: `delta ${line.delta > 0 ? 'up' : 'down'}`, text: signed(line.delta) }),
      );
    }
    panel.appendChild(row);
  }

  if (result.lines.length === 0) {
    panel.appendChild(el('div', { class: 'result-line' }, [el('span', { text: t('ui.result.nothing_visible') })]));
  }

  if (result.hiddenCount > 0) {
    panel.appendChild(el('div', { class: 'result-note', text: t('ui.result.hidden_note') }));
  }

  panel.appendChild(el('div', { style: 'height:12px' }));
  panel.appendChild(button('ui.continue', onClose, { class: 'primary' }));

  return el('div', { class: 'overlay center' }, [panel]);
}
