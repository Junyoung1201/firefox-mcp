/**
 * DOM interactions: evaluate, element lookup, input actions
 */

import { Key } from 'selenium-webdriver';
import type { BrowsingContext, Input, Script } from 'webdriver-bidi-protocol';
import type { BiDiFacade } from './bidi';
import { nativeToLocalValue } from '../utils/local-value.js';

export type MouseButton = 'left' | 'middle' | 'right';

const MOUSE_BUTTON_MAP: Record<MouseButton, number> = {
  left: 0,
  middle: 1,
  right: 2,
};

export interface ScreenshotOptions {
  format?: 'png' | 'jpeg';
  quality?: number;
}

export interface ScrollOptions {
  deltaX?: number;
  deltaY?: number;
  uid?: string;
  x?: number;
  y?: number;
}

export interface SelectOptionParams {
  value?: string;
  label?: string;
  index?: number;
}

export interface SelectOptionResult {
  value: string;
  label: string;
  index: number;
}

export interface WaitForOptions {
  selector?: string;
  text?: string;
  url?: string;
  state?: 'attached' | 'visible' | 'hidden';
  timeout?: number;
}

function buildScreenshotFormat(options?: ScreenshotOptions): BrowsingContext.ImageFormat {
  if (options?.format === 'jpeg') {
    const format: BrowsingContext.ImageFormat = { type: 'image/jpeg' };
    if (options.quality !== undefined) {
      const clamped = Math.min(100, Math.max(1, options.quality));
      format.quality = clamped / 100;
    }
    return format;
  }
  return { type: 'png' };
}

/**
 * Key names accepted by press_key. Names are matched case-insensitively.
 */
const KEY_MAP: Record<string, string> = {
  cancel: Key.CANCEL,
  help: Key.HELP,
  backspace: Key.BACK_SPACE,
  tab: Key.TAB,
  clear: Key.CLEAR,
  return: Key.RETURN,
  enter: Key.RETURN,
  numpadenter: Key.ENTER,
  pause: Key.PAUSE,
  escape: Key.ESCAPE,
  esc: Key.ESCAPE,
  space: Key.SPACE,
  pageup: Key.PAGE_UP,
  pagedown: Key.PAGE_DOWN,
  end: Key.END,
  home: Key.HOME,
  arrowleft: Key.ARROW_LEFT,
  left: Key.ARROW_LEFT,
  arrowup: Key.ARROW_UP,
  up: Key.ARROW_UP,
  arrowright: Key.ARROW_RIGHT,
  right: Key.ARROW_RIGHT,
  arrowdown: Key.ARROW_DOWN,
  down: Key.ARROW_DOWN,
  insert: Key.INSERT,
  delete: Key.DELETE,
  semicolon: Key.SEMICOLON,
  equals: Key.EQUALS,
  numpad0: Key.NUMPAD0,
  numpad1: Key.NUMPAD1,
  numpad2: Key.NUMPAD2,
  numpad3: Key.NUMPAD3,
  numpad4: Key.NUMPAD4,
  numpad5: Key.NUMPAD5,
  numpad6: Key.NUMPAD6,
  numpad7: Key.NUMPAD7,
  numpad8: Key.NUMPAD8,
  numpad9: Key.NUMPAD9,
  multiply: Key.MULTIPLY,
  add: Key.ADD,
  separator: Key.SEPARATOR,
  subtract: Key.SUBTRACT,
  decimal: Key.DECIMAL,
  divide: Key.DIVIDE,
  f1: Key.F1,
  f2: Key.F2,
  f3: Key.F3,
  f4: Key.F4,
  f5: Key.F5,
  f6: Key.F6,
  f7: Key.F7,
  f8: Key.F8,
  f9: Key.F9,
  f10: Key.F10,
  f11: Key.F11,
  f12: Key.F12,
};

const MODIFIER_MAP: Record<string, string> = {
  ctrl: Key.CONTROL,
  control: Key.CONTROL,
  alt: Key.ALT,
  shift: Key.SHIFT,
  meta: Key.META,
  cmd: Key.META,
  command: Key.META,
  win: Key.META,
  super: Key.META,
};

export interface KeyCombo {
  modifiers: string[];
  key: string;
}

/**
 * Parse a combination such as "ctrl+shift+t" into its modifiers and its single
 * non-modifier key. Any number of modifiers is allowed, but exactly one key is:
 * "ctrl+k+l" is rejected rather than silently dropping one of the two.
 * Unrecognised names are rejected too, so that a mistyped key name does not turn
 * into typed text.
 * @param combo Key name, single character, or "+"-separated combination
 */
export function parseKeyCombo(combo: string): KeyCombo {
  const trimmed = combo.trim();
  // A lone character is taken literally so that "+" itself can be pressed.
  const parts = [...trimmed].length === 1 ? [trimmed] : trimmed.split('+');

  const modifiers: string[] = [];
  let key: string | undefined;

  for (const part of parts) {
    const name = part.trim();
    if (name === '') {
      continue;
    }

    const lowerName = name.toLowerCase();
    const modifier = Object.hasOwn(MODIFIER_MAP, lowerName) ? MODIFIER_MAP[lowerName] : undefined;
    if (modifier) {
      modifiers.push(modifier);
      continue;
    }

    const mapped = Object.hasOwn(KEY_MAP, lowerName) ? KEY_MAP[lowerName] : undefined;
    if (mapped === undefined && [...name].length > 1) {
      throw new Error(`press_key: unknown key "${name}" in "${combo}"`);
    }
    if (key !== undefined) {
      throw new Error(
        `press_key: "${combo}" has more than one non-modifier key. Use any number of modifiers but a single key, for example "ctrl+shift+t".`
      );
    }
    key = mapped ?? name;
  }

  if (key === undefined) {
    throw new Error(`press_key: no key specified in "${combo}"`);
  }

  return { modifiers, key };
}

export function textKeyActions(text: string): Input.KeySourceAction[] {
  return [...text].flatMap((ch) => [
    { type: 'keyDown', value: ch },
    { type: 'keyUp', value: ch },
  ]);
}

function comboKeyActions({ modifiers, key }: KeyCombo): Input.KeySourceAction[] {
  const actions: Input.KeySourceAction[] = [];
  for (const modifier of modifiers) {
    actions.push({ type: 'keyDown', value: modifier });
  }
  actions.push({ type: 'keyDown', value: key });
  actions.push({ type: 'keyUp', value: key });
  for (const modifier of [...modifiers].reverse()) {
    actions.push({ type: 'keyUp', value: modifier });
  }
  return actions;
}

export class DomInteractions {
  constructor(
    private bidi: BiDiFacade,
    private resolveUid: (
      context: BrowsingContext.BrowsingContext,
      uid: string
    ) => Promise<Script.SharedReference> = () => {
      throw new Error('Not implemented');
    }
  ) {}

  /**
   * Wait for element visibility in-page, scroll into view if needed, and compute
   * its center point in top-level viewport coordinates (accounting for nested
   * same-origin iframes). Combines wait + scroll + rect lookup into a single
   * BiDi round-trip.
   */
  private async waitScrollAndGetCenterPoint(
    context: BrowsingContext.BrowsingContext,
    el: Script.SharedReference,
    timeout = 5000
  ): Promise<{ x: number; y: number }> {
    return await this.bidi.callFunction(
      context,
      `
      async (el, timeoutMs) => {
        const deadline = Date.now() + timeoutMs;
        while (Date.now() < deadline) {
          try {
            if (typeof el.checkVisibility === 'function'
                ? el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
                : true) {
              break;
            }
          } catch {
            // Element may not be ready yet
          }
          await new Promise((r) => setTimeout(r, 50));
        }

        const elWin = el.ownerDocument?.defaultView || window;
        let rect = el.getBoundingClientRect();
        if (
          rect.left >= elWin.innerWidth ||
          rect.right <= 0 ||
          rect.top >= elWin.innerHeight ||
          rect.bottom <= 0
        ) {
          el.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'center' });
          rect = el.getBoundingClientRect();
        }

        // Accumulate offsets from any enclosing same-origin iframes up to top window
        let offsetX = 0;
        let offsetY = 0;
        let curWin = elWin;
        while (curWin && curWin !== window && curWin.frameElement) {
          const frameEl = curWin.frameElement;
          const fRect = frameEl.getBoundingClientRect();
          offsetX += fRect.left + (frameEl.clientLeft || 0);
          offsetY += fRect.top + (frameEl.clientTop || 0);
          curWin = curWin.parent;
        }

        const absLeft = rect.left + offsetX;
        const absRight = rect.right + offsetX;
        const absTop = rect.top + offsetY;
        const absBottom = rect.bottom + offsetY;

        const left = Math.min(Math.max(absLeft, 0), innerWidth);
        const right = Math.min(Math.max(absRight, 0), innerWidth);
        const top = Math.min(Math.max(absTop, 0), innerHeight);
        const bottom = Math.min(Math.max(absBottom, 0), innerHeight);
        return { x: (left + right) / 2, y: (top + bottom) / 2 };
      }
      `,
      [el, nativeToLocalValue(timeout)]
    );
  }

  private async sendKeyActions(
    context: BrowsingContext.BrowsingContext,
    actions: Input.KeySourceAction[]
  ): Promise<void> {
    await this.bidi.sendCommand('input.performActions', {
      context,
      actions: [{ type: 'key', id: 'mcp_keyboard', actions }],
    });
  }

  private async sendPointerActions(
    context: BrowsingContext.BrowsingContext,
    actions: Input.PointerSourceAction[]
  ): Promise<void> {
    await this.bidi.sendCommand('input.performActions', {
      context,
      actions: [{ type: 'pointer', id: 'mcp_mouse', actions }],
    });
  }

  private async sendWheelActions(
    context: BrowsingContext.BrowsingContext,
    actions: Input.WheelSourceAction[]
  ): Promise<void> {
    await this.bidi.sendCommand('input.performActions', {
      context,
      actions: [{ type: 'wheel', id: 'mcp_wheel', actions }],
    });
  }

  // ============================================================================
  // UID-based input methods
  // ============================================================================

  /**
   * Click element by UID
   * Requires resolveUid callback to be set (from SnapshotManager)
   */
  async clickByUid(
    context: BrowsingContext.BrowsingContext,
    uid: string,
    dblClick = false,
    button: MouseButton = 'left'
  ): Promise<void> {
    const el = await this.resolveUid(context, uid);
    const { x, y } = await this.waitScrollAndGetCenterPoint(context, el);
    await this.clickAt(context, x, y, { dblClick, button });
  }

  /**
   * Click at viewport coordinates (x, y) with optional mouse button and double-click.
   */
  async clickAt(
    context: BrowsingContext.BrowsingContext,
    x: number,
    y: number,
    options: { dblClick?: boolean; button?: MouseButton } = {}
  ): Promise<void> {
    const buttonCode = MOUSE_BUTTON_MAP[options.button ?? 'left'];
    const actions: Input.PointerSourceAction[] = [
      { type: 'pointerMove', x, y },
      { type: 'pointerDown', button: buttonCode },
      { type: 'pointerUp', button: buttonCode },
    ];
    if (options.dblClick) {
      actions.push({ type: 'pointerDown', button: buttonCode });
      actions.push({ type: 'pointerUp', button: buttonCode });
    }
    await this.sendPointerActions(context, actions);
  }

  /**
   * Hover over element by UID
   */
  async hoverByUid(context: BrowsingContext.BrowsingContext, uid: string): Promise<void> {
    const el = await this.resolveUid(context, uid);
    const { x, y } = await this.waitScrollAndGetCenterPoint(context, el);
    await this.sendPointerActions(context, [{ type: 'pointerMove', x, y }]);
  }

  /**
   * Scroll the page or a specific element using native wheel actions.
   */
  async scroll(context: BrowsingContext.BrowsingContext, options: ScrollOptions): Promise<void> {
    const deltaX = Math.round(options.deltaX ?? 0);
    const deltaY = Math.round(options.deltaY ?? 0);

    let x: number;
    let y: number;

    if (options.uid) {
      const el = await this.resolveUid(context, options.uid);
      const center = await this.waitScrollAndGetCenterPoint(context, el);
      x = Math.round(center.x);
      y = Math.round(center.y);
    } else if (options.x !== undefined && options.y !== undefined) {
      x = Math.round(options.x);
      y = Math.round(options.y);
    } else {
      const center = await this.bidi.evaluate<{ x: number; y: number }>(
        context,
        '({ x: Math.floor(window.innerWidth / 2), y: Math.floor(window.innerHeight / 2) })'
      );
      x = Math.round(center?.x ?? 200);
      y = Math.round(center?.y ?? 200);
    }

    await this.sendWheelActions(context, [
      { type: 'scroll', x, y, deltaX, deltaY, origin: 'viewport' },
    ]);
  }

  /**
   * Select an option in a <select> element by UID using value, visible label, or index.
   */
  async selectOptionByUid(
    context: BrowsingContext.BrowsingContext,
    uid: string,
    options: SelectOptionParams
  ): Promise<SelectOptionResult> {
    const el = await this.resolveUid(context, uid);
    return await this.bidi.callFunction<SelectOptionResult>(
      context,
      `
      (el, opts) => {
        if (el.nodeName !== 'SELECT') {
          throw new Error('Element is not a <select> element (found <' + el.nodeName.toLowerCase() + '>)');
        }
        const optList = Array.from(el.options);
        let targetIndex = -1;

        if (typeof opts.value === 'string') {
          targetIndex = optList.findIndex((o) => o.value === opts.value);
        } else if (typeof opts.label === 'string') {
          const trimmed = opts.label.trim();
          targetIndex = optList.findIndex(
            (o) => (o.textContent || '').trim() === trimmed || (o.label || '').trim() === trimmed
          );
        } else if (typeof opts.index === 'number') {
          if (opts.index >= 0 && opts.index < optList.length) {
            targetIndex = opts.index;
          }
        }

        if (targetIndex === -1) {
          throw new Error('No matching option found in <select>');
        }

        const chosen = optList[targetIndex];
        el.selectedIndex = targetIndex;
        el.value = chosen.value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));

        return {
          value: chosen.value,
          label: (chosen.textContent || chosen.label || '').trim(),
          index: targetIndex,
        };
      }
      `,
      [el, nativeToLocalValue(options)]
    );
  }

  /**
   * Fill input field by UID (uses framework-compatible value clearing before typing)
   */
  async fillByUid(
    context: BrowsingContext.BrowsingContext,
    uid: string,
    value: string
  ): Promise<void> {
    const el = await this.resolveUid(context, uid);
    await this.bidi.callFunction(
      context,
      `
      (el) => {
        const win = el.ownerDocument?.defaultView || window;
        el.focus();
        if (el.nodeName === 'INPUT') {
          const setter = Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value')?.set;
          if (setter) {
            setter.call(el, '');
          } else {
            el.value = '';
          }
          el.dispatchEvent(new Event('input', { bubbles: true }));
        } else if (el.nodeName === 'TEXTAREA') {
          const setter = Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, 'value')?.set;
          if (setter) {
            setter.call(el, '');
          } else {
            el.value = '';
          }
          el.dispatchEvent(new Event('input', { bubbles: true }));
        } else if (el.isContentEditable) {
          el.textContent = '';
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }
      `,
      [el]
    );
    if (value.length > 0) {
      await this.sendKeyActions(context, textKeyActions(value));
    }
  }

  /**
   * Drag & drop by UIDs
   * Uses JS events fallback for better compatibility
   */
  async dragByUidToUid(
    context: BrowsingContext.BrowsingContext,
    fromUid: string,
    toUid: string
  ): Promise<void> {
    const [sourceElement, targetElement] = await Promise.all([
      this.resolveUid(context, fromUid),
      this.resolveUid(context, toUid),
    ]);
    // Use JS drag events fallback for compatibility (Actions DnD not used)
    await this.bidi.callFunction(
      context,
      `
      (src, tgt) => {
        function dispatch(type, target, dt) {
          var evt = new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt });
          return target.dispatchEvent(evt);
        }
        var dt = typeof DataTransfer !== 'undefined' ? new DataTransfer() : undefined;
        dispatch('dragstart', src, dt);
        dispatch('dragenter', tgt, dt);
        dispatch('dragover', tgt, dt);
        dispatch('drop', tgt, dt);
        dispatch('dragend', src, dt);
      }
      `,
      [sourceElement, targetElement]
    );
  }

  /**
   * Fill multiple form fields by UIDs
   */
  async fillFormByUid(
    context: BrowsingContext.BrowsingContext,
    elements: Array<{ uid: string; value: string }>
  ): Promise<void> {
    for (const { uid, value } of elements) {
      await this.fillByUid(context, uid, value);
    }
  }

  /**
   * Upload file by UID
   * @param filePath One path, or several newline-separated paths for a multiple input
   */
  async uploadFileByUid(
    context: BrowsingContext.BrowsingContext,
    uid: string,
    filePath: string
  ): Promise<void> {
    const el = await this.resolveUid(context, uid);
    const files = filePath.split('\n').filter((path) => path !== '');
    await this.bidi.sendCommand('input.setFiles', { context, element: el, files });
  }

  /**
   * Press a single key, optionally with modifiers.
   * @param key Key name or combination, such as "Escape", "Enter" or "ctrl+shift+t"
   * @param uid Element UID to focus first. Defaults to the focused element.
   */
  async pressKey(
    context: BrowsingContext.BrowsingContext,
    key: string,
    uid?: string
  ): Promise<void> {
    if (uid) {
      // If a uid was provided, focus the element first so that actions will be
      // applied to it.
      await this.focusByUid(context, uid);
    }
    await this.sendKeyActions(context, comboKeyActions(parseKeyCombo(key)));
  }

  /**
   * Type text key by key, optionally followed by a single key press.
   * @param text Text to type
   * @param options.uid Element UID to focus first. Defaults to the focused element.
   * @param options.submitKey Key to press after the text, such as "Enter" or "Tab"
   */
  async typeText(
    context: BrowsingContext.BrowsingContext,
    text: string,
    options: { uid?: string | undefined; submitKey?: string | undefined } = {}
  ): Promise<void> {
    // Parsed up front so that an invalid key fails before anything is typed.
    const submit = options.submitKey === undefined ? undefined : parseKeyCombo(options.submitKey);

    if (options.uid) {
      await this.focusByUid(context, options.uid);
    }

    // One sequence, so that the text and the key land on the same element.
    const actions = textKeyActions(text);
    if (submit) {
      actions.push(...comboKeyActions(submit));
    }
    await this.sendKeyActions(context, actions);
  }

  /**
   * Focus the element for the provided uid. Throws if the element cannot be
   * focused.
   */
  private async focusByUid(context: BrowsingContext.BrowsingContext, uid: string): Promise<void> {
    const el = await this.resolveUid(context, uid);
    await this.bidi.callFunction(
      context,
      `
      async (el) => {
        const deadline = Date.now() + 5000;
        while (Date.now() < deadline) {
          try {
            if (typeof el.checkVisibility === 'function'
                ? el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
                : true) {
              return true;
            }
          } catch {
            // Element may not be ready yet
          }
          await new Promise((r) => setTimeout(r, 50));
        }
        return false;
      }
      `,
      [el]
    );
    const focused = await this.bidi.callFunction(
      context,
      '(el) => { el.focus(); return el.getRootNode().activeElement === el; }',
      [el]
    );
    if (!focused) {
      throw new Error(
        `pressKey: uid ${uid} cannot receive keyboard focus. Target a focusable element, or omit uid to send the key to the currently focused element.`
      );
    }
  }

  /**
   * Wait until a selector, text substring, or URL substring condition is met.
   * Polls inside the page (including same-origin iframes and open shadow roots)
   * to avoid repeated BiDi round-trips.
   */
  async waitFor(
    context: BrowsingContext.BrowsingContext,
    options: WaitForOptions
  ): Promise<{ matched: string; elapsedMs: number }> {
    const timeout = Math.min(Math.max(100, options.timeout ?? 10000), 30000);
    const state = options.state ?? 'visible';
    const startTime = Date.now();

    const matched = await this.bidi.callFunction<boolean>(
      context,
      `
      async (opts) => {
        const deadline = Date.now() + opts.timeout;

        function collectRoots(doc) {
          const roots = [doc];
          const stack = [doc];
          while (stack.length > 0) {
            const root = stack.pop();
            if (!root || !root.querySelectorAll) continue;
            for (const el of root.querySelectorAll('*')) {
              if (el.shadowRoot) {
                roots.push(el.shadowRoot);
                stack.push(el.shadowRoot);
              }
              if (el.tagName === 'IFRAME') {
                try {
                  const idoc = el.contentDocument;
                  if (idoc) {
                    roots.push(idoc);
                    stack.push(idoc);
                  }
                } catch {
                  // Cross-origin iframe
                }
              }
            }
          }
          return roots;
        }

        function isElVisible(el) {
          if (typeof el.checkVisibility === 'function') {
            return el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
          }
          const rect = el.getBoundingClientRect();
          return rect.width > 0 || rect.height > 0;
        }

        function checkCondition() {
          if (opts.url && !window.location.href.includes(opts.url)) {
            return false;
          }

          if (opts.selector || opts.text) {
            const roots = collectRoots(document);

            if (opts.selector) {
              let found = null;
              for (const root of roots) {
                try {
                  const el = root.querySelector(opts.selector);
                  if (el) {
                    found = el;
                    break;
                  }
                } catch {
                  throw new Error('Invalid selector: ' + opts.selector);
                }
              }
              if (opts.state === 'hidden') {
                if (found && isElVisible(found)) {
                  return false;
                }
              } else if (opts.state === 'attached') {
                if (!found) {
                  return false;
                }
              } else {
                // visible
                if (!found || !isElVisible(found)) {
                  return false;
                }
              }
            }

            if (opts.text) {
              let textFound = false;
              for (const root of roots) {
                const bodyText =
                  root.body ? root.body.innerText : root.textContent || '';
                if (bodyText && bodyText.includes(opts.text)) {
                  textFound = true;
                  break;
                }
              }
              if (!textFound) {
                return false;
              }
            }
          }

          return true;
        }

        while (true) {
          if (checkCondition()) {
            return true;
          }
          if (Date.now() >= deadline) {
            return false;
          }
          await new Promise((r) => setTimeout(r, 100));
        }
      }
      `,
      [nativeToLocalValue({ ...options, state, timeout })],
      undefined,
      timeout + 2000
    );

    const elapsedMs = Date.now() - startTime;
    if (!matched) {
      const parts: string[] = [];
      if (options.selector) {
        parts.push(`selector "${options.selector}" (${state})`);
      }
      if (options.text) {
        parts.push(`text "${options.text}"`);
      }
      if (options.url) {
        parts.push(`url "${options.url}"`);
      }
      throw new Error(`Timed out after ${timeout}ms waiting for ${parts.join(', ')}`);
    }

    const desc = [
      options.selector ? `selector="${options.selector}" (${state})` : null,
      options.text ? `text="${options.text}"` : null,
      options.url ? `url="${options.url}"` : null,
    ]
      .filter(Boolean)
      .join(', ');

    return { matched: desc, elapsedMs };
  }

  // ============================================================================
  // Screenshot
  // ============================================================================

  /**
   * Take screenshot of the entire page
   * @param fullPage Capture the whole document via the Firefox-only full screenshot endpoint
   * @param options Optional image format ('png' | 'jpeg') and JPEG quality (1-100)
   * @returns Image data as base64 string
   */
  async takeScreenshotPage(
    context: BrowsingContext.BrowsingContext,
    fullPage = false,
    options?: ScreenshotOptions
  ): Promise<string> {
    const result = await this.bidi.sendCommand('browsingContext.captureScreenshot', {
      context,
      format: buildScreenshotFormat(options),
      origin: fullPage ? 'document' : 'viewport',
    });
    return result.data;
  }

  /** @returns PDF as base64 string */
  async printPage(
    context: BrowsingContext.BrowsingContext,
    options: { landscape?: boolean; background?: boolean } = {}
  ): Promise<string> {
    const result = await this.bidi.sendCommand('browsingContext.print', {
      context,
      orientation: options.landscape ? 'landscape' : 'portrait',
      background: options.background === true,
    });
    return result.data;
  }

  /**
   * Take screenshot of element by UID
   * Scrolls element into view, then captures it
   * @param uid Element UID from snapshot
   * @param options Optional image format ('png' | 'jpeg') and JPEG quality (1-100)
   * @returns Image data as base64 string
   */
  async takeScreenshotByUid(
    context: BrowsingContext.BrowsingContext,
    uid: string,
    options?: ScreenshotOptions
  ): Promise<string> {
    const el = await this.resolveUid(context, uid);
    await this.waitScrollAndGetCenterPoint(context, el);

    // Take screenshot of element (WebDriver BiDi automatically crops to element bounds)
    const result = await this.bidi.sendCommand('browsingContext.captureScreenshot', {
      context,
      format: buildScreenshotFormat(options),
      clip: { type: 'element', element: el },
    });
    return result.data;
  }
}
