/**
 * Dialog (user prompt) event tracking over WebDriver BiDi.
 * Tracks alert / confirm / prompt / beforeunload dialogs opened and closed
 * across browsing contexts so AI and user can co-browse cleanly.
 */

import type { BrowsingContext } from 'webdriver-bidi-protocol';
import type { BiDiFacade } from '../bidi.js';
import { logDebug } from '../../utils/logger.js';

const MAX_HISTORY = 20;

export interface ActiveDialogInfo {
  context: BrowsingContext.BrowsingContext;
  type: BrowsingContext.UserPromptType;
  message: string;
  defaultValue?: string;
  handler: string;
  timestamp: number;
}

export interface ClosedDialogInfo {
  context: BrowsingContext.BrowsingContext;
  type: BrowsingContext.UserPromptType;
  message?: string;
  accepted: boolean;
  userText?: string;
  timestamp: number;
}

export class DialogEvents {
  private activeDialogs = new Map<string, ActiveDialogInfo>();
  private history: ClosedDialogInfo[] = [];
  private subscribed = false;

  constructor(private bidi: BiDiFacade) {}

  async subscribe(): Promise<void> {
    if (this.subscribed) {
      return;
    }

    await this.bidi.subscribe([
      'browsingContext.userPromptOpened',
      'browsingContext.userPromptClosed',
    ]);

    this.bidi.on('browsingContext.userPromptOpened', (p) => {
      const info: ActiveDialogInfo = {
        context: p.context,
        type: p.type,
        message: p.message,
        handler: p.handler,
        timestamp: Date.now(),
        ...(p.defaultValue !== undefined ? { defaultValue: p.defaultValue } : {}),
      };
      this.activeDialogs.set(p.context, info);
      logDebug(`Dialog opened (${p.type}) in ${p.context}: ${p.message}`);
    });

    this.bidi.on('browsingContext.userPromptClosed', (p) => {
      const prev = this.activeDialogs.get(p.context);
      this.activeDialogs.delete(p.context);

      const closed: ClosedDialogInfo = {
        context: p.context,
        type: p.type,
        accepted: p.accepted,
        timestamp: Date.now(),
        ...(prev?.message !== undefined ? { message: prev.message } : {}),
        ...(p.userText !== undefined ? { userText: p.userText } : {}),
      };
      this.history.push(closed);
      if (this.history.length > MAX_HISTORY) {
        this.history.shift();
      }
      logDebug(`Dialog closed (${p.type}, accepted=${p.accepted}) in ${p.context}`);
    });

    this.subscribed = true;
    logDebug('Dialog listener ready');
  }

  /**
   * Return the active dialog for the given context, or any active dialog if none
   * matches that specific context (e.g., dialog opened in a child iframe/popup).
   */
  getActiveDialog(context?: string): ActiveDialogInfo | null {
    if (context) {
      const exact = this.activeDialogs.get(context);
      if (exact) {
        return exact;
      }
    }
    const first = this.activeDialogs.values().next();
    return first.done ? null : first.value;
  }

  getAllActiveDialogs(): ActiveDialogInfo[] {
    return Array.from(this.activeDialogs.values());
  }

  getRecentClosedDialogs(): ClosedDialogInfo[] {
    return [...this.history];
  }

  markClosed(context?: string): void {
    if (context) {
      this.activeDialogs.delete(context);
    } else {
      this.activeDialogs.clear();
    }
  }
}
