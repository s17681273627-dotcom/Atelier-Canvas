/**
 * Chat 侧栏开合状态（模块级 store）
 *
 * 目的：点击「AI对话」时不经由 App / useChat 的 useState，避免整棵画布树随开合重渲染；
 * 同时同步 DOM data / CSS 变量，让顶栏与画布让位不依赖 React 布局重算。
 * 关闭时仍走既有「只留会话索引」轻量逻辑，不常驻完整 messages。
 */
import { useSyncExternalStore } from 'react';
import { noteCanvasWindowResize } from './canvasWindowResize';

/** 侧栏默认宽度：底部工具栏单行排列（含模型/回读/模式/分组） */
export const CHAT_SIDEBAR_DEFAULT_WIDTH = 720;
/** 侧栏最小宽度：低于此值底部工具栏易被挤成两行 */
export const CHAT_SIDEBAR_MIN_WIDTH = 680;
/** 窄屏（如 1280×800）下为画布与顶栏保留足够宽度的动态上限 */
export function resolveEffectiveChatSidebarWidth(requestedWidth: number, viewportWidth?: number): number {
    if (viewportWidth == null || !Number.isFinite(viewportWidth) || viewportWidth >= 1520) {
        return requestedWidth;
    }
    return Math.min(requestedWidth, Math.max(380, Math.floor(viewportWidth * 0.45)));
}

type Listener = () => void;

/** 与 index.css 中 sketch-chat-sidebar-in 时长一致 */
export const CHAT_SIDEBAR_SLIDE_MS = 240;
let canvasYieldTimer: ReturnType<typeof setTimeout> | null = null;

let chatPanelOpen = false;
let chatSidebarWidthPx = CHAT_SIDEBAR_DEFAULT_WIDTH;
const listeners = new Set<Listener>();

function emit(): void {
    listeners.forEach((l) => l());
}

function subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

function readStoredChatWidth(): number {
    try {
        const w = localStorage.getItem('qiaodoumayi_chat_width');
        if (w != null) {
            const n = parseInt(w, 10);
            if (!Number.isNaN(n) && n >= 300 && n <= 1200) {
                return Math.max(n, CHAT_SIDEBAR_MIN_WIDTH);
            }
        }
    } catch {
        /* ignore */
    }
    return CHAT_SIDEBAR_DEFAULT_WIDTH;
}

chatSidebarWidthPx = readStoredChatWidth();

/** 同步侧栏让位：开合与宽度立刻写到 documentElement，不经 App re-render */
export function syncChatSidebarLayoutDom(open: boolean = chatPanelOpen, width: number = chatSidebarWidthPx): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    chatSidebarWidthPx = width;
    const effectiveWidth = resolveEffectiveChatSidebarWidth(
        width,
        typeof window !== 'undefined' ? window.innerWidth : undefined,
    );
    root.style.setProperty('--sketch-chat-sidebar-width', `${effectiveWidth}px`);
    if (open) {
        root.dataset.chatSidebarOpen = 'true';
        // 侧栏先整体滑入盖住画布右侧，动画结束后画布再让位，避免开合首帧画布跳宽
        if (root.dataset.chatCanvasYield !== 'true' && canvasYieldTimer == null) {
            canvasYieldTimer = setTimeout(() => {
                canvasYieldTimer = null;
                if (chatPanelOpen) {
                    noteCanvasWindowResize();
                    root.dataset.chatCanvasYield = 'true';
                }
            }, CHAT_SIDEBAR_SLIDE_MS);
        }
    } else {
        if (canvasYieldTimer != null) {
            clearTimeout(canvasYieldTimer);
            canvasYieldTimer = null;
        }
        delete root.dataset.chatSidebarOpen;
        delete root.dataset.chatCanvasYield;
    }
}

if (typeof window !== 'undefined') {
    window.addEventListener('resize', () => {
        if (chatPanelOpen) syncChatSidebarLayoutDom(true, chatSidebarWidthPx);
    });
}

export function getIsChatOpen(): boolean {
    return chatPanelOpen;
}

export function getChatSidebarWidthPx(): number {
    return resolveEffectiveChatSidebarWidth(
        chatSidebarWidthPx,
        typeof window !== 'undefined' ? window.innerWidth : undefined,
    );
}

export function setChatSidebarWidthPx(width: number): void {
    const next = Math.max(CHAT_SIDEBAR_MIN_WIDTH, Math.min(1200, width));
    if (next === chatSidebarWidthPx) {
        if (chatPanelOpen) syncChatSidebarLayoutDom(true, next);
        return;
    }
    chatSidebarWidthPx = next;
    // 拖拽侧栏宽度时画布每帧变宽，按窗口拉边处理：重铺连线/网格等尺寸安静后再做
    if (chatPanelOpen) noteCanvasWindowResize();
    syncChatSidebarLayoutDom(chatPanelOpen, next);
}

export function setIsChatOpen(next: boolean | ((prev: boolean) => boolean)): void {
    const value = typeof next === 'function' ? next(chatPanelOpen) : next;
    if (value === chatPanelOpen) return;
    chatPanelOpen = value;
    if (value) {
        // 打开即灌会话：给 MemoryMonitor 宽限，避免 Moderate 线误伤刚打开的面板
        void import('./panelHydrateGrace').then(({ markPanelHydrateGrace, PANEL_OPEN_GRACE_MS }) => {
            markPanelHydrateGrace(PANEL_OPEN_GRACE_MS);
        }).catch(() => {});
    } else {
        void import('./panelHydrateGrace').then(({ markPanelHydrateGrace, PANEL_CLOSE_GRACE_MS }) => {
            markPanelHydrateGrace(PANEL_CLOSE_GRACE_MS);
        }).catch(() => {});
    }
    // 画布让位会触发一串 ResizeObserver（画布 rect、连线背板、小地图）。
    // 标记为尺寸突发，把重铺推迟到侧栏入场动画之后，避免与开合同帧掉帧。
    noteCanvasWindowResize();
    // 先写 DOM，再 notify React：首帧侧栏壳 / 画布让位可与 paint 对齐
    syncChatSidebarLayoutDom(value, chatSidebarWidthPx);
    emit();
}

export function openChatPanel(): void {
    setIsChatOpen(true);
}

export function closeChatPanel(): void {
    setIsChatOpen(false);
}

export function toggleChatPanel(): void {
    setIsChatOpen((prev) => !prev);
}

export function subscribeIsChatOpen(listener: Listener): () => void {
    return subscribe(listener);
}

/** 仅订阅 Chat 开合；挂在 ChatPanelHost / LeftToolbar / TopNavbar 等轻量子树，勿在 App 根调用 */
export function useIsChatOpen(): boolean {
    return useSyncExternalStore(subscribe, getIsChatOpen, getIsChatOpen);
}

// 开合状态是模块级单例：热更新只替换本模块时，App 与 ChatPanelHost 会各拿一份实例，
// 出现「侧栏开着却关不掉」。本文件改动时直接整页刷新。
if (import.meta.hot) {
    import.meta.hot.accept(() => window.location.reload());
}
