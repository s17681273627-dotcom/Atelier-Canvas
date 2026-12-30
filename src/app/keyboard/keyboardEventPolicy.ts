/** Text editing owns its keys, including editable descendants in browser/WebView. */
export function isEditingShortcutTarget(target: EventTarget | null): boolean {
    if (!target || !('tagName' in target)) return false;
    const element = target as HTMLElement;
    return element.tagName === 'INPUT' || element.tagName === 'TEXTAREA' ||
        element.tagName === 'SELECT' || element.isContentEditable;
}

/** Cmd/Ctrl+Z undo, Cmd/Ctrl+Shift+Z or Cmd/Ctrl+Y redo. Inputs and already-handled keys pass through. */
export function readModZShortcut(event: KeyboardEvent): 'undo' | 'redo' | null {
    if (isEditingShortcutTarget(event.target)) return null;
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return null;
    if (event.defaultPrevented) return null;
    const key = event.key.toLowerCase();
    if (key === 'z') return event.shiftKey ? 'redo' : 'undo';
    if (key === 'y' && !event.shiftKey) return 'redo';
    return null;
}

export function consumeShortcut(event: KeyboardEvent) {
    event.preventDefault();
    event.stopPropagation();
}
