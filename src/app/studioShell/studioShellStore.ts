import { getUiLocale, tUi } from '../../i18n/uiLanguage';
import { useSyncExternalStore } from 'react';
import { setWorkspaceSurface } from '../workspaceBrowser/workspaceSurfaceStore';
import { createStudioWorkspaceWithCanvas } from './studioProjectTreeStore';

export type StudioView = 'home' | 'projects' | 'canvas' | 'toolbox' | 'generation' | 'detail-workflow' | 'materials' | 'photocraft' | 'workspace' | 'bots' | 'plugins' | 'connectors' | 'inspiration' | 'profile' | 'memory';

export type StudioIntent =
    | { type: 'none' }
    | { type: 'open-project'; id: string; name?: string; prompt?: string; fromCloud?: boolean }
    | { type: 'new-canvas' }
    | { type: 'agent-prompt'; text: string };

const VIEW_KEY = 'qiaodoumayi_studio_view';
const COLLAPSE_KEY = 'qiaodoumayi_studio_sidebar_collapsed';
const HIDDEN_KEY = 'qiaodoumayi_studio_sidebar_hidden';
const WIDTH_KEY = 'qiaodoumayi_studio_sidebar_w';
const WIDTH_MIGRATION_KEY = 'qiaodoumayi_studio_sidebar_w_v5';
const LEGACY_SIDEBAR_WIDTHS = new Set([248, 240, 216, 208, 226]);

export const STUDIO_SIDEBAR_W_MIN = 200;
export const STUDIO_SIDEBAR_W_MAX = 440;
export const STUDIO_SIDEBAR_W_DEFAULT = 238;
export const STUDIO_MAIN_MIN_W = 320;

type Listener = () => void;

function readView(): StudioView {
    try {
        const raw = sessionStorage.getItem(VIEW_KEY);
        if (raw === 'home' || raw === 'projects' || raw === 'canvas' || raw === 'toolbox' || raw === 'generation' || raw === 'detail-workflow' || raw === 'materials' || raw === 'photocraft' || raw === 'workspace' || raw === 'bots' || raw === 'plugins' || raw === 'connectors' || raw === 'inspiration' || raw === 'profile' || raw === 'memory') return raw;
    } catch {
        /* ignore */
    }
    return 'home';
}

function readCollapsed(): boolean {
    try {
        return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
        return false;
    }
}

function readHidden(): boolean {
    try {
        return localStorage.getItem(HIDDEN_KEY) === '1';
    } catch {
        return false;
    }
}

export function clampStudioSidebarWidth(
    next: number,
    viewportWidth = typeof window === 'undefined' ? 1280 : window.innerWidth,
): number {
    if (!Number.isFinite(next)) return STUDIO_SIDEBAR_W_DEFAULT;
    const max = Math.min(
        STUDIO_SIDEBAR_W_MAX,
        Math.max(STUDIO_SIDEBAR_W_MIN, viewportWidth - STUDIO_MAIN_MIN_W),
    );
    return Math.min(max, Math.max(STUDIO_SIDEBAR_W_MIN, Math.round(next)));
}

function readWidth(): number {
    try {
        const rawValue = localStorage.getItem(WIDTH_KEY);
        const migrated = localStorage.getItem(WIDTH_MIGRATION_KEY) === '1';
        if (!migrated) {
            localStorage.setItem(WIDTH_MIGRATION_KEY, '1');
            // 仅一次性迁移旧默认值（248/216/208/226）和旧最小宽度（240），保留用户手动拖过的其他宽度
            if (rawValue === null || rawValue === '' || LEGACY_SIDEBAR_WIDTHS.has(Number(rawValue))) {
                localStorage.setItem(WIDTH_KEY, String(STUDIO_SIDEBAR_W_DEFAULT));
                return STUDIO_SIDEBAR_W_DEFAULT;
            }
        }
        if (rawValue === null || rawValue === '') return STUDIO_SIDEBAR_W_DEFAULT;
        const raw = Number(rawValue);
        return clampStudioSidebarWidth(raw);
    } catch {
        return STUDIO_SIDEBAR_W_DEFAULT;
    }
}

let view: StudioView = typeof window === 'undefined' ? 'home' : readView();
let sidebarCollapsed = typeof window === 'undefined' ? false : readCollapsed();
let sidebarHidden = typeof window === 'undefined' ? false : readHidden();
let sidebarWidth = typeof window === 'undefined' ? STUDIO_SIDEBAR_W_DEFAULT : readWidth();
let activeCanvasId: string | null = null;
let homeLanding = true;
let browserReturn: 'home' | 'generation' | null = null;
let browserScope: string | null = null;
let browserUrl = '';
let browserReturnLanding = true;
let intent: StudioIntent = { type: 'none' };
type StudioShellSnapshot = { view: StudioView; sidebarCollapsed: boolean; sidebarHidden: boolean; sidebarWidth: number; activeCanvasId: string | null; homeLanding: boolean; browserScope: string | null; browserUrl: string };
let snapshot: StudioShellSnapshot = { view, sidebarCollapsed, sidebarHidden, sidebarWidth, activeCanvasId, homeLanding, browserScope, browserUrl };
const listeners = new Set<Listener>();

function refreshSnapshot(): void {
    snapshot = { view, sidebarCollapsed, sidebarHidden, sidebarWidth, activeCanvasId, homeLanding, browserScope, browserUrl };
}

function emit(): void {
    refreshSnapshot();
    listeners.forEach((listener) => listener());
}

function persistView(next: StudioView): void {
    try {
        sessionStorage.setItem(VIEW_KEY, next);
    } catch {
        /* ignore */
    }
}

function persistCollapsed(next: boolean): void {
    try {
        localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0');
    } catch {
        /* ignore */
    }
}

function persistHidden(next: boolean): void {
    try {
        localStorage.setItem(HIDDEN_KEY, next ? '1' : '0');
    } catch {
        /* ignore */
    }
}

function persistWidth(next: number): void {
    try {
        localStorage.setItem(WIDTH_KEY, String(next));
    } catch {
        /* ignore */
    }
}

function syncDocument(nextView: StudioView, nextCollapsed: boolean, nextWidth: number): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.dataset.studioShell = 'true';
    root.dataset.studioView = nextView;
    root.dataset.studioSidebar = sidebarHidden ? 'hidden' : nextCollapsed ? 'collapsed' : 'expanded';
    root.style.setProperty('--studio-sidebar-w', `${nextWidth}px`);
}

export function subscribeStudioShell(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export function getStudioView(): StudioView {
    return view;
}

export function getStudioSidebarCollapsed(): boolean {
    return sidebarCollapsed;
}

export function getStudioSidebarHidden(): boolean {
    return sidebarHidden;
}

export function getStudioSidebarWidth(): number {
    return sidebarWidth;
}

export function getStudioActiveCanvasId(): string | null {
    return activeCanvasId;
}

export function setStudioActiveCanvasId(next: string | null): void {
    if (activeCanvasId === next) return;
    activeCanvasId = next;
    browserScope = null;
    browserUrl = "";
    emit();
}

export function getStudioIntent(): StudioIntent {
    return intent;
}

export function isStudioShellActive(): boolean {
    return typeof document !== 'undefined' && document.documentElement.dataset.studioShell === 'true';
}

export function setStudioView(next: StudioView): void {
    if (view === next) return;
    view = next;
    persistView(next);
    persistCollapsed(sidebarCollapsed);
    persistHidden(sidebarHidden);
    persistWidth(sidebarWidth);
    syncDocument(view, sidebarCollapsed, sidebarWidth);
    emit();
}

export function setStudioSidebarCollapsed(next: boolean): void {
    const nextHidden = next ? sidebarHidden : false;
    if (sidebarCollapsed === next && sidebarHidden === nextHidden) return;
    sidebarCollapsed = next;
    sidebarHidden = nextHidden;
    persistCollapsed(next);
    persistHidden(nextHidden);
    syncDocument(view, sidebarCollapsed, sidebarWidth);
    emit();
}

export function setStudioSidebarHidden(next: boolean): void {
    const nextCollapsed = next ? true : sidebarCollapsed;
    if (sidebarHidden === next && sidebarCollapsed === nextCollapsed) return;
    sidebarHidden = next;
    sidebarCollapsed = nextCollapsed;
    persistHidden(next);
    persistCollapsed(nextCollapsed);
    syncDocument(view, sidebarCollapsed, sidebarWidth);
    emit();
}

/** 图标条 → 宽侧栏 → 完全收起 → 回到图标条。完全收起后先回到图标条，再点一次才是宽侧栏。 */
export function foldStudioSidebar(): void {
    if (sidebarHidden) {
        setStudioSidebarHidden(false);
        return;
    }
    if (sidebarCollapsed) {
        setStudioSidebarCollapsed(false);
        return;
    }
    setStudioSidebarHidden(true);
}

export function setStudioSidebarWidth(next: number): void {
    const width = clampStudioSidebarWidth(next);
    if (width === sidebarWidth) return;
    sidebarWidth = width;
    persistWidth(width);
    syncDocument(view, sidebarCollapsed, sidebarWidth);
    emit();
}

export function toggleStudioSidebar(): void {
    setStudioSidebarCollapsed(!sidebarCollapsed);
}

export function requestStudioIntent(next: StudioIntent): void {
    intent = next;
    if (next.type !== 'none' && view !== 'canvas') {
        setStudioView('canvas');
        return;
    }
    emit();
}

export function consumeStudioIntent(): StudioIntent {
    const current = intent;
    if (current.type === 'none') return current;
    intent = { type: 'none' };
    emit();
    return current;
}

export function goStudioHome(landing = true): void {
    browserReturn = null;
    const landingChanged = homeLanding !== landing;
    homeLanding = landing;
    if (view !== 'home') setStudioView('home');
    else if (landingChanged) emit();
}

export function goStudioProjects(): void {
    setStudioView('projects');
}

export function goStudioCanvas(): void {
    browserReturn = null;
    browserScope = null;
    browserUrl = "";
    setWorkspaceSurface('canvas');
    setStudioView('canvas');
}

export function goStudioToolbox(): void {
    browserReturn = null;
    setStudioView('toolbox');
}

export function goStudioInspiration(): void {
    browserReturn = null;
    setStudioView('inspiration');
}

/** 从其他工作区进入浏览器后，点左侧图标回到进入前的页面。 */
export function openStudioBrowserFrom(origin: 'home' | 'generation', url = '', scope?: string): void {
    browserReturn = origin;
    browserScope = scope || (origin === 'home' ? 'studio-home:unassigned' : `canvas:${activeCanvasId || 'unassigned'}`);
    browserUrl = url;
    if (origin === 'home') browserReturnLanding = homeLanding;
    setWorkspaceSurface('browser');
    if (view !== 'canvas') setStudioView('canvas');
}

export function openStudioBrowserFromHome(): void {
    openStudioBrowserFrom('home');
}

export function openStudioBrowserFromGeneration(): void {
    openStudioBrowserFrom('generation');
}

export function studioBrowserReturnsHome(): boolean {
    return browserReturn === 'home';
}

export function studioBrowserHasReturn(): boolean {
    return browserReturn !== null;
}

export function studioBrowserReturnTitle(): string | null {
    if (browserReturn === 'home') return '回到对话';
    if (browserReturn === 'generation') return '回到言绘';
    return null;
}

export function returnStudioOriginFromBrowser(): void {
    const target = browserReturn;
    const landing = browserReturnLanding;
    browserReturn = null;
    setWorkspaceSurface('canvas');
    if (target === 'generation') {
        setStudioView('generation');
        return;
    }
    if (target === 'home') goStudioHome(landing);
}

export function returnStudioConversationFromBrowser(): void {
    returnStudioOriginFromBrowser();
}

export function openStudioProject(id: string, name?: string, prompt?: string): void {
    browserReturn = null;
    const alreadyLive = activeCanvasId === id;
    setStudioActiveCanvasId(id);
    setWorkspaceSurface('canvas');
    if (alreadyLive) {
        if (prompt?.trim()) requestStudioIntent({ type: 'agent-prompt', text: prompt.trim() });
        else goStudioCanvas();
        return;
    }
    requestStudioIntent({ type: 'open-project', id, name, prompt });
}

/** Queue a cloud open without leaving the project library. The canvas is shown only after the download finishes. */
export function openStudioCloudProject(id: string, name?: string): void {
    browserReturn = null;
    intent = { type: 'open-project', id, name, fromCloud: true };
    emit();
}

export function createStudioCanvas(): Promise<void> {
    return createStudioWorkspaceWithCanvas()
        .then(created => { openStudioProject(created.canvasId, created.canvasName); })
        .catch(() => {
            setStudioActiveCanvasId(null);
            setWorkspaceSurface('canvas');
            requestStudioIntent({ type: 'new-canvas' });
        });
}

export function submitStudioHomePrompt(text: string): void {
    const trimmed = text.trim();
    if (!trimmed) {
        goStudioCanvas();
        return;
    }
    requestStudioIntent({ type: 'agent-prompt', text: trimmed });
}

export function markStudioShellMounted(): void {
    syncDocument(view, sidebarCollapsed, sidebarWidth);
}

const SERVER_SNAPSHOT = {
    view: 'home' as const,
    sidebarCollapsed: false,
    sidebarHidden: false,
    sidebarWidth: STUDIO_SIDEBAR_W_DEFAULT,
    activeCanvasId: null as string | null,
    homeLanding: true,
    browserScope: null,
    browserUrl: '',
};

/** 只订阅单个字段：其他字段变化时不会触发重渲染（返回值需为原始类型）。 */
export function useStudioShellValue<K extends keyof StudioShellSnapshot>(key: K): StudioShellSnapshot[K] {
    return useSyncExternalStore(subscribeStudioShell, () => snapshot[key], () => SERVER_SNAPSHOT[key]);
}

export function useStudioShell(): { view: StudioView; sidebarCollapsed: boolean; sidebarHidden: boolean; sidebarWidth: number; activeCanvasId: string | null; homeLanding: boolean; browserScope: string | null; browserUrl: string } {
    return useSyncExternalStore(subscribeStudioShell, () => snapshot, () => SERVER_SNAPSHOT);
}

export function formatStudioProjectTime(ts: number, now = Date.now()): string {
    const delta = Math.max(0, now - ts);
    const minute = 60 * 1000;
    const hour = 60 * minute;
    const day = 24 * hour;
    if (delta < minute) return tUi('刚刚');
    if (delta < hour) return tUi('{0} 分钟前', Math.floor(delta / minute));
    if (delta < day) return tUi('{0} 小时前', Math.floor(delta / hour));
    if (delta < 7 * day) return tUi('{0} 天前', Math.floor(delta / day));
    return new Date(ts).toLocaleDateString(getUiLocale(), { month: '2-digit', day: '2-digit' });
}
