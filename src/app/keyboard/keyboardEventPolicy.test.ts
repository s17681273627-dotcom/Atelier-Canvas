import { describe, expect, it } from 'vitest';
import { readModZShortcut } from './keyboardEventPolicy';

function keyEvent(overrides: Partial<KeyboardEvent> & { key: string }): KeyboardEvent {
    return {
        ctrlKey: false,
        metaKey: false,
        shiftKey: false,
        altKey: false,
        defaultPrevented: false,
        target: { tagName: 'DIV', isContentEditable: false } as unknown as EventTarget,
        ...overrides,
    } as KeyboardEvent;
}

describe('readModZShortcut', () => {
    it('supports Ctrl/Cmd+Z for undo and Shift+Z / Ctrl+Y for redo', () => {
        expect(readModZShortcut(keyEvent({ ctrlKey: true, key: 'z' }))).toBe('undo');
        expect(readModZShortcut(keyEvent({ metaKey: true, key: 'Z' }))).toBe('undo');
        expect(readModZShortcut(keyEvent({ ctrlKey: true, shiftKey: true, key: 'z' }))).toBe('redo');
        expect(readModZShortcut(keyEvent({ metaKey: true, shiftKey: true, key: 'Z' }))).toBe('redo');
        expect(readModZShortcut(keyEvent({ ctrlKey: true, key: 'y' }))).toBe('redo');
        expect(readModZShortcut(keyEvent({ metaKey: true, key: 'Y' }))).toBe('redo');
        expect(readModZShortcut(keyEvent({ ctrlKey: true, shiftKey: true, key: 'y' }))).toBeNull();
        expect(readModZShortcut(keyEvent({ ctrlKey: true, altKey: true, key: 'y' }))).toBeNull();
    });

    it('passes through editing targets and already-handled events', () => {
        expect(readModZShortcut(keyEvent({ ctrlKey: true, key: 'y', defaultPrevented: true }))).toBeNull();
        expect(readModZShortcut(keyEvent({
            ctrlKey: true,
            key: 'y',
            target: { tagName: 'INPUT', isContentEditable: false } as unknown as EventTarget,
        }))).toBeNull();
        expect(readModZShortcut(keyEvent({
            ctrlKey: true,
            key: 'z',
            target: { tagName: 'TEXTAREA', isContentEditable: false } as unknown as EventTarget,
        }))).toBeNull();
    });
});
