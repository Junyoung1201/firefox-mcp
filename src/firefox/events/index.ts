/**
 * Event handling modules (console, network, downloads, dialogs) with lifecycle hooks
 */

export { ConsoleEvents, type ConsoleEventsOptions } from './console.js';
export { NetworkEvents, type NetworkEventsOptions } from './network.js';
export { DebuggingEvents } from './debugging.js';
export { DownloadEvents } from './downloads.js';
export { DialogEvents, type ActiveDialogInfo, type ClosedDialogInfo } from './dialogs.js';
