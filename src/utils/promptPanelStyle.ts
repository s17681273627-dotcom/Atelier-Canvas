import { useSyncExternalStore } from 'react';

/**
 * 画布悬浮提示词面板的视觉风格预设：
 * - default：现有默认样式（不挂载 data-prompt-panel-style，零覆写）
 * - glass：浮光微玻（沿用面板底色并做微磨砂通透与顶部发丝高光、弹层去凹槽）
 * - linear：瑞士极简（二段式精密底槽、紧凑参数弹层）
 * - split：双岛悬浮（纯输入轻卡与下方独立全圆角胶囊操控坞微分离）
 * - zen：无界聚光（常态轻隐融于画布、悬停/聚焦渐进显露次级控件）
 */
export const PROMPT_PANEL_STYLES = ['default', 'glass', 'linear', 'split', 'zen'] as const;

export type PromptPanelStyle = (typeof PROMPT_PANEL_STYLES)[number];

export const PROMPT_PANEL_STYLE_OPTIONS: readonly { id: PromptPanelStyle; label: string }[] = [
    { id: 'default', label: '默认' },
    { id: 'glass', label: '浮光微玻' },
    { id: 'linear', label: '瑞士极简' },
    { id: 'split', label: '双岛悬浮' },
    { id: 'zen', label: '无界聚光' },
];

const STORAGE_KEY = 'qiaodoumayi_prompt_panel_style';
const VALID_STYLES = new Set<string>(PROMPT_PANEL_STYLES);

export function parsePromptPanelStyle(raw: unknown): PromptPanelStyle {
    return typeof raw === 'string' && VALID_STYLES.has(raw) ? (raw as PromptPanelStyle) : 'default';
}

function readStoredPromptPanelStyle(): PromptPanelStyle {
    try {
        return parsePromptPanelStyle(localStorage.getItem(STORAGE_KEY));
    } catch {
        return 'default';
    }
}

export function applyPromptPanelStyleToDom(style: PromptPanelStyle): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (!root?.dataset) return;
    if (style === 'default') {
        delete root.dataset.promptPanelStyle;
    } else {
        root.dataset.promptPanelStyle = style;
    }
}

let promptPanelStyle: PromptPanelStyle = readStoredPromptPanelStyle();
applyPromptPanelStyleToDom(promptPanelStyle);

const listeners = new Set<() => void>();

export function getPromptPanelStyle(): PromptPanelStyle {
    return promptPanelStyle;
}

export function setPromptPanelStyle(next: PromptPanelStyle): void {
    const parsed = parsePromptPanelStyle(next);
    if (parsed === promptPanelStyle) {
        applyPromptPanelStyleToDom(parsed);
        return;
    }
    promptPanelStyle = parsed;
    applyPromptPanelStyleToDom(parsed);
    try {
        localStorage.setItem(STORAGE_KEY, parsed);
    } catch {
        /* 这一会话里的内存选择仍然生效 */
    }
    listeners.forEach((listener) => listener());
}

/** 磁盘 localStorage 镜像灌入后同步内存与 html dataset，避免首屏回退默认态 */
export function hydratePromptPanelStyleFromStorage(): PromptPanelStyle {
    const stored = readStoredPromptPanelStyle();
    const changed = stored !== promptPanelStyle;
    promptPanelStyle = stored;
    applyPromptPanelStyleToDom(stored);
    if (changed) {
        listeners.forEach((listener) => listener());
    }
    return stored;
}

export function usePromptPanelStyle(): PromptPanelStyle {
    return useSyncExternalStore(
        (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        getPromptPanelStyle,
        () => 'default',
    );
}
