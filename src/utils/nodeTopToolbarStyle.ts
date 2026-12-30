import { useSyncExternalStore } from 'react';

/**
 * 节点上方悬浮工具条与「更多工具」菜单的交互风格预设：
 * - default：现有默认样式与单列下拉（不挂载 data-node-top-toolbar-style，零覆写）
 * - quiet：浮光微囊（42px 瘦身微玻胶囊 + 双列紧凑网格，大幅减少挡图）
 * - linear：瑞士极简（40px 锐利圆角精密条 + 上方快搜双列命令面板，零遮挡图片）
 * - split：双岛分体（创作/资产分组留白 + 上方双行横展图标托盘，100% 不遮挡图片）
 * - morph：灵动微格（40px 纤细胶囊 + 紧凑 3 列图标微格展开，视觉扫描更快）
 */
export const NODE_TOP_TOOLBAR_STYLES = ['default', 'quiet', 'linear', 'split', 'morph'] as const;

export type NodeTopToolbarStyle = (typeof NODE_TOP_TOOLBAR_STYLES)[number];

export const NODE_TOP_TOOLBAR_STYLE_OPTIONS: readonly { id: NodeTopToolbarStyle; label: string }[] = [
    { id: 'default', label: '默认' },
    { id: 'quiet', label: '浮光微囊' },
    { id: 'linear', label: '瑞士极简' },
    { id: 'split', label: '双岛分体' },
    { id: 'morph', label: '灵动微格' },
];

const NODE_TOOLS_MENU_ATTRS = new Set<string>([
    'data-gen-media-tools-menu',
    'data-input-image-tools-menu',
    'data-image-result-tools-menu',
]);

export function isNodeTopToolbarToolsMenuAttr(attr: string | undefined): boolean {
    return typeof attr === 'string' && NODE_TOOLS_MENU_ATTRS.has(attr);
}

const STORAGE_KEY = 'qiaodoumayi_node_top_toolbar_style';
const VALID_STYLES = new Set<string>(NODE_TOP_TOOLBAR_STYLES);

export function parseNodeTopToolbarStyle(raw: unknown): NodeTopToolbarStyle {
    return typeof raw === 'string' && VALID_STYLES.has(raw)
        ? (raw as NodeTopToolbarStyle)
        : 'default';
}

function readStoredNodeTopToolbarStyle(): NodeTopToolbarStyle {
    try {
        return parseNodeTopToolbarStyle(localStorage.getItem(STORAGE_KEY));
    } catch {
        return 'default';
    }
}

export function applyNodeTopToolbarStyleToDom(style: NodeTopToolbarStyle): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (!root?.dataset) return;
    if (style === 'default') {
        delete root.dataset.nodeTopToolbarStyle;
    } else {
        root.dataset.nodeTopToolbarStyle = style;
    }
}

let nodeTopToolbarStyle: NodeTopToolbarStyle = readStoredNodeTopToolbarStyle();
applyNodeTopToolbarStyleToDom(nodeTopToolbarStyle);

const listeners = new Set<() => void>();

export function getNodeTopToolbarStyle(): NodeTopToolbarStyle {
    return nodeTopToolbarStyle;
}

export function setNodeTopToolbarStyle(next: NodeTopToolbarStyle): void {
    const parsed = parseNodeTopToolbarStyle(next);
    if (parsed === nodeTopToolbarStyle) {
        applyNodeTopToolbarStyleToDom(parsed);
        return;
    }
    nodeTopToolbarStyle = parsed;
    applyNodeTopToolbarStyleToDom(parsed);
    try {
        localStorage.setItem(STORAGE_KEY, parsed);
    } catch {
        /* 这一会话里的内存选择仍然生效 */
    }
    listeners.forEach((listener) => listener());
}

/** 磁盘 localStorage 镜像灌入后同步内存与 html dataset */
export function hydrateNodeTopToolbarStyleFromStorage(): NodeTopToolbarStyle {
    const stored = readStoredNodeTopToolbarStyle();
    const changed = stored !== nodeTopToolbarStyle;
    nodeTopToolbarStyle = stored;
    applyNodeTopToolbarStyleToDom(stored);
    if (changed) {
        listeners.forEach((listener) => listener());
    }
    return stored;
}

export function useNodeTopToolbarStyle(): NodeTopToolbarStyle {
    return useSyncExternalStore(
        (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        getNodeTopToolbarStyle,
        () => 'default',
    );
}
