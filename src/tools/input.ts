/**
 * UID-based input interaction tools
 * Require valid UIDs from take_snapshot
 */

import { successResponse } from '../utils/response-helpers.js';
import { handleUidError } from '../utils/uid-helpers.js';
import { defineModule, defineToolHandler, type ToolDefinition } from './module.js';
import type { McpToolResponse } from '../types/common.js';

// Tool definitions
export const clickByUidTool = {
  name: 'click_by_uid',
  description:
    'Click element by UID. Set dblClick for double-click or button for middle/right click.',
  annotations: {
    readOnlyHint: false,
  },
  inputSchema: {
    type: 'object',
    properties: {
      uid: {
        type: 'string',
        description: 'Element UID from snapshot',
      },
      dblClick: {
        type: 'boolean',
        description: 'Double-click (default: false)',
      },
      button: {
        type: 'string',
        enum: ['left', 'middle', 'right'],
        description: 'Mouse button to click: left (default), middle, or right',
      },
    },
    required: ['uid'],
  },
} satisfies ToolDefinition;

export const clickAtTool = {
  name: 'click_at',
  description:
    'Click at viewport coordinates (x, y) in CSS pixels. Useful for canvas, maps, or custom widgets without DOM UIDs.',
  annotations: {
    readOnlyHint: false,
  },
  inputSchema: {
    type: 'object',
    properties: {
      x: {
        type: 'number',
        description: 'Viewport X coordinate in CSS pixels',
      },
      y: {
        type: 'number',
        description: 'Viewport Y coordinate in CSS pixels',
      },
      button: {
        type: 'string',
        enum: ['left', 'middle', 'right'],
        description: 'Mouse button to click: left (default), middle, or right',
      },
      dblClick: {
        type: 'boolean',
        description: 'Double-click (default: false)',
      },
    },
    required: ['x', 'y'],
  },
} satisfies ToolDefinition;

export const scrollTool = {
  name: 'scroll',
  description:
    'Scroll the page or a specific element with mouse wheel deltas (positive deltaY scrolls down, negative scrolls up).',
  annotations: {
    readOnlyHint: false,
  },
  inputSchema: {
    type: 'object',
    properties: {
      deltaY: {
        type: 'number',
        description: 'Vertical scroll delta in pixels (positive = down, negative = up)',
      },
      deltaX: {
        type: 'number',
        description: 'Horizontal scroll delta in pixels (positive = right, negative = left)',
      },
      uid: {
        type: 'string',
        description: 'Optional element UID to scroll over (defaults to viewport center)',
      },
      x: {
        type: 'number',
        description: 'Optional viewport X coordinate for wheel origin when uid is omitted',
      },
      y: {
        type: 'number',
        description: 'Optional viewport Y coordinate for wheel origin when uid is omitted',
      },
    },
  },
} satisfies ToolDefinition;

export const selectOptionByUidTool = {
  name: 'select_option_by_uid',
  description:
    'Select an option in a <select> dropdown by UID using value, visible label, or 0-based index, and dispatch input/change events.',
  annotations: {
    readOnlyHint: false,
  },
  inputSchema: {
    type: 'object',
    properties: {
      uid: {
        type: 'string',
        description: '<select> element UID from snapshot',
      },
      value: {
        type: 'string',
        description: 'Option value attribute to select',
      },
      label: {
        type: 'string',
        description: 'Visible option label/text to select',
      },
      index: {
        type: 'number',
        description: '0-based index of the option to select',
      },
    },
    required: ['uid'],
  },
} satisfies ToolDefinition;

export const hoverByUidTool = {
  name: 'hover_by_uid',
  description: 'Hover over element by UID.',
  annotations: {
    readOnlyHint: false,
  },
  inputSchema: {
    type: 'object',
    properties: {
      uid: {
        type: 'string',
        description: 'Element UID from snapshot',
      },
    },
    required: ['uid'],
  },
} satisfies ToolDefinition;

export const fillByUidTool = {
  name: 'fill_by_uid',
  description: 'Fill text input/textarea by UID.',
  annotations: {
    readOnlyHint: false,
  },
  inputSchema: {
    type: 'object',
    properties: {
      uid: {
        type: 'string',
        description: 'Input element UID from snapshot',
      },
      value: {
        type: 'string',
        description: 'Text to fill',
      },
    },
    required: ['uid', 'value'],
  },
} satisfies ToolDefinition;

export const dragByUidToUidTool = {
  name: 'drag_by_uid_to_uid',
  description: 'Drag element to another (HTML5 drag events).',
  annotations: {
    readOnlyHint: false,
  },
  inputSchema: {
    type: 'object',
    properties: {
      fromUid: {
        type: 'string',
        description: 'Source element UID',
      },
      toUid: {
        type: 'string',
        description: 'Target element UID',
      },
    },
    required: ['fromUid', 'toUid'],
  },
} satisfies ToolDefinition;

export const fillFormByUidTool = {
  name: 'fill_form_by_uid',
  description: 'Fill multiple form fields at once.',
  annotations: {
    readOnlyHint: false,
  },
  inputSchema: {
    type: 'object',
    properties: {
      elements: {
        type: 'array',
        description: 'Array of {uid, value} pairs',
        items: {
          type: 'object',
          properties: {
            uid: {
              type: 'string',
              description: 'Field UID',
            },
            value: {
              type: 'string',
              description: 'Field value',
            },
          },
          required: ['uid', 'value'],
        },
      },
    },
    required: ['elements'],
  },
} satisfies ToolDefinition;

export const uploadFileByUidTool = {
  name: 'upload_file_by_uid',
  description: 'Upload file to file input by UID.',
  annotations: {
    readOnlyHint: false,
  },
  inputSchema: {
    type: 'object',
    properties: {
      uid: {
        type: 'string',
        description: 'File input UID from snapshot',
      },
      filePath: {
        type: 'string',
        description: 'Local file path',
      },
    },
    required: ['uid', 'filePath'],
  },
} satisfies ToolDefinition;

export const pressKeyTool = {
  name: 'press_key',
  description:
    'Press a single key, optionally with modifiers, to submit, dismiss, navigate or trigger a shortcut. Not for entering text: use fill_by_uid instead.',
  annotations: {
    readOnlyHint: false,
  },
  inputSchema: {
    type: 'object',
    properties: {
      key: {
        type: 'string',
        description:
          'One key, optionally preceded by "+"-separated modifiers, such as "Escape", "Enter" or "ctrl+shift+t". Modifiers: ctrl, alt, shift, meta. Named keys: Enter, Return, NumpadEnter, Tab, Backspace, Delete, Insert, Space, Escape, Home, End, PageUp, PageDown, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, F1-F12, Numpad0-Numpad9, Clear, Pause, Help, Cancel, Semicolon, Equals, Add, Subtract, Multiply, Divide, Decimal, Separator. Anything else must be a single character. Any number of modifiers, but only one key.',
      },
      uid: {
        type: 'string',
        description:
          'Focusable element UID from snapshot to focus before pressing (default: the already focused element)',
      },
    },
    required: ['key'],
  },
} satisfies ToolDefinition;

export const typeTextTool = {
  name: 'type_text',
  description:
    'Type text key by key into the focused element, optionally followed by a key such as Enter. Use fill_by_uid to set the value of a known input; use this for elements that only react to real typing, such as autocomplete fields and rich text editors.',
  annotations: {
    readOnlyHint: false,
  },
  inputSchema: {
    type: 'object',
    properties: {
      text: {
        type: 'string',
        description: 'Text to type',
      },
      uid: {
        type: 'string',
        description:
          'Focusable element UID from snapshot to focus before typing (default: the already focused element)',
      },
      submitKey: {
        type: 'string',
        description:
          'Key to press after the text, such as "Enter" or "Tab". Same syntax as press_key.',
      },
    },
    required: ['text'],
  },
} satisfies ToolDefinition;

// Handlers
export const handleClickByUid = defineToolHandler(async function handleClickByUid(
  args: unknown
): Promise<McpToolResponse> {
  const { uid, dblClick, button } = args as {
    uid: string;
    dblClick?: boolean;
    button?: 'left' | 'middle' | 'right';
  };

  if (!uid || typeof uid !== 'string') {
    throw new Error('uid parameter is required and must be a string');
  }

  if (button !== undefined && !['left', 'middle', 'right'].includes(button)) {
    throw new Error('button parameter must be "left", "middle", or "right"');
  }

  const { getFirefox } = await import('../index.js');
  const firefox = await getFirefox();

  try {
    if (button && button !== 'left') {
      await firefox.clickByUid(uid, dblClick, button);
      return successResponse(`${button}-${dblClick ? 'dblclick' : 'click'} ${uid}`);
    }
    await firefox.clickByUid(uid, dblClick);
    return successResponse(`${dblClick ? 'dblclick' : 'click'} ${uid}`);
  } catch (error) {
    throw handleUidError(error as Error, uid);
  }
});

export const handleClickAt = defineToolHandler(async function handleClickAt(
  args: unknown
): Promise<McpToolResponse> {
  const { x, y, button, dblClick } = (args ?? {}) as {
    x: number;
    y: number;
    button?: 'left' | 'middle' | 'right';
    dblClick?: boolean;
  };

  if (typeof x !== 'number' || !Number.isFinite(x)) {
    throw new Error('x parameter is required and must be a finite number');
  }

  if (typeof y !== 'number' || !Number.isFinite(y)) {
    throw new Error('y parameter is required and must be a finite number');
  }

  if (button !== undefined && !['left', 'middle', 'right'].includes(button)) {
    throw new Error('button parameter must be "left", "middle", or "right"');
  }

  const { getFirefox } = await import('../index.js');
  const firefox = await getFirefox();

  await firefox.clickAt(x, y, {
    ...(button !== undefined ? { button } : {}),
    ...(dblClick !== undefined ? { dblClick } : {}),
  });
  const prefix = button && button !== 'left' ? `${button}-` : '';
  return successResponse(`${prefix}${dblClick ? 'dblclick' : 'click'} at (${x}, ${y})`);
});

export const handleScroll = defineToolHandler(async function handleScroll(
  args: unknown
): Promise<McpToolResponse> {
  const {
    deltaX = 0,
    deltaY = 0,
    uid,
    x,
    y,
  } = (args ?? {}) as {
    deltaX?: number;
    deltaY?: number;
    uid?: string;
    x?: number;
    y?: number;
  };

  if (typeof deltaX !== 'number' || !Number.isFinite(deltaX)) {
    throw new Error('deltaX parameter must be a finite number');
  }

  if (typeof deltaY !== 'number' || !Number.isFinite(deltaY)) {
    throw new Error('deltaY parameter must be a finite number');
  }

  if (deltaX === 0 && deltaY === 0) {
    throw new Error('At least one of deltaX or deltaY must be non-zero');
  }

  if (uid !== undefined && (!uid || typeof uid !== 'string')) {
    throw new Error('uid parameter must be a non-empty string');
  }

  if ((x !== undefined) !== (y !== undefined)) {
    throw new Error('x and y coordinates must both be provided together');
  }

  if (x !== undefined && (typeof x !== 'number' || !Number.isFinite(x))) {
    throw new Error('x parameter must be a finite number');
  }

  if (y !== undefined && (typeof y !== 'number' || !Number.isFinite(y))) {
    throw new Error('y parameter must be a finite number');
  }

  const { getFirefox } = await import('../index.js');
  const firefox = await getFirefox();

  try {
    await firefox.scroll({
      deltaX,
      deltaY,
      ...(uid !== undefined ? { uid } : {}),
      ...(x !== undefined && y !== undefined ? { x, y } : {}),
    });
    const target = uid ? ` on ${uid}` : x !== undefined ? ` at (${x}, ${y})` : '';
    return successResponse(`scroll (${deltaX}, ${deltaY})${target}`);
  } catch (error) {
    if (uid) {
      throw handleUidError(error as Error, uid);
    }
    throw error;
  }
});

export const handleSelectOptionByUid = defineToolHandler(async function handleSelectOptionByUid(
  args: unknown
): Promise<McpToolResponse> {
  const { uid, value, label, index } = (args ?? {}) as {
    uid: string;
    value?: string;
    label?: string;
    index?: number;
  };

  if (!uid || typeof uid !== 'string') {
    throw new Error('uid parameter is required and must be a string');
  }

  const provided = [value !== undefined, label !== undefined, index !== undefined].filter(
    Boolean
  ).length;
  if (provided === 0) {
    throw new Error('One of value, label, or index is required');
  }
  if (provided > 1) {
    throw new Error('Provide only one of value, label, or index');
  }

  if (value !== undefined && typeof value !== 'string') {
    throw new Error('value parameter must be a string');
  }
  if (label !== undefined && typeof label !== 'string') {
    throw new Error('label parameter must be a string');
  }
  if (index !== undefined && (typeof index !== 'number' || !Number.isInteger(index) || index < 0)) {
    throw new Error('index parameter must be a non-negative integer');
  }

  const { getFirefox } = await import('../index.js');
  const firefox = await getFirefox();

  try {
    const selected = await firefox.selectOptionByUid(uid, {
      ...(value !== undefined ? { value } : {}),
      ...(label !== undefined ? { label } : {}),
      ...(index !== undefined ? { index } : {}),
    });
    return successResponse(
      `select ${uid} → "${selected.label}" (value="${selected.value}", index=${selected.index})`
    );
  } catch (error) {
    throw handleUidError(error as Error, uid);
  }
});

export const handleHoverByUid = defineToolHandler(async function handleHoverByUid(
  args: unknown
): Promise<McpToolResponse> {
  const { uid } = args as { uid: string };

  if (!uid || typeof uid !== 'string') {
    throw new Error('uid parameter is required and must be a string');
  }

  const { getFirefox } = await import('../index.js');
  const firefox = await getFirefox();

  try {
    await firefox.hoverByUid(uid);
    return successResponse(`hover ${uid}`);
  } catch (error) {
    throw handleUidError(error as Error, uid);
  }
});

export const handleFillByUid = defineToolHandler(async function handleFillByUid(
  args: unknown
): Promise<McpToolResponse> {
  const { uid, value } = args as { uid: string; value: string };

  if (!uid || typeof uid !== 'string') {
    throw new Error('uid parameter is required and must be a string');
  }

  if (value === undefined || typeof value !== 'string') {
    throw new Error('value parameter is required and must be a string');
  }

  const { getFirefox } = await import('../index.js');
  const firefox = await getFirefox();

  try {
    await firefox.fillByUid(uid, value);
    return successResponse(`fill ${uid}`);
  } catch (error) {
    throw handleUidError(error as Error, uid);
  }
});

export const handleDragByUidToUid = defineToolHandler(async function handleDragByUidToUid(
  args: unknown
): Promise<McpToolResponse> {
  const { fromUid, toUid } = args as { fromUid: string; toUid: string };

  if (!fromUid || typeof fromUid !== 'string') {
    throw new Error('fromUid parameter is required and must be a string');
  }

  if (!toUid || typeof toUid !== 'string') {
    throw new Error('toUid parameter is required and must be a string');
  }

  const { getFirefox } = await import('../index.js');
  const firefox = await getFirefox();

  try {
    await firefox.dragByUidToUid(fromUid, toUid);
    return successResponse(`drag ${fromUid}→${toUid}`);
  } catch (error) {
    // Check both UIDs for staleness
    const errorMsg = (error as Error).message;
    if (errorMsg.includes('stale') || errorMsg.includes('Snapshot') || errorMsg.includes('UID')) {
      throw new Error(`UIDs stale/invalid. Call take_snapshot first.`);
    }
    throw error;
  }
});

export const handleFillFormByUid = defineToolHandler(async function handleFillFormByUid(
  args: unknown
): Promise<McpToolResponse> {
  const { elements } = args as { elements: Array<{ uid: string; value: string }> };

  if (!elements || !Array.isArray(elements) || elements.length === 0) {
    throw new Error('elements parameter is required and must be a non-empty array');
  }

  // Validate all elements
  for (const el of elements) {
    if (!el.uid || typeof el.uid !== 'string') {
      throw new Error(`Invalid element: uid is required and must be a string`);
    }
    if (el.value === undefined || typeof el.value !== 'string') {
      throw new Error(`Invalid element for uid "${el.uid}": value must be a string`);
    }
  }

  const { getFirefox } = await import('../index.js');
  const firefox = await getFirefox();

  try {
    await firefox.fillFormByUid(elements);
    return successResponse(`filled ${elements.length} fields`);
  } catch (error) {
    const errorMsg = (error as Error).message;
    if (errorMsg.includes('stale') || errorMsg.includes('Snapshot') || errorMsg.includes('UID')) {
      throw new Error(`UIDs stale/invalid. Call take_snapshot first.`);
    }
    throw error;
  }
});

export const handleUploadFileByUid = defineToolHandler(async function handleUploadFileByUid(
  args: unknown
): Promise<McpToolResponse> {
  const { uid, filePath } = args as { uid: string; filePath: string };

  if (!uid || typeof uid !== 'string') {
    throw new Error('uid parameter is required and must be a string');
  }

  if (!filePath || typeof filePath !== 'string') {
    throw new Error('filePath parameter is required and must be a string');
  }

  const { getFirefox } = await import('../index.js');
  const firefox = await getFirefox();

  try {
    await firefox.uploadFileByUid(uid, filePath);
    return successResponse(`upload ${uid}`);
  } catch (error) {
    const errorMsg = (error as Error).message;

    // Check for UID staleness
    if (errorMsg.includes('stale') || errorMsg.includes('Snapshot') || errorMsg.includes('UID')) {
      throw handleUidError(error as Error, uid);
    }

    // Check for file input specific errors
    if (errorMsg.includes('not a file input') || errorMsg.includes('type="file"')) {
      throw new Error(`${uid} is not a file input`);
    }

    if (errorMsg.includes('hidden') || errorMsg.includes('not visible')) {
      throw new Error(`${uid} is hidden/not interactable`);
    }

    throw error;
  }
});

export const handlePressKey = defineToolHandler(async function handlePressKey(
  args: unknown
): Promise<McpToolResponse> {
  const { key, uid } = (args as { key: string; uid?: string }) || {};

  if (!key || typeof key !== 'string') {
    throw new Error('key parameter is required and must be a string');
  }

  if (uid !== undefined && (!uid || typeof uid !== 'string')) {
    throw new Error('uid parameter must be a non-empty string');
  }

  const { getFirefox } = await import('../index.js');
  const firefox = await getFirefox();

  try {
    await firefox.pressKey(key, uid);
    return successResponse(uid ? `press_key ${key} on ${uid}` : `press_key ${key}`);
  } catch (error) {
    if (uid) {
      throw handleUidError(error as Error, uid);
    }
    throw error;
  }
});

export const handleTypeText = defineToolHandler(async function handleTypeText(
  args: unknown
): Promise<McpToolResponse> {
  const { text, uid, submitKey } =
    (args as { text: string; uid?: string; submitKey?: string }) || {};

  if (!text || typeof text !== 'string') {
    throw new Error('text parameter is required and must be a non-empty string');
  }

  if (uid !== undefined && (!uid || typeof uid !== 'string')) {
    throw new Error('uid parameter must be a non-empty string');
  }

  if (submitKey !== undefined && (!submitKey || typeof submitKey !== 'string')) {
    throw new Error('submitKey parameter must be a non-empty string');
  }

  const { getFirefox } = await import('../index.js');
  const firefox = await getFirefox();

  try {
    await firefox.typeText(text, { uid, submitKey });
    const target = uid ? ` on ${uid}` : '';
    const suffix = submitKey ? `, then ${submitKey}` : '';
    return successResponse(`type_text ${text.length} chars${target}${suffix}`);
  } catch (error) {
    if (uid) {
      throw handleUidError(error as Error, uid);
    }
    throw error;
  }
});

export const module = defineModule({
  name: 'input',
  description:
    'Interact with the page via UID-based clicks, coordinate clicks, scrolling, dropdown selection, typing, key presses, drag, and uploads.',
  tools: [
    [clickByUidTool, handleClickByUid],
    [clickAtTool, handleClickAt],
    [hoverByUidTool, handleHoverByUid],
    [scrollTool, handleScroll],
    [selectOptionByUidTool, handleSelectOptionByUid],
    [fillByUidTool, handleFillByUid],
    [dragByUidToUidTool, handleDragByUidToUid],
    [fillFormByUidTool, handleFillFormByUid],
    [uploadFileByUidTool, handleUploadFileByUid],
    [pressKeyTool, handlePressKey],
    [typeTextTool, handleTypeText],
  ],
});
