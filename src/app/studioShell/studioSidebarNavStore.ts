import { useSyncExternalStore } from 'react';
import type { StudioView } from './studioShellStore';

export type StudioNavId =
    | 'home'
    | 'projects'
    | 'canvas'
    | 'generation'
    | 'detail-workflow'
    | 'toolbox'
    | 'bots'
    | 'photocraft'
    | 'workspace'
    | 'materials';

export type StudioNavGroup = 'core' | 'tools';

export interface StudioNavItemMeta {
    id: StudioNavId;
    label: string;
    group: StudioNavGroup;
    desc: string;
}

export const STUDIO_SIDEBAR_NAV_KEY = 'qiaodoumayi_studio_sidebar_nav';
export const STUDIO_SIDEBAR_NAV_CUSTOMIZE_EVENT = 'studio-sidebar-nav-customize';

export const STUDIO_NAV_ITEMS: readonly StudioNavItemMeta[] = [
    { id: 'home', label: '开始创作', group: 'core', desc: '对话与灵感入口' },
    { id: 'projects', label: '项目库', group: 'core', desc: '全部项目与画布' },
    { id: 'canvas', label: '画布', group: 'core', desc: '节点式创作画布' },
    { id: 'generation', label: '言绘', group: 'tools', desc: '图片、视频与音频' },
    { id: 'detail-workflow', label: '详情页大师', group: 'tools', desc: '表格拆屏、设定卡锁机与整套出图' },
    { id: 'toolbox', label: '工具', group: 'tools', desc: '插件、连接器与灵感' },
    { id: 'bots', label: 'Bot', group: 'tools', desc: '助手与群聊工作流' },
    { id: 'photocraft', label: '图片编辑', group: 'tools', desc: '图层与修图工作台' },
    { id: 'workspace', label: '创作台', group: 'tools', desc: '围绕资产协作创作' },
    { id: 'materials', label: '素材管理', group: 'tools', desc: '整理与备份素材' },
] as const;

export const STUDIO_NAV_META_BY_ID: Record<StudioNavId, StudioNavItemMeta> = Object.fromEntries(
    STUDIO_NAV_ITEMS.map((item) => [item.id, item]),
) as Record<StudioNavId, StudioNavItemMeta>;

export const DEFAULT_STUDIO_NAV_ORDER: readonly StudioNavId[] = STUDIO_NAV_ITEMS.map((item) => item.id);

/** 精简模式默认保留的核心入口与高频工具 */
export const MINIMAL_STUDIO_NAV_HIDDEN: readonly StudioNavId[] = [
    'generation',
    'bots',
    'photocraft',
    'workspace',
];

export type StudioSidebarNavPrefs = {
    order: StudioNavId[];
    hidden: StudioNavId[];
    toolsCollapsed: boolean;
};

export const DEFAULT_STUDIO_SIDEBAR_NAV: StudioSidebarNavPrefs = {
    order: [...DEFAULT_STUDIO_NAV_ORDER],
    hidden: [],
    toolsCollapsed: false,
};

const VALID_IDS = new Set<string>(DEFAULT_STUDIO_NAV_ORDER);
const isNavId = (value: unknown): value is StudioNavId => typeof value === 'string' && VALID_IDS.has(value);

export function reconcileStudioNavOrder(raw: unknown): StudioNavId[] {
    const picked: StudioNavId[] = [];
    const seen = new Set<StudioNavId>();
    if (Array.isArray(raw)) {
        for (const item of raw) {
            if (isNavId(item) && !seen.has(item)) {
                seen.add(item);
                picked.push(item);
            }
        }
    }
    for (const id of DEFAULT_STUDIO_NAV_ORDER) {
        if (!seen.has(id)) {
            seen.add(id);
            picked.push(id);
        }
    }
    return picked;
}

export function sanitizeStudioNavHidden(raw: unknown, order: readonly StudioNavId[]): StudioNavId[] {
    const hiddenSet = new Set<StudioNavId>();
    if (Array.isArray(raw)) {
        for (const item of raw) {
            if (isNavId(item)) hiddenSet.add(item);
        }
    }
    // 至少保留一个可见入口，避免导航栏完全空白
    if (hiddenSet.size >= order.length) {
        const keep = order[0] ?? 'home';
        hiddenSet.delete(keep);
    }
    return [...hiddenSet];
}

export function parseStudioSidebarNav(raw: unknown): StudioSidebarNavPrefs {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return {
            order: [...DEFAULT_STUDIO_NAV_ORDER],
            hidden: [],
            toolsCollapsed: false,
        };
    }
    const record = raw as { order?: unknown; hidden?: unknown; toolsCollapsed?: unknown };
    const order = reconcileStudioNavOrder(record.order);
    return {
        order,
        hidden: sanitizeStudioNavHidden(record.hidden, order),
        toolsCollapsed: Boolean(record.toolsCollapsed),
    };
}

function readPrefs(): StudioSidebarNavPrefs {
    try {
        const raw = localStorage.getItem(STUDIO_SIDEBAR_NAV_KEY);
        if (!raw) return DEFAULT_STUDIO_SIDEBAR_NAV;
        return parseStudioSidebarNav(JSON.parse(raw));
    } catch {
        return DEFAULT_STUDIO_SIDEBAR_NAV;
    }
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
    return a.length === b.length && a.every((item, index) => item === b[index]);
}

function isSamePrefs(a: StudioSidebarNavPrefs, b: StudioSidebarNavPrefs): boolean {
    return a.toolsCollapsed === b.toolsCollapsed
        && sameList(a.order, b.order)
        && sameList(a.hidden, b.hidden);
}

let prefs: StudioSidebarNavPrefs = typeof window === 'undefined' ? DEFAULT_STUDIO_SIDEBAR_NAV : readPrefs();
const listeners = new Set<() => void>();

function emit(): void {
    listeners.forEach((listener) => listener());
}

function persist(next: StudioSidebarNavPrefs): void {
    try {
        localStorage.setItem(STUDIO_SIDEBAR_NAV_KEY, JSON.stringify(next));
    } catch {
        /* ignore */
    }
}

function commit(next: StudioSidebarNavPrefs): void {
    if (isSamePrefs(prefs, next)) return;
    prefs = next;
    persist(prefs);
    emit();
}

if (typeof window !== 'undefined') {
    window.addEventListener('storage', (event) => {
        if (event.key === STUDIO_SIDEBAR_NAV_KEY || event.key === null) {
            const next = readPrefs();
            if (!isSamePrefs(prefs, next)) {
                prefs = next;
                emit();
            }
        }
    });
}

export function subscribeStudioSidebarNav(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export function getStudioSidebarNav(): StudioSidebarNavPrefs {
    return prefs;
}

export function useStudioSidebarNav(): StudioSidebarNavPrefs {
    return useSyncExternalStore(
        subscribeStudioSidebarNav,
        getStudioSidebarNav,
        () => DEFAULT_STUDIO_SIDEBAR_NAV,
    );
}

export function isStudioNavItemActive(id: StudioNavId, view: StudioView, homeLanding: boolean): boolean {
    if (id === 'home') return view === 'home' && homeLanding;
    if (id === 'toolbox') return view === 'toolbox' || view === 'plugins' || view === 'connectors' || view === 'inspiration';
    return view === id;
}

export function isStudioSidebarNavCustomized(current: StudioSidebarNavPrefs): boolean {
    return current.hidden.length > 0 || !sameList(current.order, DEFAULT_STUDIO_NAV_ORDER);
}

export function isStudioSidebarNavMinimal(current: StudioSidebarNavPrefs): boolean {
    const expected = new Set<StudioNavId>(MINIMAL_STUDIO_NAV_HIDDEN);
    return current.hidden.length === expected.size && current.hidden.every((id) => expected.has(id));
}

export function toggleStudioNavVisible(id: StudioNavId): void {
    const isHidden = prefs.hidden.includes(id);
    if (isHidden) {
        commit({ ...prefs, hidden: prefs.hidden.filter((item) => item !== id) });
        return;
    }
    const visibleCount = prefs.order.length - prefs.hidden.length;
    if (visibleCount <= 1) return;
    commit({ ...prefs, hidden: [...prefs.hidden, id] });
}

export function setStudioNavVisible(id: StudioNavId, visible: boolean): void {
    const currentlyVisible = !prefs.hidden.includes(id);
    if (currentlyVisible === visible) return;
    toggleStudioNavVisible(id);
}

export function setStudioNavToolsCollapsed(collapsed: boolean): void {
    if (prefs.toolsCollapsed === collapsed) return;
    commit({ ...prefs, toolsCollapsed: collapsed });
}

export function toggleStudioNavToolsCollapsed(): void {
    setStudioNavToolsCollapsed(!prefs.toolsCollapsed);
}

export function moveStudioNavItem(id: StudioNavId, direction: -1 | 1): void {
    const group = STUDIO_NAV_META_BY_ID[id].group;
    const groupIds = prefs.order.filter((item) => STUDIO_NAV_META_BY_ID[item].group === group);
    const index = groupIds.indexOf(id);
    const targetIndex = index + direction;
    if (index < 0 || targetIndex < 0 || targetIndex >= groupIds.length) return;
    const reorderedGroup = [...groupIds];
    [reorderedGroup[index], reorderedGroup[targetIndex]] = [reorderedGroup[targetIndex], reorderedGroup[index]];
    let cursor = 0;
    const nextOrder = prefs.order.map((item) =>
        STUDIO_NAV_META_BY_ID[item].group === group ? reorderedGroup[cursor++] : item,
    );
    commit({ ...prefs, order: nextOrder });
}

export function reorderStudioNavBefore(sourceId: StudioNavId, targetId: StudioNavId): void {
    if (sourceId === targetId) return;
    const sourceGroup = STUDIO_NAV_META_BY_ID[sourceId].group;
    const targetGroup = STUDIO_NAV_META_BY_ID[targetId].group;
    if (sourceGroup !== targetGroup) return;
    const groupIds = prefs.order.filter((item) => STUDIO_NAV_META_BY_ID[item].group === sourceGroup);
    const from = groupIds.indexOf(sourceId);
    const to = groupIds.indexOf(targetId);
    if (from < 0 || to < 0) return;
    const nextGroup = [...groupIds];
    nextGroup.splice(from, 1);
    nextGroup.splice(to, 0, sourceId);
    let cursor = 0;
    const nextOrder = prefs.order.map((item) =>
        STUDIO_NAV_META_BY_ID[item].group === sourceGroup ? nextGroup[cursor++] : item,
    );
    commit({ ...prefs, order: nextOrder });
}

export function applyStudioNavPreset(preset: 'all' | 'minimal' | 'reset'): void {
    if (preset === 'all') {
        commit({ ...prefs, hidden: [], toolsCollapsed: false });
        return;
    }
    if (preset === 'minimal') {
        commit({ ...prefs, hidden: [...MINIMAL_STUDIO_NAV_HIDDEN], toolsCollapsed: false });
        return;
    }
    commit({
        order: [...DEFAULT_STUDIO_NAV_ORDER],
        hidden: [],
        toolsCollapsed: false,
    });
}

export function splitStudioNavGroups(current: StudioSidebarNavPrefs): {
    core: StudioNavId[];
    tools: StudioNavId[];
    hiddenCore: StudioNavId[];
    hiddenTools: StudioNavId[];
    hiddenIds: StudioNavId[];
    visibleCore: StudioNavId[];
    visibleTools: StudioNavId[];
} {
    const hiddenSet = new Set<StudioNavId>(current.hidden);
    const core = current.order.filter((id) => STUDIO_NAV_META_BY_ID[id].group === 'core');
    const tools = current.order.filter((id) => STUDIO_NAV_META_BY_ID[id].group === 'tools');
    return {
        core,
        tools,
        hiddenCore: core.filter((id) => hiddenSet.has(id)),
        hiddenTools: tools.filter((id) => hiddenSet.has(id)),
        hiddenIds: current.order.filter((id) => hiddenSet.has(id)),
        visibleCore: core.filter((id) => !hiddenSet.has(id)),
        visibleTools: tools.filter((id) => !hiddenSet.has(id)),
    };
}

export function requestOpenStudioSidebarNavCustomizer(): void {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new Event(STUDIO_SIDEBAR_NAV_CUSTOMIZE_EVENT));
}
