/**
 * Screenshot tools for visual capture
 */

import { successResponse } from '../utils/response-helpers.js';
import { handleUidError } from '../utils/uid-helpers.js';
import { saveOutput } from '../utils/save-output.js';
import { defineModule, defineToolHandler, type ToolDefinition } from './module.js';
import type { McpToolResponse } from '../types/common.js';

const SAVE_TO_SCHEMA = {
  type: ['boolean', 'string'],
  description:
    'Save the screenshot to a file instead of returning it as image data in the response. Pass a file path, an existing directory (generated file inside), or true (generated file under ~/.firefox-devtools-mcp/output/). Relative paths resolve against the current working directory.',
} as const;

const FORMAT_SCHEMA = {
  type: 'string',
  enum: ['png', 'jpeg'],
  description: 'Image format: png (default) or jpeg (smaller payload for faster browsing)',
} as const;

const QUALITY_SCHEMA = {
  type: 'number',
  description: 'JPEG quality from 1 to 100 (only used when format is "jpeg", e.g. 80)',
} as const;

// Tool definitions
export const screenshotPageTool = {
  name: 'screenshot_page',
  description:
    'Capture viewport screenshot as base64 PNG or JPEG. Set fullPage for the whole scrollable document.',
  annotations: {
    readOnlyHint: true,
  },
  inputSchema: {
    type: 'object',
    properties: {
      fullPage: {
        type: 'boolean',
        description: 'Capture the whole scrollable document (default: false)',
      },
      format: FORMAT_SCHEMA,
      quality: QUALITY_SCHEMA,
      saveTo: SAVE_TO_SCHEMA,
    },
  },
} satisfies ToolDefinition;

export const screenshotByUidTool = {
  name: 'screenshot_by_uid',
  description: 'Capture element screenshot by UID as base64 PNG or JPEG.',
  annotations: {
    readOnlyHint: true,
  },
  inputSchema: {
    type: 'object',
    properties: {
      uid: {
        type: 'string',
        description: 'Element UID from snapshot',
      },
      format: FORMAT_SCHEMA,
      quality: QUALITY_SCHEMA,
      saveTo: SAVE_TO_SCHEMA,
    },
    required: ['uid'],
  },
} satisfies ToolDefinition;

function parseScreenshotOptions(
  format?: string,
  quality?: number
): { format: 'png' | 'jpeg'; options?: { format: 'png' | 'jpeg'; quality?: number } } {
  if (format !== undefined && format !== 'png' && format !== 'jpeg') {
    throw new Error('format parameter must be "png" or "jpeg"');
  }
  if (
    quality !== undefined &&
    (typeof quality !== 'number' || !Number.isFinite(quality) || quality < 1 || quality > 100)
  ) {
    throw new Error('quality parameter must be a number between 1 and 100');
  }
  const resolvedFormat: 'png' | 'jpeg' = format === 'jpeg' ? 'jpeg' : 'png';
  if (resolvedFormat === 'jpeg') {
    return {
      format: 'jpeg',
      options: {
        format: 'jpeg',
        ...(quality !== undefined ? { quality } : {}),
      },
    };
  }
  return { format: 'png' };
}

/**
 * Save screenshot to file and return text response with path.
 */
async function saveScreenshot(
  base64Data: string,
  saveTo: true | string,
  format: 'png' | 'jpeg' = 'png'
): Promise<McpToolResponse> {
  const buffer = Buffer.from(base64Data, 'base64');
  const ext = format === 'jpeg' ? 'jpg' : 'png';
  const saved = await saveOutput(buffer, saveTo === true ? undefined : saveTo, 'screenshot', ext);

  return successResponse(
    `Screenshot saved to: ${saved.path} (${(saved.bytes / 1024).toFixed(1)}KB)`
  );
}

/**
 * Return screenshot as native image content for GUI MCP clients.
 */
function imageResponse(base64Data: string, format: 'png' | 'jpeg' = 'png'): McpToolResponse {
  return {
    content: [
      {
        type: 'image',
        data: base64Data,
        mimeType: format === 'jpeg' ? 'image/jpeg' : 'image/png',
      },
    ],
  };
}

// Handlers
export const handleScreenshotPage = defineToolHandler(async function handleScreenshotPage(
  args: unknown
): Promise<McpToolResponse> {
  const { fullPage, format, quality, saveTo } = (args ?? {}) as {
    fullPage?: boolean;
    format?: 'png' | 'jpeg';
    quality?: number;
    saveTo?: boolean | string;
  };

  const parsed = parseScreenshotOptions(format, quality);

  const { getFirefox } = await import('../index.js');
  const firefox = await getFirefox();

  const base64Data = parsed.options
    ? await firefox.takeScreenshotPage(fullPage === true, parsed.options)
    : await firefox.takeScreenshotPage(fullPage === true);

  if (!base64Data || typeof base64Data !== 'string') {
    throw new Error('Invalid screenshot data');
  }

  if (saveTo) {
    return await saveScreenshot(base64Data, saveTo, parsed.format);
  }

  return imageResponse(base64Data, parsed.format);
});

export const handleScreenshotByUid = defineToolHandler(async function handleScreenshotByUid(
  args: unknown
): Promise<McpToolResponse> {
  const { uid, format, quality, saveTo } = args as {
    uid: string;
    format?: 'png' | 'jpeg';
    quality?: number;
    saveTo?: boolean | string;
  };

  if (!uid || typeof uid !== 'string') {
    throw new Error('uid required');
  }

  const parsed = parseScreenshotOptions(format, quality);

  const { getFirefox } = await import('../index.js');
  const firefox = await getFirefox();

  try {
    const base64Data = parsed.options
      ? await firefox.takeScreenshotByUid(uid, parsed.options)
      : await firefox.takeScreenshotByUid(uid);

    if (!base64Data || typeof base64Data !== 'string') {
      throw new Error('Invalid screenshot data');
    }

    if (saveTo) {
      return await saveScreenshot(base64Data, saveTo, parsed.format);
    }

    return imageResponse(base64Data, parsed.format);
  } catch (error) {
    throw handleUidError(error as Error, uid);
  }
});

export const module = defineModule({
  name: 'screenshot',
  description: 'Capture screenshots of the page or specific elements.',
  tools: [
    [screenshotPageTool, handleScreenshotPage],
    [screenshotByUidTool, handleScreenshotByUid],
  ],
});
