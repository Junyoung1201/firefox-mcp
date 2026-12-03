/**
 * Unit tests for DialogEvents
 */

import { describe, it, expect, vi } from 'vitest';
import EventEmitter from 'node:events';
import type { BiDiFacade } from '../../../../src/firefox/bidi.js';
import { DialogEvents } from '../../../../src/firefox/events/dialogs.js';

function createFakeBidi() {
  const emitter = new EventEmitter();
  const subscribe = vi.fn(async () => undefined);
  const bidi = Object.assign(emitter, { subscribe }) as unknown as BiDiFacade;
  return { bidi, emitter, subscribe };
}

describe('DialogEvents', () => {
  it('subscribes to userPromptOpened and userPromptClosed once', async () => {
    const { bidi, subscribe } = createFakeBidi();
    const dialogs = new DialogEvents(bidi);

    await dialogs.subscribe();
    await dialogs.subscribe();

    expect(subscribe).toHaveBeenCalledTimes(1);
    expect(subscribe).toHaveBeenCalledWith([
      'browsingContext.userPromptOpened',
      'browsingContext.userPromptClosed',
    ]);
  });

  it('tracks active dialog and records history when closed', async () => {
    const { bidi, emitter } = createFakeBidi();
    const dialogs = new DialogEvents(bidi);
    await dialogs.subscribe();

    emitter.emit('browsingContext.userPromptOpened', {
      context: 'ctx-1',
      type: 'confirm',
      message: '접수하시겠습니까?',
      handler: 'ignore',
    });

    const active = dialogs.getActiveDialog('ctx-1');
    expect(active).not.toBeNull();
    expect(active?.type).toBe('confirm');
    expect(active?.message).toBe('접수하시겠습니까?');

    emitter.emit('browsingContext.userPromptClosed', {
      context: 'ctx-1',
      type: 'confirm',
      accepted: true,
    });

    expect(dialogs.getActiveDialog('ctx-1')).toBeNull();
    const history = dialogs.getRecentClosedDialogs();
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      context: 'ctx-1',
      type: 'confirm',
      message: '접수하시겠습니까?',
      accepted: true,
    });
  });

  it('falls back to any active dialog when context does not match directly (e.g. popup/iframe)', async () => {
    const { bidi, emitter } = createFakeBidi();
    const dialogs = new DialogEvents(bidi);
    await dialogs.subscribe();

    emitter.emit('browsingContext.userPromptOpened', {
      context: 'iframe-ctx',
      type: 'prompt',
      message: 'Enter code',
      defaultValue: '1234',
      handler: 'ignore',
    });

    const active = dialogs.getActiveDialog('top-ctx');
    expect(active?.context).toBe('iframe-ctx');
    expect(active?.defaultValue).toBe('1234');

    dialogs.markClosed('iframe-ctx');
    expect(dialogs.getActiveDialog('top-ctx')).toBeNull();
  });
});
