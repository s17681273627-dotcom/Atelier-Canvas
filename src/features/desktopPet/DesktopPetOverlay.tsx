import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { openDesktopPetChat, closeDesktopPetChat, isDesktopPetChatTarget, setDesktopPetChatAnchor, useDesktopPetChat } from './desktopPetChatStore';
import { setDesktopPetOverlayMounted, useDesktopPetNotifications } from './desktopPetNotifications';
import { useIsChatOpen, getChatSidebarWidthPx } from '../../utils/chatPanelOpenStore';
import { openCanvasFeatureSettings } from '../../components/canvasFeatures/canvasFeatureTools';
import { resolveAtlas, type CodexAtlas } from './desktopPetFormat';
import { loadDesktopPetSheet } from './desktopPetAssets';
import { useDesktopPetMood } from './desktopPetMood';
import {
    DRAG_THRESHOLD,
    bubbleTextFor,
    clampPetPos,
    defaultPetPos,
    dragDirectionOf,
    lookIndexToward,
    nextBusyFidgetAction,
    nextIdleFidgetAction,
    nextIdleRestMs,
    petDisplaySize,
    resolvePetPresentation,
    type DragDir,
    type TransientAction,
} from './desktopPetRuntime';
import type { StandardActionId } from './desktopPetFormat';
import {
    getActiveDesktopPet,
    setDesktopPetSettings,
    useDesktopPetSettings,
} from './desktopPetStore';
import { DesktopPetSprite } from './DesktopPetSprite';
import './desktopPet.css';

function loadImageSize(src: string): Promise<{ width: number; height: number }> {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
        image.onerror = () => reject(new Error('桌宠图集加载失败'));
        image.src = src;
    });
}

export function DesktopPetOverlay({
    isDark,
    hidden = false,
}: {
    isDark: boolean;
    hidden?: boolean;
}) {
    const settings = useDesktopPetSettings();
    const petChat = useDesktopPetChat();
    const notice = useDesktopPetNotifications(settings, hidden);
    const pet = getActiveDesktopPet();
    const taskMood = useDesktopPetMood(settings.linkMode);
    const mood = notice?.kind === 'error' ? 'failed' : notice?.kind === 'success' ? 'success' : petChat.thinking ? 'thinking' : taskMood;
    const chatOpen = useIsChatOpen();
    const [src, setSrc] = useState<string | null>(pet.spritesheetUrl || null);
    const [atlas, setAtlas] = useState<CodexAtlas | null>(null);
    const [transient, setTransient] = useState<TransientAction>(null);
    const [lookIndex, setLookIndex] = useState<number | null>(null);
    const [pos, setPos] = useState<{ x: number; y: number } | null>(settings.pos);
    const [dragging, setDragging] = useState(false);
    const [dragDir, setDragDir] = useState<DragDir>('none');
    const [tilt, setTilt] = useState(0);
    const [hovered, setHovered] = useState(false);
    const [idleAction, setIdleAction] = useState<StandardActionId | null>(null);
    const [viewport, setViewport] = useState({ width: window.innerWidth, height: window.innerHeight });
    const dragRef = useRef<{
        pointerId: number;
        startX: number;
        startY: number;
        originX: number;
        originY: number;
        moved: boolean;
    } | null>(null);
    const petRef = useRef<HTMLDivElement>(null);
    const idlePrevRef = useRef<StandardActionId | null>(null);
    const idleTimerRef = useRef(0);

    useEffect(() => {
        if (!settings.enabled) {
            setSrc(null);
            setAtlas(null);
            return;
        }
        let cancelled = false;
        let objectUrl: string | null = null;
        setSrc(null);
        setAtlas(null);
        const current = getActiveDesktopPet();
        const apply = async () => {
            let nextSrc = current.spritesheetUrl || null;
            if (current.source === 'imported') {
                const blob = await loadDesktopPetSheet(current.id);
                if (blob && !cancelled) {
                    nextSrc = URL.createObjectURL(blob);
                    objectUrl = nextSrc;
                }
            }
            if (!nextSrc || cancelled) return;
            const size = await loadImageSize(nextSrc);
            if (cancelled) return;
            setSrc(nextSrc);
            setAtlas(resolveAtlas(size.width, size.height, current.spriteVersionNumber));
        };
        void apply().catch(() => {
            if (!cancelled) {
                setSrc(null);
                setAtlas(null);
            }
        });
        return () => {
            cancelled = true;
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [settings.activePetId, settings.enabled]);

    const display = useMemo(() => {
        if (!atlas) return { width: 88, height: 96, scale: 96 / 208 };
        return petDisplaySize(settings.size, atlas.cellW, atlas.cellH);
    }, [atlas, settings.size]);

    const viewportReserve = chatOpen ? getChatSidebarWidthPx() + 24 : 88;
    const resolvedPos = useMemo(() => {
        const vw = viewport.width;
        const vh = viewport.height;
        const next = pos || defaultPetPos(display.width, display.height, vw, vh, viewportReserve);
        const clamped = clampPetPos(next.x, next.y, display.width, display.height, vw - (chatOpen ? getChatSidebarWidthPx() : 0), vh, 0);
        if (chatOpen && typeof document !== 'undefined') {
            const dockEl = document.querySelector('[data-canvas-bottom-left-dock="true"]') as HTMLElement | null;
            const dockRect = dockEl?.getBoundingClientRect();
            if (
                dockRect &&
                dockRect.width > 1 &&
                dockRect.height > 1 &&
                clamped.x < dockRect.right + 12 &&
                clamped.y + display.height > dockRect.top - 8
            ) {
                return { x: clamped.x, y: Math.max(12, dockRect.top - display.height - 12) };
            }
        }
        return clamped;
    }, [pos, display.width, display.height, chatOpen, viewportReserve, viewport]);

    useEffect(() => {
        const onResize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);

    useEffect(() => {
        const mounted = Boolean(settings.enabled && !hidden && src && atlas);
        setDesktopPetOverlayMounted(mounted);
        return () => setDesktopPetOverlayMounted(false);
    }, [settings.enabled, hidden, src, atlas]);

    const presentation = useMemo(
        () =>
            resolvePetPresentation({
                mood,
                dragging,
                dragDir,
                lookIndex: settings.lookAtPointer && !hovered ? lookIndex : null,
                transient,
                hasLookRows: Boolean(atlas?.hasLookRows),
                idleAction,
            }),
        [mood, dragging, dragDir, lookIndex, transient, atlas?.hasLookRows, settings.lookAtPointer, hovered, idleAction],
    );

    const fidgeting = (mood === 'idle' || mood === 'thinking' || mood === 'generating' || mood === 'waiting') && !dragging && !transient && !hidden;
    const hoverOnlyPaused = settings.hoverAnimate && !hovered && mood === 'idle';
    const fidgetKind = mood === 'idle' ? (settings.hoverAnimate ? 'hover' : 'idle') : 'busy';

    const scheduleFidget = useCallback((immediate: boolean) => {
        if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
        const delay = immediate ? 60 : nextIdleRestMs(Math.random, fidgetKind);
        idleTimerRef.current = window.setTimeout(() => {
            const next = fidgetKind === 'busy' ? nextBusyFidgetAction(idlePrevRef.current) : nextIdleFidgetAction(idlePrevRef.current);
            idlePrevRef.current = next;
            setIdleAction(next);
        }, delay);
    }, [fidgetKind]);

    useEffect(() => {
        if (!fidgeting || hoverOnlyPaused) {
            if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
            idleTimerRef.current = 0;
            setIdleAction(null);
            return;
        }
        scheduleFidget(fidgetKind !== 'idle');
        return () => {
            if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
            idleTimerRef.current = 0;
        };
    }, [fidgeting, hoverOnlyPaused, fidgetKind, scheduleFidget]);

    useEffect(() => {
        if (!settings.lookAtPointer || dragging || transient || mood !== 'idle') {
            setLookIndex(null);
            return;
        }
        const onMove = (event: PointerEvent) => {
            setLookIndex(
                lookIndexToward(
                    resolvedPos.x + display.width / 2,
                    resolvedPos.y + display.height * 0.42,
                    event.clientX,
                    event.clientY,
                ),
            );
        };
        window.addEventListener('pointermove', onMove, { passive: true });
        return () => window.removeEventListener('pointermove', onMove);
    }, [settings.lookAtPointer, dragging, transient, mood, resolvedPos.x, resolvedPos.y, display.width, display.height]);

    const anchor = { ...resolvedPos, width: display.width, height: display.height };
    const openPetChat = (voice = false) => openDesktopPetChat(voice, anchor);
    useEffect(() => { setDesktopPetChatAnchor(anchor); }, [resolvedPos.x, resolvedPos.y, display.width, display.height]);

    const onClipEnd = useCallback(() => {
        if (transient) {
            setTransient(null);
            return;
        }
        if (!fidgeting) return;
        setIdleAction(null);
        scheduleFidget(false);
    }, [transient, fidgeting, scheduleFidget]);

    const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0 || (event.target as Element).closest('button')) return;
        if (isDesktopPetChatTarget(event.target, event.clientX, event.clientY)) return;
        event.preventDefault();
        event.stopPropagation();
        petRef.current?.setPointerCapture(event.pointerId);
        dragRef.current = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            originX: resolvedPos.x,
            originY: resolvedPos.y,
            moved: false,
        };
    };

    const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
        const drag = dragRef.current;
        if (!drag || event.pointerId !== drag.pointerId) return;
        const dx = event.clientX - drag.startX;
        const dy = event.clientY - drag.startY;
        if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
        drag.moved = true;
        setDragging(true);
        setDragDir(dragDirectionOf(dx, dy));
        setTilt(Math.max(-16, Math.min(16, dx * 0.08)));
        const vw = window.innerWidth - (chatOpen ? getChatSidebarWidthPx() : 0);
        setPos(clampPetPos(drag.originX + dx, drag.originY + dy, display.width, display.height, vw, window.innerHeight, 0));
    };

    const finishDrag = (event: React.PointerEvent<HTMLDivElement>) => {
        const drag = dragRef.current;
        if (!drag || event.pointerId !== drag.pointerId) return;
        if (petRef.current?.hasPointerCapture(event.pointerId)) petRef.current.releasePointerCapture(event.pointerId);
        dragRef.current = null;
        setDragging(false);
        setDragDir('none');
        setTilt(0);
        if (!drag.moved && event.type !== 'pointercancel') {
            if (isDesktopPetChatTarget(event.target, event.clientX, event.clientY)) return;
            setTransient('waving');
            if (petChat.open) closeDesktopPetChat();
            else openPetChat();
            return;
        }
        const next = event.type === 'pointercancel' ? pos || resolvedPos : clampPetPos(
            drag.originX + event.clientX - drag.startX,
            drag.originY + event.clientY - drag.startY,
            display.width, display.height,
            window.innerWidth - (chatOpen ? getChatSidebarWidthPx() : 0), window.innerHeight, 0,
        );
        setPos(next);
        setDesktopPetSettings({ pos: next });
    };

    if (hidden || !settings.enabled || !src || !atlas) return null;

    const bubble = notice?.text || (mood === 'thinking' && !petChat.open ? bubbleTextFor(mood) : null) || (taskMood === 'generating' && settings.notifyGeneration ? bubbleTextFor(taskMood) : taskMood === 'waiting' && settings.notifyAgent ? bubbleTextFor(taskMood) : null);
    const bubbleKind = mood === 'generating' || mood === 'waiting' || mood === 'thinking' ? 'busy' : mood === 'failed' ? 'error' : mood === 'success' ? 'success' : '';
    const viewWidth = typeof window === 'undefined' ? 1280 : window.innerWidth;
    const bubbleAlign = resolvedPos.x < 160 ? 'left' : resolvedPos.x > viewWidth - 280 ? 'right' : '';

    return (
        <div
            ref={petRef}
            className={`desktop-pet ${dragging ? 'is-dragging' : 'is-idle'}`}
            style={{
                left: resolvedPos.x,
                top: resolvedPos.y,
                transform: tilt ? `perspective(340px) rotateY(${tilt}deg)` : undefined,
            }}
            tabIndex={0}
            onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); if (petChat.open) closeDesktopPetChat(); else openPetChat(); }
            }}
            role="button"
            aria-label={pet.displayName}
            aria-expanded={petChat.open}
            onPointerEnter={() => setHovered(true)}
            onPointerLeave={() => setHovered(false)}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            onContextMenu={(event) => {
                event.preventDefault();
                event.stopPropagation();
                openCanvasFeatureSettings('pet');
            }}
        >
            {bubble && !petChat.open ? (
                <div
                    className={`desktop-pet__bubble ${bubbleKind ? `desktop-pet__bubble--${bubbleKind}` : ''} ${
                        bubbleAlign ? `desktop-pet__bubble--${bubbleAlign}` : ''
                    }`}
                    data-theme={isDark ? 'dark' : 'light'}
                >
                    {bubble}
                </div>
            ) : null}
            <DesktopPetSprite
                className="desktop-pet__sprite"
                src={src}
                atlas={atlas}
                presentation={presentation}
                scale={display.scale}
                paused={hidden || hoverOnlyPaused || (fidgeting && !idleAction)}
                onTransientEnd={onClipEnd}
            />
        </div>
    );
}
