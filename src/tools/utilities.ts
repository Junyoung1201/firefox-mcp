/**
 * Page utility tools (dialogs, history, viewport)
 */

import { successResponse } from '../utils/response-helpers.js';
import { defineModule, defineToolHandler, type ToolDefinition } from './module.js';
import type { McpToolResponse } from '../types/common.js';

// Tool definitions - Dialogs
export const acceptDialogTool = {
  name: 'accept_dialog',
  description: 'Accept browser dialog. Provide promptText for prompts.',
  annotations: {
    readOnlyHint: false,
  },
  inputSchema: {
    type: 'object',
    properties: {
      promptText: {
        type: 'string',
        description: 'Text for prompt dialogs',
      },
    },
  },
} satisfies ToolDefinition;

export const dismissDialogTool = {
  name: 'dismiss_dialog',
  description: 'Dismiss browser dialog.',
  annotations: {
    readOnlyHint: false,
  },
  inputSchema: {
    type: 'object',
    properties: {},
  },
} satisfies ToolDefinition;

export const getDialogInfoTool = {
  name: 'get_dialog_info',
  description:
    'Inspect any currently open browser dialog (alert/confirm/prompt/beforeunload), including its message text and default prompt value.',
  annotations: {
    readOnlyHint: true,
  },
  inputSchema: {
    type: 'object',
    properties: {},
  },
} satisfies ToolDefinition;

export const waitForTool = {
  name: 'wait_for',
  description:
    'Wait until a CSS selector, visible text substring, or URL substring appears on the page (searches main document, same-origin iframes, and open shadow roots).',
  annotations: {
    readOnlyHint: true,
  },
  inputSchema: {
    type: 'object',
    properties: {
      selector: {
        type: 'string',
        description: 'CSS selector to wait for',
      },
      text: {
        type: 'string',
        description: 'Text substring to wait for on the page',
      },
      url: {
        type: 'string',
        description: 'Substring to wait for in the current URL',
      },
      state: {
        type: 'string',
        enum: ['visible', 'attached', 'hidden'],
        description: 'Selector state to wait for: visible (default), attached, or hidden',
      },
      timeout: {
        type: 'number',
        description: 'Timeout in milliseconds (default: 10000, max: 30000)',
      },
    },
  },
} satisfies ToolDefinition;

// Tool definitions - History
export const navigateHistoryTool = {
  name: 'navigate_history',
  description: 'Navigate history back/forward. UIDs become stale.',
  annotations: {
    readOnlyHint: false,
  },
  inputSchema: {
    type: 'object',
    properties: {
      direction: {
        type: 'string',
        enum: ['back', 'forward'],
        description: 'back or forward',
      },
    },
    required: ['direction'],
  },
} satisfies ToolDefinition;

// Tool definitions - Viewport
export const setViewportSizeTool = {
  name: 'set_viewport_size',
  description: 'Set viewport dimensions in pixels. Applies to the selected tab only.',
  annotations: {
    readOnlyHint: false,
  },
  inputSchema: {
    type: 'object',
    properties: {
      width: {
        type: 'number',
        description: 'Width in pixels',
      },
      height: {
        type: 'number',
        description: 'Height in pixels',
      },
    },
    required: ['width', 'height'],
  },
} satisfies ToolDefinition;

// Handlers - Dialogs
export const handleAcceptDialog = defineToolHandler(async function handleAcceptDialog(
  args: unknown
): Promise<McpToolResponse> {
  const { promptText } = (args as { promptText?: string }) || {};

  const { getFirefox } = await import('../index.js');
  const firefox = await getFirefox();

  try {
    await firefox.acceptDialog(promptText);
    return successResponse(promptText ? `Accepted: "${promptText}"` : 'Accepted');
  } catch (error) {
    const errorMsg = (error as Error).message;

    // Concise error for no active dialog
    if (errorMsg.includes('no such alert') || errorMsg.includes('No dialog')) {
      throw new Error('No active dialog');
    }

    throw error;
  }
});

export const handleDismissDialog = defineToolHandler(async function handleDismissDialog(
  _args: unknown
): Promise<McpToolResponse> {
  const { getFirefox } = await import('../index.js');
  const firefox = await getFirefox();

  try {
    await firefox.dismissDialog();
    return successResponse('Dismissed');
  } catch (error) {
    const errorMsg = (error as Error).message;

    // Concise error for no active dialog
    if (errorMsg.includes('no such alert') || errorMsg.includes('No dialog')) {
      throw new Error('No active dialog');
    }

    throw error;
  }
});

export const handleGetDialogInfo = defineToolHandler(async function handleGetDialogInfo(
  _args: unknown
): Promise<McpToolResponse> {
  const { getFirefox } = await import('../index.js');
  const firefox = await getFirefox();

  const active = firefox.getActiveDialog();
  if (active) {
    const lines = [`Active dialog [${active.type}]: ${active.message}`];
    if (active.defaultValue !== undefined) {
      lines.push(`Default value: ${active.defaultValue}`);
    }
    return successResponse(lines.join('\n'));
  }

  const recent = firefox.getRecentClosedDialogs();
  if (recent.length > 0) {
    const last = recent[recent.length - 1]!;
    const action = last.accepted ? 'accepted' : 'dismissed';
    const msg = last.message ? `: ${last.message}` : '';
    return successResponse(`No active dialog (last closed [${last.type}, ${action}]${msg})`);
  }

  return successResponse('No active dialog');
});

export const handleWaitFor = defineToolHandler(async function handleWaitFor(
  args: unknown
): Promise<McpToolResponse> {
  const { selector, text, url, state, timeout } = (args ?? {}) as {
    selector?: string;
    text?: string;
    url?: string;
    state?: 'visible' | 'attached' | 'hidden';
    timeout?: number;
  };

  if (!selector && !text && !url) {
    throw new Error('At least one of selector, text, or url is required');
  }

  if (selector !== undefined && typeof selector !== 'string') {
    throw new Error('selector parameter must be a string');
  }
  if (text !== undefined && typeof text !== 'string') {
    throw new Error('text parameter must be a string');
  }
  if (url !== undefined && typeof url !== 'string') {
    throw new Error('url parameter must be a string');
  }
  if (state !== undefined && !['visible', 'attached', 'hidden'].includes(state)) {
    throw new Error('state parameter must be "visible", "attached", or "hidden"');
  }
  if (
    timeout !== undefined &&
    (typeof timeout !== 'number' || !Number.isFinite(timeout) || timeout <= 0)
  ) {
    throw new Error('timeout parameter must be a positive number');
  }

  const { getFirefox } = await import('../index.js');
  const firefox = await getFirefox();

  const result = await firefox.waitFor({
    ...(selector !== undefined ? { selector } : {}),
    ...(text !== undefined ? { text } : {}),
    ...(url !== undefined ? { url } : {}),
    ...(state !== undefined ? { state } : {}),
    ...(timeout !== undefined ? { timeout } : {}),
  });

  return successResponse(`Matched ${result.matched} (${result.elapsedMs}ms)`);
});

// Handlers - History
export const handleNavigateHistory = defineToolHandler(async function handleNavigateHistory(
  args: unknown
): Promise<McpToolResponse> {
  const { direction } = args as { direction: 'back' | 'forward' };

  if (!direction || (direction !== 'back' && direction !== 'forward')) {
    throw new Error('direction parameter is required and must be "back" or "forward"');
  }

  const { getFirefox } = await import('../index.js');
  const firefox = await getFirefox();

  if (direction === 'back') {
    await firefox.navigateBack();
  } else {
    await firefox.navigateForward();
  }

  return successResponse(`${direction}`);
});

// Handlers - Viewport
export const handleSetViewportSize = defineToolHandler(async function handleSetViewportSize(
  args: unknown
): Promise<McpToolResponse> {
  const { width, height } = args as { width: number; height: number };

  if (typeof width !== 'number' || width <= 0) {
    throw new Error('width parameter is required and must be a positive number');
  }

  if (typeof height !== 'number' || height <= 0) {
    throw new Error('height parameter is required and must be a positive number');
  }

  const { getFirefox } = await import('../index.js');
  const firefox = await getFirefox();

  await firefox.setViewportSize(width, height);

  return successResponse(`${width}x${height}`);
});

export const module = defineModule({
  name: 'utilities',
  description: 'Handle dialogs, wait for page conditions, history navigation, and viewport sizing.',
  tools: [
    [getDialogInfoTool, handleGetDialogInfo],
    [acceptDialogTool, handleAcceptDialog],
    [dismissDialogTool, handleDismissDialog],
    [waitForTool, handleWaitFor],
    [navigateHistoryTool, handleNavigateHistory],
    [setViewportSizeTool, handleSetViewportSize],
  ],
});
