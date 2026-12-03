/**
 * Unit tests for Phase 1 & 2 browsing features in DomInteractions
 */

import { describe, it, expect, vi } from 'vitest';
import type { BrowsingContext, Script } from 'webdriver-bidi-protocol';
import { DomInteractions } from '../../../src/firefox/dom.js';
import type { BiDiFacade } from '../../../src/firefox/bidi.js';

const CONTEXT = 'context-1' as BrowsingContext.BrowsingContext;
const FAKE_EL = { sharedId: 'el-1' } as Script.SharedReference;

function createMockBidi() {
  const sendCommand = vi.fn(async (method: string) => {
    if (method === 'browsingContext.captureScreenshot') {
      return { data: 'jpeg-data' };
    }
    return {};
  });
  const callFunction = vi.fn(async () => ({ x: 100, y: 200 }));
  const evaluate = vi.fn(async () => ({ x: 640, y: 360 }));
  const bidi = { sendCommand, callFunction, evaluate } as unknown as BiDiFacade;
  const resolveUid = vi.fn(async () => FAKE_EL);
  return { bidi, sendCommand, callFunction, evaluate, resolveUid };
}

describe('DomInteractions browsing enhancements', () => {
  it('clickAt sends pointer actions with the requested button and double-click', async () => {
    const { bidi, sendCommand } = createMockBidi();
    const dom = new DomInteractions(bidi);

    await dom.clickAt(CONTEXT, 150, 250, { button: 'right' });
    expect(sendCommand).toHaveBeenCalledWith('input.performActions', {
      context: CONTEXT,
      actions: [
        {
          type: 'pointer',
          id: 'mcp_mouse',
          actions: [
            { type: 'pointerMove', x: 150, y: 250 },
            { type: 'pointerDown', button: 2 },
            { type: 'pointerUp', button: 2 },
          ],
        },
      ],
    });

    await dom.clickAt(CONTEXT, 50, 60, { button: 'middle', dblClick: true });
    expect(sendCommand).toHaveBeenLastCalledWith('input.performActions', {
      context: CONTEXT,
      actions: [
        {
          type: 'pointer',
          id: 'mcp_mouse',
          actions: [
            { type: 'pointerMove', x: 50, y: 60 },
            { type: 'pointerDown', button: 1 },
            { type: 'pointerUp', button: 1 },
            { type: 'pointerDown', button: 1 },
            { type: 'pointerUp', button: 1 },
          ],
        },
      ],
    });
  });

  it('clickByUid uses a single callFunction for visibility+scroll+center and supports right-click', async () => {
    const { bidi, sendCommand, callFunction, resolveUid } = createMockBidi();
    const dom = new DomInteractions(bidi, resolveUid);

    await dom.clickByUid(CONTEXT, 'e5', false, 'right');

    expect(resolveUid).toHaveBeenCalledWith(CONTEXT, 'e5');
    expect(callFunction).toHaveBeenCalledTimes(1);
    expect(sendCommand).toHaveBeenCalledWith('input.performActions', {
      context: CONTEXT,
      actions: [
        {
          type: 'pointer',
          id: 'mcp_mouse',
          actions: [
            { type: 'pointerMove', x: 100, y: 200 },
            { type: 'pointerDown', button: 2 },
            { type: 'pointerUp', button: 2 },
          ],
        },
      ],
    });
  });

  it('scroll sends wheel actions at viewport center by default and rounds deltas', async () => {
    const { bidi, sendCommand, evaluate } = createMockBidi();
    const dom = new DomInteractions(bidi);

    await dom.scroll(CONTEXT, { deltaY: 500.6, deltaX: -10.2 });

    expect(evaluate).toHaveBeenCalledTimes(1);
    expect(sendCommand).toHaveBeenCalledWith('input.performActions', {
      context: CONTEXT,
      actions: [
        {
          type: 'wheel',
          id: 'mcp_wheel',
          actions: [
            {
              type: 'scroll',
              x: 640,
              y: 360,
              deltaX: -10,
              deltaY: 501,
              origin: 'viewport',
            },
          ],
        },
      ],
    });
  });

  it('scroll uses explicit x,y coordinates without evaluating viewport center', async () => {
    const { bidi, sendCommand, evaluate } = createMockBidi();
    const dom = new DomInteractions(bidi);

    await dom.scroll(CONTEXT, { deltaY: -300, x: 400, y: 250 });

    expect(evaluate).not.toHaveBeenCalled();
    expect(sendCommand).toHaveBeenCalledWith('input.performActions', {
      context: CONTEXT,
      actions: [
        {
          type: 'wheel',
          id: 'mcp_wheel',
          actions: [
            {
              type: 'scroll',
              x: 400,
              y: 250,
              deltaX: 0,
              deltaY: -300,
              origin: 'viewport',
            },
          ],
        },
      ],
    });
  });

  it('selectOptionByUid resolves UID and returns chosen option metadata', async () => {
    const { bidi, callFunction, resolveUid } = createMockBidi();
    callFunction.mockResolvedValueOnce({
      value: '11200',
      label: '서울특별시 성동구',
      index: 16,
    } as any);
    const dom = new DomInteractions(bidi, resolveUid);

    const res = await dom.selectOptionByUid(CONTEXT, 'e10', { label: '서울특별시 성동구' });

    expect(resolveUid).toHaveBeenCalledWith(CONTEXT, 'e10');
    expect(res).toEqual({ value: '11200', label: '서울특별시 성동구', index: 16 });
  });

  it('waitFor passes extended BiDi timeout and throws descriptive error on timeout', async () => {
    const { bidi, callFunction } = createMockBidi();
    callFunction.mockResolvedValueOnce(true as any);
    const dom = new DomInteractions(bidi);

    const ok = await dom.waitFor(CONTEXT, { selector: '#ready', timeout: 15000 });
    expect(ok.matched).toContain('#ready');
    expect(callFunction).toHaveBeenCalledWith(
      CONTEXT,
      expect.any(String),
      expect.any(Array),
      undefined,
      17000
    );

    callFunction.mockResolvedValueOnce(false as any);
    await expect(dom.waitFor(CONTEXT, { text: 'Loaded', timeout: 500 })).rejects.toThrow(
      /Timed out after 500ms waiting for text "Loaded"/
    );
  });

  it('takeScreenshotPage supports JPEG format and clamps quality to 0..1', async () => {
    const { bidi, sendCommand } = createMockBidi();
    const dom = new DomInteractions(bidi);

    await dom.takeScreenshotPage(CONTEXT, false, { format: 'jpeg', quality: 80 });
    expect(sendCommand).toHaveBeenCalledWith('browsingContext.captureScreenshot', {
      context: CONTEXT,
      format: { type: 'image/jpeg', quality: 0.8 },
      origin: 'viewport',
    });
  });
});
