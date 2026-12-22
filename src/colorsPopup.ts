import type { PluginApi } from '@arkadia/plugin-types';
import type { CharacterState } from './state.ts';

export interface ColorsPopupDeps {
  api: Pick<PluginApi, 'ui'>;
  state: Pick<CharacterState, 'colors' | 'setColor' | 'resetColors'>;
  doc?: Document;
  colorsChanged?: () => void;
}

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const ERROR_TEXT = 'Nieprawidłowy kolor. Wpisz kod w formacie #rrggbb (np. #35c4ff).';

interface DomRefs {
  openPicker: HTMLInputElement;
  openHex: HTMLInputElement;
  keyedPicker: HTMLInputElement;
  keyedHex: HTMLInputElement;
  openSpan: HTMLSpanElement;
  keyedSpan: HTMLSpanElement;
  errorBox: HTMLDivElement;
}

export function createColorsPopup(deps: ColorsPopupDeps) {
  let refs: DomRefs | null = null;
  let popupHandle: import('@arkadia/plugin-types').PersistentPopupHandle | null = null;
  let destroyed = false;

  const clearError = (): void => {
    if (!refs) return;
    refs.errorBox.textContent = '';
    refs.errorBox.style.display = 'none';
  };

  const showError = (): void => {
    if (!refs) return;
    refs.errorBox.textContent = ERROR_TEXT;
    refs.errorBox.style.display = 'block';
  };

  const updatePreviews = (): void => {
    if (!refs) return;
    refs.openSpan.style.color = deps.state.colors.open;
    refs.keyedSpan.style.color = deps.state.colors.keyed;
  };

  const syncScope = (scope: 'open' | 'keyed'): void => {
    if (!refs) return;
    const color = deps.state.colors[scope];
    if (scope === 'open') {
      refs.openPicker.value = color;
      refs.openHex.value = color;
    } else {
      refs.keyedPicker.value = color;
      refs.keyedHex.value = color;
    }
    updatePreviews();
  };

  const syncAll = (): void => {
    if (!refs) return;
    syncScope('open');
    syncScope('keyed');
  };

  const buildDom = (): HTMLDivElement => {
    const doc = deps.doc ?? document;
    const root = doc.createElement('div');
    root.className = 'popup-stack';
    root.style.padding = '10px 12px';
    root.style.boxSizing = 'border-box';

    const makeSection = (scope: 'open' | 'keyed', labelText: string, marker: string, sample: string, inputId: string) => {
      const section = doc.createElement('div');
      section.className = 'popup-section';
      section.style.padding = '8px';

      const field = doc.createElement('div');
      field.className = 'popup-field';

      const label = doc.createElement('label');
      label.className = 'popup-field__label';
      label.setAttribute('for', inputId);
      label.textContent = labelText;

      const row = doc.createElement('div');
      row.className = 'popup-inline';

      const picker = doc.createElement('input');
      picker.type = 'color';
      picker.value = deps.state.colors[scope];
      picker.style.font = 'inherit';
      picker.setAttribute('aria-label', labelText);

      const hexInput = doc.createElement('input');
      hexInput.type = 'text';
      hexInput.className = 'popup-input popup-input--control';
      hexInput.value = deps.state.colors[scope];
      hexInput.maxLength = 7;
      hexInput.setAttribute('id', inputId);
      hexInput.setAttribute('spellcheck', 'false');
      hexInput.setAttribute('placeholder', '#rrggbb');

      row.append(picker, hexInput);

      const previewWrap = doc.createElement('div');
      previewWrap.style.marginTop = '6px';
      const prefixSpan = doc.createElement('span');
      prefixSpan.textContent = 'Alabaster mowi: ';
      const coloredSpan = doc.createElement('span');
      coloredSpan.style.fontFamily = 'var(--output-font-family, monospace)';
      coloredSpan.style.fontSize = 'var(--output-font-size, 0.875rem)';
      coloredSpan.textContent = `${marker} ${sample}`;
      coloredSpan.style.color = deps.state.colors[scope];
      previewWrap.append(prefixSpan, coloredSpan);

      field.append(label, row);
      section.append(field, previewWrap);
      return { section, picker, hexInput, coloredSpan };
    };

    const openPart = makeSection('open', 'Kolor wiadomości jawnych (as)', 'w ArkSylab:', 'przykładowa wypowiedź otwarta', 'arksylab-color-open');
    const keyedPart = makeSection('keyed', 'Kolor wiadomości hasłowych (ash)', 'w ArkSylab (haslo):', 'przykładowa wypowiedź hasłowa', 'arksylab-color-keyed');

    const errorBox = doc.createElement('div');
    errorBox.className = 'popup-notice popup-notice--danger';
    errorBox.textContent = '';
    errorBox.style.display = 'none';

    openPart.picker.addEventListener('input', () => {
      const hex = String(openPart.picker.value || '');
      if (!HEX_RE.test(hex)) { showError(); return; }
      if (deps.state.setColor('open', hex.toLowerCase())) {
        deps.colorsChanged?.();
        syncScope('open');
        clearError();
      }
    });
    keyedPart.picker.addEventListener('input', () => {
      const hex = String(keyedPart.picker.value || '');
      if (!HEX_RE.test(hex)) { showError(); return; }
      if (deps.state.setColor('keyed', hex.toLowerCase())) {
        deps.colorsChanged?.();
        syncScope('keyed');
        clearError();
      }
    });

    openPart.hexInput.addEventListener('input', () => {
      const val = String(openPart.hexInput.value || '').trim();
      if (HEX_RE.test(val) && deps.state.setColor('open', val.toLowerCase())) {
        deps.colorsChanged?.();
        syncScope('open');
        clearError();
      } else {
        showError();
      }
    });
    keyedPart.hexInput.addEventListener('input', () => {
      const val = String(keyedPart.hexInput.value || '').trim();
      if (HEX_RE.test(val) && deps.state.setColor('keyed', val.toLowerCase())) {
        deps.colorsChanged?.();
        syncScope('keyed');
        clearError();
      } else {
        showError();
      }
    });

    refs = {
      openPicker: openPart.picker,
      openHex: openPart.hexInput,
      keyedPicker: keyedPart.picker,
      keyedHex: keyedPart.hexInput,
      openSpan: openPart.coloredSpan,
      keyedSpan: keyedPart.coloredSpan,
      errorBox,
    };

    const buttons = doc.createElement('div');
    buttons.className = 'popup-inline';

    const resetBtn = doc.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'popup-btn popup-btn--control popup-btn--ghost';
    resetBtn.textContent = 'Przywróć domyślne';
    resetBtn.addEventListener('click', () => {
      deps.state.resetColors();
      deps.colorsChanged?.();
      syncAll();
      clearError();
    });

    const closeBtn = doc.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'popup-btn popup-btn--control popup-btn--solid';
    closeBtn.textContent = 'Zamknij';
    closeBtn.addEventListener('click', () => {
      void closePopup();
    });

    buttons.append(resetBtn, closeBtn);
    root.append(openPart.section, keyedPart.section, errorBox, buttons);
    return root;
  };

  const handlePromise: Promise<import('@arkadia/plugin-types').PersistentPopupHandle | null> =
    Promise.resolve(deps.api.ui.registerPersistentPopup({
      id: 'kolory',
      title: 'ArkSylab — kolory',
      createContent: () => buildDom(),
      pinned: false,
      initialWidth: 460,
      initialHeight: 'content',
    })).then((h) => {
      popupHandle = h;
      return h;
    }).catch(() => null);

  const closePopup = async (): Promise<void> => {
    const h = await handlePromise;
    if (h) await h.close();
  };

  const menuEntry = deps.api.ui.addPopupMenuEntry('Kolory mowy', () => {
    void handlePromise.then((h) => {
      if (!h || destroyed) return;
      return h.isOpen ? h.close() : h.open();
    }).catch(() => {});
  });

  return {
    createContent: buildDom,
    async open(scope?: 'open' | 'keyed'): Promise<void> {
      if (destroyed) return;
      const h = await handlePromise;
      if (!h || destroyed) return;
      if (!h.isOpen) await h.open();
      if (scope === 'open' && refs) refs.openHex.focus();
      if (scope === 'keyed' && refs) refs.keyedHex.focus();
    },
    async close(): Promise<void> {
      await closePopup();
    },
    refresh(): void {
      syncAll();
    },
    isOpen(): boolean {
      return popupHandle ? popupHandle.isOpen : false;
    },
    async destroy(): Promise<void> {
      if (destroyed) return;
      destroyed = true;
      try { menuEntry.remove(); } catch { /* ignore */ }
      try {
        const h = await handlePromise;
        if (h && h.isOpen) await h.close();
      } catch { /* ignore */ }
    },
  };
}

export type ColorsPopup = ReturnType<typeof createColorsPopup>;
