import { useLayoutEffect, useMemo, useRef, type CSSProperties, type RefObject } from 'react';
import { getLatestCanvasView, subscribeCanvasView } from '../utils/canvasDragState';
import { useCompactGenViewportSizeTransitionArmed } from '../utils/canvasNodeViewportSizeTransition';
import { registerDenseOverviewPanelHost } from '../components/Canvas/denseOverviewLabelRegistry';

export type FloatingPromptPanelAlign = 'center' | 'end';

interface FloatingPromptPanelBoundaryOptions {
    hostRef: RefObject<HTMLElement>;
    open: boolean;
    zoom: number;
    remeasureKey?: string;
    /**
     * 空态比例改框期间冻结水平重测 / transform 改写，避免与节点壳过渡互相拉扯造成提示词抖动。
     */
    stabilizeNodeId?: string;
    /**
     * center：提示词相对节点水平居中。
     * end：提示词右缘贴齐节点右缘。
     */
    align?: FloatingPromptPanelAlign;
}

interface FloatingPromptPanelOffset {
    x: number;
    y: number;
    placement: 'bottom' | 'top' | 'viewport';
}

const INITIAL_OFFSET: FloatingPromptPanelOffset = { x: 0, y: 0, placement: 'bottom' };
const VIEWPORT_SIDE_GAP_PX = 16;
/** 提示词与节点底边的间距（世界坐标，随画布缩放） */
const ANCHOR_GAP_WORLD_PX = 18;

function nearlyEqual(a: FloatingPromptPanelOffset, b: FloatingPromptPanelOffset): boolean {
    return a.placement === b.placement && Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5;
}

/** @internal exported for unit tests */
export function buildFloatingPromptHostTransform(
    shiftScreenX: number,
    zoom: number,
    align: FloatingPromptPanelAlign = 'center',
): string {
    const safeZoom = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
    // 视口夹紧仍按屏幕像素测，再换算成世界位移；锚点间距用世界像素，面板随节点一起缩放。
    const horizontalOffsetWorld = Math.round(shiftScreenX / safeZoom);
    const origin = align === 'end' ? '-100%' : '-50%';
    return `translate(calc(${origin} + ${horizontalOffsetWorld}px), ${ANCHOR_GAP_WORLD_PX}px)`;
}

function applyFloatingPromptHostTransform(
    host: HTMLElement | null | undefined,
    shiftScreenX: number,
    zoom: number,
    align: FloatingPromptPanelAlign = 'center',
): void {
    if (!host) return;
    const nextTransform = buildFloatingPromptHostTransform(shiftScreenX, zoom, align);
    if (host.style.transform === nextTransform) {
        return;
    }
    // 只改 transform。不要写 transition:none —— 那会盖掉宿主 opacity/translate 的拖动淡入淡出。
    host.style.transform = nextTransform;
}

/**
 * Keeps a canvas-attached prompt panel horizontally inside the visible window.
 * During compact viewport size transition, remeasure is frozen so the prompt
 * does not fight the node shell animation.
 */
export function useFloatingPromptPanelBoundary({
    hostRef,
    open,
    zoom,
    remeasureKey = '',
    stabilizeNodeId = '',
    align = 'center',
}: FloatingPromptPanelBoundaryOptions) {
    // 位移由本 hook 直写 DOM；消费者只读取固定的 bottom placement。
    // 边界测量不再反过来重渲染整个节点编辑器。
    const offsetRef = useRef<FloatingPromptPanelOffset>(INITIAL_OFFSET);
    const viewportTransitionArmedRaw = useCompactGenViewportSizeTransitionArmed(
        stabilizeNodeId || '__no_stabilize__',
    );
    const viewportTransitionArmed = Boolean(stabilizeNodeId) && viewportTransitionArmedRaw;
    const freezeRemeasureRef = useRef(false);
    freezeRemeasureRef.current = viewportTransitionArmed;

    useLayoutEffect(() => {
        if (!open) {
            if (!nearlyEqual(offsetRef.current, INITIAL_OFFSET)) {
                offsetRef.current = INITIAL_OFFSET;
            }
            return;
        }

        const host = hostRef.current;
        if (!host) return;
        // 同步登记到远景标签层，确保提示词打开/改尺寸/关闭时立即更新遮挡挖空。
        const unregisterDenseLabelHost = registerDenseOverviewPanelHost(host);

        let frame = 0;
        const safeZoom = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;

        const measure = () => {
            frame = 0;
            if (freezeRemeasureRef.current) return;
            const panel = host.firstElementChild instanceof HTMLElement ? host.firstElementChild : host;
            const measured = panel.getBoundingClientRect();
            if (measured.width <= 1 || measured.height <= 1) return;

            const current = offsetRef.current;
            const currentScreenX = current.x;
            const base = {
                left: measured.left - currentScreenX,
                right: measured.right - currentScreenX,
                width: measured.width,
            };

            const viewportWidth = window.innerWidth;
            const container = host.closest('.app-canvas-viewport, #canvas-bg') as HTMLElement | null;
            const containerRect = container?.getBoundingClientRect();
            const toolbarEl = document.querySelector('.left-toolbar-dock-side') as HTMLElement | null;
            const toolbarRect = toolbarEl?.getBoundingClientRect();
            const minLeft = containerRect ? containerRect.left + VIEWPORT_SIDE_GAP_PX : VIEWPORT_SIDE_GAP_PX;
            const maxRight = containerRect ? containerRect.right - VIEWPORT_SIDE_GAP_PX : viewportWidth - VIEWPORT_SIDE_GAP_PX;
            const toolbarRight = toolbarRect && toolbarRect.width > 1 && toolbarRect.right < maxRight - 240
                ? toolbarRect.right + 12
                : minLeft;
            const safeLeft = Math.max(minLeft, toolbarRight);
            const safeRight = maxRight;

            let shiftScreenX = 0;

            const usableWidth = Math.max(0, safeRight - safeLeft);
            if (base.width > usableWidth) {
                shiftScreenX = safeLeft - base.left;
            } else if (base.left < safeLeft) {
                shiftScreenX = safeLeft - base.left;
            } else if (base.right > safeRight) {
                shiftScreenX = safeRight - base.right;
            }

            // Avoid colliding with the bottom-left minimap / viewport dock so clicks on model dropdowns aren't swallowed.
            const bottomLeftDock = document.querySelector('[data-canvas-bottom-left-dock="true"]') as HTMLElement | null;
            if (bottomLeftDock) {
                const dockRect = bottomLeftDock.getBoundingClientRect();
                const verticalOverlap =
                    dockRect.width > 1 &&
                    dockRect.height > 1 &&
                    measured.bottom > dockRect.top - 8 &&
                    measured.top < dockRect.bottom + 8;
                const shiftedLeft = base.left + shiftScreenX;
                const minDockClearLeft = dockRect.right + 12;
                if (verticalOverlap && shiftedLeft < minDockClearLeft && minDockClearLeft + base.width <= safeRight) {
                    shiftScreenX = minDockClearLeft - base.left;
                }
            }

            const next: FloatingPromptPanelOffset = {
                x: Math.round(shiftScreenX),
                y: 0,
                placement: 'bottom',
            };
            applyFloatingPromptHostTransform(host, next.x, getLatestCanvasView().zoom, align);
            if (nearlyEqual(current, next)) return;
            offsetRef.current = next;
        };

        const scheduleMeasure = () => {
            if (freezeRemeasureRef.current) return;
            if (frame) cancelAnimationFrame(frame);
            frame = requestAnimationFrame(measure);
        };

        if (!freezeRemeasureRef.current) {
            applyFloatingPromptHostTransform(host, offsetRef.current.x, safeZoom, align);
            // 【起手优化】首帧不同步 getBoundingClientRect（强制 layout）：面板先按当前偏移渲染，
            // 测量/视口对齐放到下一帧 rAF（scheduleMeasure），打开提示词首帧不再卡顿。
            scheduleMeasure();
        }
        const observedWidths = new WeakMap<Element, number>();
        const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver((entries) => {
            if (freezeRemeasureRef.current) return;
            // 展开/收起只改高度：水平边界不变，跳过测量以免每帧强制 layout 掉帧
            let widthChanged = false;
            for (const entry of entries) {
                const nextWidth = entry.contentRect.width;
                const previousWidth = observedWidths.get(entry.target);
                if (previousWidth === undefined || Math.abs(nextWidth - previousWidth) >= 0.5) {
                    observedWidths.set(entry.target, nextWidth);
                    widthChanged = true;
                }
            }
            if (!widthChanged) return;
            scheduleMeasure();
        }) : null;
        resizeObserver?.observe(host);
        if (host.firstElementChild instanceof HTMLElement) {
            resizeObserver?.observe(host.firstElementChild);
        }
        window.addEventListener('resize', scheduleMeasure);
        const unsubView = subscribeCanvasView((view) => {
            if (freezeRemeasureRef.current) return;
            applyFloatingPromptHostTransform(host, offsetRef.current.x, view.zoom, align);
        });

        return () => {
            unregisterDenseLabelHost();
            if (frame) cancelAnimationFrame(frame);
            resizeObserver?.disconnect();
            window.removeEventListener('resize', scheduleMeasure);
            unsubView();
        };
    }, [align, hostRef, open, remeasureKey, zoom]);

    // 过渡结束后补一次边界对齐
    useLayoutEffect(() => {
        if (!open || !stabilizeNodeId || viewportTransitionArmed) return;
        const host = hostRef.current;
        if (!host) return;
        applyFloatingPromptHostTransform(host, offsetRef.current.x, getLatestCanvasView().zoom, align);
    }, [align, hostRef, open, stabilizeNodeId, viewportTransitionArmed]);

    const style = useMemo((): CSSProperties => ({}), []);

    return { offset: offsetRef.current, style };
}
