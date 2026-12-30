import type { CanvasNodeWrapperProps } from './canvasNodeWrapperTypes';
import { isExpandedCompactResultNode } from '../../utils/compactGenVersions';
export type { CanvasNodeWrapperProps } from './canvasNodeWrapperTypes';
import { areCanvasNodeWrapperPropsEqual } from './areCanvasNodeWrapperPropsEqual';
import { CanvasNodeStatusChrome } from './CanvasNodeStatusChrome';
import { CanvasNodeTitle, type CanvasNodeTitleHandle } from './CanvasNodeTitle';
import {
    subscribeCanvasNodeConnectHover,
    subscribeCanvasNodeConnectionFlash,
    subscribeCanvasNodeEditLabel,
} from './canvasNodeWindowEvents';
import React, { memo, useRef, useEffect, useLayoutEffect, useCallback, useState, useMemo } from 'react';
import {
    hidesInputConnectorDot,
    hidesOutputConnector,
    hidesSideConnectorsForNode,
    isStandaloneCanvasNode,
} from './canvasNodeChromePolicy';
import {
    isNodeShellDownloadControlHit,
    isNodeShellNodeNameLabelHit,
    isNodeShellSideToolHit,
    isNodeShellTextEditPanelHit,
} from './canvasNodeWrapperHitTest';
import { bindReferencePickClick, REFERENCE_PICK_PAN_SLOP_PX } from './canvasNodeWindowPointFollow';
import {
    TOUCH_FORWARD_DEFERRED_HOST_SELECTOR,
    isNodeShellDragBlockedNow,
    resolveNodeShellMouseDownCaptureIntent,
    resolveNodeShellMouseDownIntent,
    shouldForwardTouchPointerToNodeMouseDown,
} from './canvasNodeShellPointerPolicy';
import { useCanvasNodeDeferredFollows } from './useCanvasNodeDeferredFollows';
import { useConnectorGesture } from './useConnectorGesture';
import { useConnectorMagnet } from './useConnectorMagnet';
import { setConnectorScaleActive } from './canvasConnectorScale';
import { HANDLE_PROXIMITY } from '../../utils/canvasNodeConnectorFollow';
import { markCanvasTouchNodeGesture } from '../../utils/canvasTouchTarget';
import { getCanvasNodeDragLivePosition } from '../../utils/canvasNodeDragLive';
import { useBoxSelectStackAnimNodeHidden } from '../../utils/boxSelectStackAnim';
import {
    getBoxSelectDragGroupAnchor,
    restoreBoxSelectDragGroupBeforeUnmount,
    shouldFreezeBoxSelectDragGroupAnchor,
} from '../../utils/boxSelectDragGroupLayer';
import { getCanvasNodeSizeLive } from '../../utils/canvasNodeSizeLive';
import {
    clearCompactGenViewportSizeTransition,
    COMPACT_GEN_VIEWPORT_SIZE_TRANSITION,
    useCompactGenViewportSizeTransitionArmed,
} from '../../utils/canvasNodeViewportSizeTransition';
import { X, Plus } from 'lucide-react';
import { CANONICAL_NODE_HEADER_LABELS } from './nodeTitleLabels';
import { GenerationNodeOverlay } from '../UI';
import { canvasNodePrefersOssDomDisplay, getGenNodeOssOriginalUrl } from '../../utils/globalOssMaterial';
import { BorderBeam } from '../UI/BorderBeam';
import { FocusEditOverlay } from '../nodes/FocusEditOverlay';
import { isValidCompactRefCanvasPickSource } from '../../utils/compactRefCanvasPick';
import {
    clearConnectWireTiltDom,
    connectWireTiltFromNormalized,
    dispatchNodeConnectionFlash,
    getConnectHoverPerspective,
    writeConnectWireTiltDom,
} from '../../utils/connectWireTargetHover';
import { 
    registerNodeElement, 
    unregisterNodeElement, 
    updateNodePositionCache,
    updateNodeSizeCache
} from '../../hooks/useEdgeSystem';
import { registerSharedResizeObserver, unregisterSharedResizeObserver } from '../../utils/sharedResizeObserver';
// import { nodeStore } from '../../stores/nodeStore'; // 【性能修复】禁用 nodeStore，避免性能问题
// import { mediaResourceRegistry } from '../../utils/mediaResourceRegistry'; // 【性能修复】禁用媒体资源注册表
// import { useNodePool } from '../../hooks/useNodePool'; // 【深度工程优化】节点DOM元素池（暂时禁用）
import type { CanvasNode } from '../../types';
import { getCanvasZoomBandOpacity, shouldUseCanvasFloatScaleChrome } from '../../utils/canvasZoomBandOpacity';
import { useMediaNodeLabelDeferred } from '../../utils/mediaNodeLabelDefer';
import { shouldUseCanvasLightThumb } from '../../utils/canvasLightThumbPolicy';
import { shouldOmitOffscreenMediaContent } from '../../utils/canvasViewportMountPolicy';
import {
    writeCanvasNodeHoverChrome,
    GEN_PREVIEW_HOVER_CHROME_ENTER,
    GEN_PREVIEW_HOVER_CHROME_LEAVE,
} from '../../utils/canvasNodeHoverChrome';
import { isNodeGeneratingVisualActive, syncNodeGeneratingVisualDom } from '../../utils/canvasNodeGeneratingVisual';
import {
    shouldReleaseQiaodoumayiOverlayAfterStop,
    useQiaodoumayiOverlayPresence,
} from '../../utils/canvasMediaReveal';
import { taskRuntimeStore } from '../../stores/taskRuntimeStore';
import { CanvasInputImageThumb } from '../nodes/CanvasInputImageThumb';
import { stashUploadLightboxMotion } from '../nodes/inputImage/UploadFullscreenView';
import { getInputImageNodeMediaType, pickInputImageVideoPlayUrl } from '../../utils/canvasNodeThumbUrl';
import { CanvasGenMediaThumb } from '../nodes/CanvasGenMediaThumb';
import { TableBatchFan } from '../nodes/genImageVideo/TableBatchGenPanel';
import { peekLightShellStackBackSizes } from '../nodes/genImageVideo/compactResultExpandLayout';
import { CompactLightStackBacks } from '../nodes/genImageVideo/GenResultStackFrame';
import { useIsGenPromptPanelOpen, syncGenPromptPanelOpenDom } from '../../utils/genPromptPanelOpenStore';
import { useHasOpenNodeDropdown } from '../../utils/nodeDropdownStore';
import { isInputImageAudioNode, isGenSpeechAudioStripNode, isGenMusicAudioStripNode } from '../../utils/inputImageAudioStrip';
import { ConnectionDial } from './ConnectionDial';
import { CanvasNodeSelectionFrame } from './CanvasNodeSelectionFrame';
import { CanvasPinFilterRing } from './pin/CanvasPinChrome';
import { CanvasPinToolbarOverlay } from './pin/CanvasPinToolbarOverlay';
import { parseColorPins } from '../../utils/canvasColorPins';
import './pin/canvasPin.css';
import { CanvasReferencePickChrome } from './CanvasReferencePickChrome';
import './CanvasReferencePick.css';
import { clearImmediateCanvasNodeSelection, isCanvasNodeSelectionChromeHidden } from '../../utils/immediateCanvasNodeSelection';
import { sanitizeCanvasDisplayText } from '../../utils/canvasDisplayText';
import { resolveAgentBodyBlankTextarea } from '../../utils/textareaBlankPointer';
import { tUi, useUiLanguage } from '../../i18n/uiLanguage';



// ============================================
// 类型定义
// ============================================
// ============================================
// 组件实现
// ============================================
const CanvasNodeWrapperComponent: React.FC<CanvasNodeWrapperProps> = ({
    node,
    promptLibraryState: _promptLibraryState,
    promptLibraryCollapsedState: _promptLibraryCollapsedState,
    promptLibraryFormState: _promptLibraryFormState,
    isSelected,
    suppressSelectionChrome = false,
    disableResizeHandles = false,
    boxSelectLightShell = false,
    boxSelectGroupDragging = false,
    isNodeDragging,
    isConnected,
    isDark,
    enableMountFadeIn = false,
    view,
    connectingSource,
    connectingTarget = null,
    isConnectDuplicateBlocked = false,
    multiConnectingSourceIds = null,
    multiConnectingTargetIds = null,
    renderQuality = 'high', // 默认高质量
    nodeDirtyVersion = 0,
    connectionSignature: _connectionSignature,
    framesConnectionSignature: _framesConnectionSignature,
    groupId: _groupId,
    isInGroup = false, // 【新增】节点是否在组内
    isPreviewCollapsed = false, // 【分组预览折叠】默认正常显示
    onEdgeUpdate,
    onNodeMouseDown,
    onNodeMouseUp,
    onDeleteNode,
    onStartResize,
    onStartConnectFromOutput,
    onStartConnectFromInput,
    onBeginConnectGesture,
    onConnectToInput,
    onConnectToOutput,
    setLightboxItem,
    setLightboxOpen,
    onMouseEnter,
    onMouseLeave,
    updateNode,
    onShowConnectionDial: _onShowConnectionDial,
    onHideConnectionDial,
    showConnectionDial,
    connectionDialDirection,
    connectionDialOptions,
    disableNodeDrag = false,
    cropSelectModeActive = false,
    markerModeActive = false,
    globalCanvasDoodleBrushOrEraser = false,
    doodleDrawingNodeId = null, // 【涂鸦画板】绘制中时禁用左右上边拉伸/拖拽
    onConnectionDialSelect,
    isVisible = true, // 【新增】默认可见
    canvasStrictInView = true,
    panPaintKeep = true,
    isCanvasPanning = false,
    hasOpenDropdown = false, // 运镜弹层等仍由 App 传入；模型下拉走 nodeDropdownStore

    hasOpenGenPromptPanel: _hasOpenGenPromptPanelProp = false,
    isCompactUiMode = false,
    hideAllInputImagePreviews = false,
    showNodeDeleteButton = true,
    compactRefCanvasPickTargetId = null,
    compactRefCanvasPickEligible = false,
    compactRefCanvasPickSelected = false,
    storyboardCanvasPickBoardId = null,
    onCompactRefCanvasPickedNode,
    onCompactRefCanvasPickCancel,
    onStoryboardCanvasPickPickedNode,
    onStoryboardCanvasPickCancel,
    focusEditTargetGenNodeId = null,
    focusEditActiveSourceNodeId = null,
    focusEditAnalyzingNodeId = null,
    focusEditAnalyses = [],
    onFocusEditSelectSourceNode,
    onFocusEditPointPick,
    onFocusEditLevelChange,
    onFocusEditDismissAnalysis,
    onFocusEditOpenTargetPrompt,
    clipboardPromptReplaceTipNonce = 0,
    isGenerationTimerActive = false,
    showCanvasGenerationTimer = true,
    enableGenerationNodeAnimation = true,
    enableConnectWireTilt = false,
    enableConnectWireMarquee = true,
    children
}) => {
    useUiLanguage();
    // 提示词开合走模块 store：仅本壳订阅，不经 App props 整树协调
    const hasOpenGenPromptPanel = useIsGenPromptPanelOpen(node.id);
    const viewportSizeTransitionArmed = useCompactGenViewportSizeTransitionArmed(node.id);
    const stackAnimHidden = useBoxSelectStackAnimNodeHidden(node.id);
    useEffect(() => {
        if (hasOpenGenPromptPanel) syncGenPromptPanelOpenDom(node.id, true);
    }, [hasOpenGenPromptPanel, node.id]);
    useLayoutEffect(() => {
        if (isNodeGeneratingVisualActive(node.id)) {
            syncNodeGeneratingVisualDom(node.id);
        }
    }, [node.id]);
    useEffect(() => {
        if (isNodeDragging) clearCompactGenViewportSizeTransition(node.id);
    }, [isNodeDragging, node.id]);

    const isDoodleDrawing = node.type === 'doodle-canvas' && doodleDrawingNodeId === node.id;
    /** 缩小画布时淡出节点外标题/计时器等 chrome，与节点内媒体过渡一致 */
    const zoomBandUiOpacity = useMemo(() => getCanvasZoomBandOpacity(view.zoom), [view.zoom]);
    const useFloatScaleChrome = shouldUseCanvasFloatScaleChrome(view.zoom);
    /** 绘制工具启用时禁用边缘拉伸，避免画到节点旁边被误判为拉伸节点框 */
    const isCropSelectMode = disableNodeDrag || cropSelectModeActive;
    const isMarkerInteractionMode =
        (node.type === 'input-image' || node.type === 'gen-image') &&
        (markerModeActive || Boolean((node.settings as Record<string, unknown>)?.markerModeActive));
    const isPaintToolMode = isCropSelectMode || isMarkerInteractionMode;
    const isNodeWorking = (node as any)?.isGenerating === true || (node as any)?.extractingFrames === true || (node as any)?.isMasking === true;
    // DOM元素引用
    const nodeRef = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const el = nodeRef.current;
        return () => restoreBoxSelectDragGroupBeforeUnmount(node.id, el);
    }, [node.id]);
    const nodeHoverChromeOnRef = useRef(false);
    const inputConnectorHitRef = useRef<HTMLDivElement>(null);
    const outputConnectorHitRef = useRef<HTMLDivElement>(null);
    const connectorScaleKeepActiveRef = useRef(false);
    /** 只改 DOM 属性：悬停「+」若走 useState，生成图节点会整棵重绘掉帧。 */
    const setNodeHoverChrome = useCallback((on: boolean) => {
        const scaleActive = on || connectorScaleKeepActiveRef.current;
        setConnectorScaleActive(inputConnectorHitRef.current, scaleActive);
        setConnectorScaleActive(outputConnectorHitRef.current, scaleActive);
        if (nodeHoverChromeOnRef.current === on) return;
        nodeHoverChromeOnRef.current = on;
        writeCanvasNodeHoverChrome(nodeRef.current, on);
    }, []);
    /** mount 淡入只播一次；class 留在 className 上会让 Chrome 一直把 animation-fill:both 当活动动画。
     * consumeCanvasNodeMountFade 在父层后续渲染会变 false，必须闩住首次 true。 */
    const mountFadeOnRef = useRef(enableMountFadeIn);
    if (enableMountFadeIn) mountFadeOnRef.current = true;
    const mountFadeFinishedRef = useRef(!mountFadeOnRef.current);
    useEffect(() => {
        if (!mountFadeOnRef.current || mountFadeFinishedRef.current) return;
        const el = nodeRef.current;
        if (!el) return;
        const finish = () => {
            mountFadeFinishedRef.current = true;
            el.classList.remove('node-mount-fade-in');
        };
        el.addEventListener('animationend', finish);
        const timeout = window.setTimeout(finish, 320);
        return () => {
            el.removeEventListener('animationend', finish);
            window.clearTimeout(timeout);
        };
    }, [node.id]);
    const isNodeDragBlockedNow = useCallback((root: HTMLElement | null): boolean => {
        return isNodeShellDragBlockedNow({
            disableNodeDrag,
            cropSelectModeActive,
            markerModeActive,
            root,
        });
    }, [cropSelectModeActive, disableNodeDrag, markerModeActive]);

    // 子组件通过 CustomEvent 上报工具模式；轻壳切换或异步卸载时事件可能丢失。
    // 下一帧若节点 DOM 已没有对应模式标记，主动清掉 App 中的单节点禁拖状态。
    useEffect(() => {
        if (!cropSelectModeActive && !markerModeActive) return;
        const rafId = requestAnimationFrame(() => {
            const root = nodeRef.current;
            if (
                cropSelectModeActive &&
                !root?.querySelector('[data-crop-select-mode="true"]')
            ) {
                window.dispatchEvent(new CustomEvent('cropSelectModeChange', { detail: null }));
            }
            if (
                markerModeActive &&
                !root?.querySelector('[data-marker-mode="true"]')
            ) {
                window.dispatchEvent(new CustomEvent('markerModeChange', { detail: null }));
            }
        });
        return () => cancelAnimationFrame(rafId);
    }, [cropSelectModeActive, markerModeActive, node.id]);
    // 最新节点数据快照：卸载清理时释放该节点持有的未托管临时 blob URL
    const currentNodeDataRef = useRef(node);
    useEffect(() => {
        currentNodeDataRef.current = node;
    }, [node]);

    // Pointer-down paints a temporary DOM class before React finishes a large
    // canvas commit. Remove it as soon as the authoritative selection prop lands.
    useLayoutEffect(() => {
        clearImmediateCanvasNodeSelection(nodeRef.current, isSelected);
    }, [isSelected]);
    
    // 【深度工程优化】节点DOM元素池（暂时禁用，避免与React渲染冲突）
    // const { getPooledNode, poolNode } = useNodePool();
    
    // 【性能修复】禁用 nodeStore 订阅，避免额外的 DOM 操作导致性能下降
    // 直接使用 React 的 state 管理位置，性能更好
    // useEffect(() => {
    //     const element = nodeRef.current;
    //     if (!element) return;
    //     
    //     const unsubscribe = nodeStore.subscribePosition(node.id, (position) => {
    //         element.style.transform = `translate3d(${position.x}px, ${position.y}px, 0)`;
    //         updateNodePositionCache(node.id, position.x, position.y);
    //         if (onEdgeUpdate) {
    //             onEdgeUpdate(node.id);
    //         }
    //     });
    //     
    //     return unsubscribe;
    // }, [node.id, onEdgeUpdate]);
    
    const [connectEdgeGlowOn, setConnectEdgeGlowOn] = useState(false);
    const [connectEdgeGlowSide, setConnectEdgeGlowSide] = useState<'left' | 'right' | 'both'>('both');
    const [connectEdgeGlowMode, setConnectEdgeGlowMode] = useState<'hover' | 'commit'>('commit');
    const [connectWireHoverActive, setConnectWireHoverActive] = useState(false);
    const [connectWireHoverSide, setConnectWireHoverSide] = useState<'left' | 'right'>('left');
    /**
     * 倾斜量不再走 state：拉线期间每帧都变，setState 会让整个节点壳（含媒体子树）
     * 每帧重渲染。改为直写宿主元素（data-connect-tilt-host）的 transform。
     */
    const connectTiltHostRef = useRef<HTMLDivElement>(null);
    const connectWireHoverActiveRef = useRef(false);
    const connectEdgeGlowModeRef = useRef(connectEdgeGlowMode);
    connectEdgeGlowModeRef.current = connectEdgeGlowMode;

    // 触屏没有 mouseleave：取消选中后清掉 hover chrome，否则「+」会一直挂着
    useEffect(() => {
        if (isSelected) return;
        const el = nodeRef.current;
        try {
            if (el?.matches(':hover')) return;
        } catch {
            /* ignore */
        }
        setNodeHoverChrome(false);
    }, [isSelected]);

    useEffect(() => {
        if (node.type !== 'script-parse') return;
        const el = nodeRef.current;
        if (!el) return;
        const onLeave = () => setNodeHoverChrome(false);
        el.addEventListener(GEN_PREVIEW_HOVER_CHROME_LEAVE, onLeave);
        return () => el.removeEventListener(GEN_PREVIEW_HOVER_CHROME_LEAVE, onLeave);
    }, [node.type]);

    const handleNodeHoverChromeEnter = useCallback(() => {
        setNodeHoverChrome(true);
    }, [setNodeHoverChrome]);

    const isConnectorHitElement = useCallback((target: EventTarget | null) => {
        if (!target || !(target instanceof HTMLElement)) return false;
        return !!target.closest('.node-output-connector-hit, .node-input-connector-hit, .connector');
    }, []);

    /** 移向「+」或节点下方悬浮提示词（发送区）时保持 chrome，避免进出时 +/X 闪一下 */
    const isHoverChromeKeepAliveTarget = useCallback((target: EventTarget | null) => {
        if (!target || !(target instanceof HTMLElement)) return false;
        if (isConnectorHitElement(target)) return true;
        return !!target.closest(
            '[data-gen-prompt-panel], [data-gen-prompt-panel-host], [data-node-hover-chrome-body]',
        );
    }, [isConnectorHitElement]);

    const handleNodeHoverChromeBodyLeave = useCallback(
        (e: React.MouseEvent) => {
            // 从节点主体移向两侧「+」/悬浮提示词时保持显示；未经过主体时命中区 pointer-events 为 none
            if (isHoverChromeKeepAliveTarget(e.relatedTarget)) return;
            setNodeHoverChrome(false);
        },
        [isHoverChromeKeepAliveTarget]
    );

    const handleConnectorHoverChromeLeave = useCallback(
        (e: React.MouseEvent) => {
            if (isHoverChromeKeepAliveTarget(e.relatedTarget)) return;
            setNodeHoverChrome(false);
        },
        [isHoverChromeKeepAliveTarget]
    );

    const compactImageWidgetSetting = (node.settings as Record<string, unknown>)?.compactImageWidget as
        | boolean
        | undefined;
    const isGenAiCompactPreviewHoverChrome =
        (node.type === 'gen-image' || node.type === 'gen-video') && compactImageWidgetSetting !== false;

    useEffect(() => {
        if (!isGenAiCompactPreviewHoverChrome) return;
        const el = nodeRef.current;
        if (!el) return;

        const onEnter = () => setNodeHoverChrome(true);
        const onLeave = (evt: Event) => {
            const related = (evt as CustomEvent<{ relatedTarget?: EventTarget | null }>).detail?.relatedTarget;
            // 预览 → 悬浮提示词发送区：勿关 chrome，否则 +/删除 会闪一下像抖动
            if (
                related instanceof HTMLElement &&
                related.closest(
                    '.node-output-connector-hit, .node-input-connector-hit, .connector, [data-gen-prompt-panel], [data-gen-prompt-panel-host], [data-node-hover-chrome-body]',
                )
            ) {
                return;
            }
            setNodeHoverChrome(false);
        };

        el.addEventListener(GEN_PREVIEW_HOVER_CHROME_ENTER, onEnter);
        el.addEventListener(GEN_PREVIEW_HOVER_CHROME_LEAVE, onLeave);
        return () => {
            el.removeEventListener(GEN_PREVIEW_HOVER_CHROME_ENTER, onEnter);
            el.removeEventListener(GEN_PREVIEW_HOVER_CHROME_LEAVE, onLeave);
            setNodeHoverChrome(false);
        };
    }, [isGenAiCompactPreviewHoverChrome, node.id]);

    // 输出端点（右侧 + 号）悬浮跟随：内层 translate3d + 命中区矩形缓存，避免每帧 getBoundingClientRect
    const touchNodeMouseForwardAtRef = useRef(0);
    const connectGlowTimerRef = useRef<number | null>(null);
    const nodeTitleRef = useRef<CanvasNodeTitleHandle>(null);
    useEffect(() => {
        return subscribeCanvasNodeEditLabel(node.id, () => {
            nodeTitleRef.current?.startEditing();
        });
    }, [node.id]);
    const {
        startAudioWaveformDeferredNodeDrag,
        startTextNodeDragOverlayDeferredDrag,
        startAgentTextareaBlankDeferredDrag,
        startCompactGenPreviewDeferredNodeDrag,
        startFocusEditDeferredInteraction,
        startInputLongPressDrag,
    } = useCanvasNodeDeferredFollows({
        nodeId: node.id,
        nodeType: node.type,
        onNodeMouseDown,
        onFocusEditOpenTargetPrompt,
        onFocusEditSelectSourceNode,
        onFocusEditPointPick,
    });

    useEffect(() => {
        return () => {
            // 【内存】节点卸载（视口虚拟化/删除）时释放未被任何系统托管的临时 blob URL；
            // 托管（registry）/已登记显示映射/仍在 DOM 渲染中的 URL 会被自动跳过。
            try {
                const n = currentNodeDataRef.current;
                if (n) {
                    void import('../../utils/nodeCleanup')
                        .then(({ releaseNodeTransientBlobUrls }) => {
                            releaseNodeTransientBlobUrls(n);
                        })
                        .catch(() => {});
                }
            } catch {
                /* ignore */
            }
        };
    }, []);
    
    // 连接完成：边框播放一次“银白波浪”高亮（经模块级 Map O(1) 精确路由，避免 N 节点全局监听）
    useEffect(() => {
        const unsub = subscribeCanvasNodeConnectionFlash(node.id, (ce) => {
            if (!enableConnectWireMarquee) return;
            const side = ce?.detail?.side || 'both';
            const mode = ce?.detail?.mode || 'commit';
            setConnectEdgeGlowSide(side);
            setConnectEdgeGlowMode(mode);

            if (mode === 'commit' && node.type === 'custom-agent') {
                setConnectWireHoverActive(false);
                setConnectEdgeGlowOn(false);
                return;
            }

            if (mode === 'hover') {
                // 拉线 hover：保持显示，直到 mouseleave 关闭
                setConnectEdgeGlowOn(true);
                return;
            }

            // 连接完成：播放一次后消失
            setConnectEdgeGlowOn(false);
            requestAnimationFrame(() => setConnectEdgeGlowOn(true));
            if (connectGlowTimerRef.current) window.clearTimeout(connectGlowTimerRef.current);
            connectGlowTimerRef.current = window.setTimeout(() => {
                setConnectEdgeGlowOn(false);
                connectGlowTimerRef.current = null;
            }, 3400);
        });
        return () => {
            unsub();
            if (connectGlowTimerRef.current) window.clearTimeout(connectGlowTimerRef.current);
            connectGlowTimerRef.current = null;
        };
    }, [node.id, node.type, enableConnectWireMarquee]);

    useEffect(() => {
        if (enableConnectWireMarquee) return;
        setConnectEdgeGlowOn(false);
        if (connectGlowTimerRef.current) window.clearTimeout(connectGlowTimerRef.current);
        connectGlowTimerRef.current = null;
    }, [enableConnectWireMarquee]);

    useEffect(() => {
        return subscribeCanvasNodeConnectHover(node.id, (ce) => {
            if (node.type === 'custom-agent') return;
            if (ce.detail?.active) {
                connectWireHoverActiveRef.current = true;
                setConnectWireHoverActive(true);
                if (ce.detail.side) setConnectWireHoverSide(ce.detail.side);
                if (enableConnectWireTilt && ce.detail.tiltX != null && ce.detail.tiltY != null) {
                    writeConnectWireTiltDom(node.id, ce.detail.tiltX, ce.detail.tiltY);
                }
                if (enableConnectWireMarquee) {
                    setConnectEdgeGlowMode('hover');
                    setConnectEdgeGlowOn(true);
                    if (ce.detail.side) setConnectEdgeGlowSide(ce.detail.side);
                }
            } else {
                connectWireHoverActiveRef.current = false;
                setConnectWireHoverActive(false);
                clearConnectWireTiltDom(node.id);
                if (enableConnectWireMarquee) setConnectEdgeGlowOn(false);
            }
        });
    }, [node.id, node.type, enableConnectWireTilt, enableConnectWireMarquee]);

    useEffect(() => {
        if (enableConnectWireTilt) return;
        clearConnectWireTiltDom(node.id);
    }, [enableConnectWireTilt, node.id]);

    const isWireDragging =
        !!connectingSource ||
        !!connectingTarget ||
        (multiConnectingSourceIds?.length ?? 0) > 0 ||
        (multiConnectingTargetIds?.length ?? 0) > 0;

    /** 清除拉线邻近 hover 的 3D 倾斜与跑马灯（保留连接完成后的 commit 动画） */
    const resetConnectWireHoverState = useCallback(() => {
        connectWireHoverActiveRef.current = false;
        setConnectWireHoverActive(false);
        clearConnectWireTiltDom(node.id);
        if (enableConnectWireMarquee && connectEdgeGlowModeRef.current === 'hover') {
            setConnectEdgeGlowOn(false);
        }
    }, [enableConnectWireMarquee, node.id]);

    useEffect(() => {
        if (!isWireDragging) {
            resetConnectWireHoverState();
        }
    }, [isWireDragging, resetConnectWireHoverState]);

    useEffect(() => {
        if (!isWireDragging) return;
        const isDragExcluded =
            connectingSource === node.id ||
            connectingTarget === node.id ||
            (multiConnectingSourceIds?.includes(node.id) ?? false) ||
            (multiConnectingTargetIds?.includes(node.id) ?? false);
        if (isDragExcluded) {
            resetConnectWireHoverState();
        }
    }, [
        isWireDragging,
        connectingSource,
        connectingTarget,
        multiConnectingSourceIds,
        multiConnectingTargetIds,
        node.id,
        resetConnectWireHoverState,
    ]);

    const getWireHoverSideForNode = useCallback((): 'left' | 'right' | null => {
        if (connectingSource || (multiConnectingSourceIds?.length ?? 0) > 0) {
            if (connectingSource === node.id || multiConnectingSourceIds?.includes(node.id)) return null;
            return 'left';
        }
        if (connectingTarget || (multiConnectingTargetIds?.length ?? 0) > 0) {
            if (connectingTarget === node.id || multiConnectingTargetIds?.includes(node.id)) return null;
            return 'right';
        }
        return null;
    }, [connectingSource, connectingTarget, multiConnectingSourceIds, multiConnectingTargetIds, node.id]);

    const updateConnectWireTiltFromPointer = useCallback(
        (clientX: number, clientY: number, side: 'left' | 'right') => {
            const rect = nodeRef.current?.getBoundingClientRect();
            if (!rect || rect.width <= 0 || rect.height <= 0) return;
            if (enableConnectWireTilt) {
                const nx = ((clientX - rect.left) / rect.width - 0.5) * 2;
                const ny = ((clientY - rect.top) / rect.height - 0.5) * 2;
                const { tiltX, tiltY } = connectWireTiltFromNormalized(nx, ny);
                writeConnectWireTiltDom(node.id, tiltX, tiltY);
            }
            if (!connectWireHoverActiveRef.current) {
                connectWireHoverActiveRef.current = true;
                setConnectWireHoverActive(true);
                setConnectWireHoverSide(side);
                if (enableConnectWireMarquee) {
                    setConnectEdgeGlowMode('hover');
                    setConnectEdgeGlowOn(true);
                    setConnectEdgeGlowSide(side);
                }
            }
            if (enableConnectWireMarquee) {
                dispatchNodeConnectionFlash(node.id, 'hover', side);
            }
        },
        [node.id, enableConnectWireTilt, enableConnectWireMarquee],
    );

    const handleWrapperMouseEnter = useCallback(
        (e: React.MouseEvent) => {
            if (onMouseEnter) onMouseEnter();
            // 拉线期间由 syncConnectWireTargetHover 统一驱动 3D 倾斜，避免盒内 DOM rect 与 world 坐标双源打架
            if (isWireDragging || node.type === 'custom-agent') return;
            const side = getWireHoverSideForNode();
            if (side) updateConnectWireTiltFromPointer(e.clientX, e.clientY, side);
        },
        [onMouseEnter, isWireDragging, getWireHoverSideForNode, updateConnectWireTiltFromPointer],
    );

    const handleWrapperMouseMove = useCallback(
        (e: React.MouseEvent) => {
            if (!isWireDragging || node.type === 'custom-agent') return;
            // 拉线 mousemove 已在 useCanvasEvents 里走全局邻近检测，此处不再重复写倾斜角
        },
        [isWireDragging],
    );

    const handleWrapperMouseLeave = useCallback(() => {
        if (onMouseLeave) onMouseLeave();
        // 拉线时邻近检测可能仍命中本节点（含悬浮提示词/首尾帧面板），勿在 mouseleave 清 tilt
        if (isWireDragging) {
            if (!connectWireHoverActiveRef.current) {
                setConnectEdgeGlowOn(false);
            }
        } else if (!connectWireHoverActiveRef.current) {
            setConnectEdgeGlowOn(false);
        }
        setNodeHoverChrome(false);
        if (
            node.type === 'input-image' &&
            (node.settings as Record<string, unknown>)?._expandSuppressPlus &&
            updateNode
        ) {
            updateNode(node.id, {
                settings: {
                    ...(node.settings || {}),
                    _expandSuppressPlus: undefined,
                },
            });
        }
    }, [onMouseLeave, isWireDragging, resetConnectWireHoverState, node.type, node.id, node.settings, updateNode]);
    
    // 【深度工程优化】尝试从节点池获取DOM元素（暂时禁用）
    // useInsertionEffect(() => {
    //     const pooledElement = getPooledNode(node.id);
    //     if (pooledElement && nodeRef.current) {
    //         // 如果从池中获取到元素，替换当前ref
    //         const currentElement = nodeRef.current;
    //         const parent = currentElement.parentElement;
    //         if (parent) {
    //             parent.replaceChild(pooledElement, currentElement);
    //             nodeRef.current = pooledElement as HTMLDivElement;
    //         }
    //     }
    // }, [node.id, getPooledNode]);
    
    // 【优化】拆分节点注册、ResizeObserver 与位置尺寸缓存同步：
    // 拖动结束提交 node.x/y 时不再注销并重注册 DOM 元素与 ResizeObserver，避免初始回调风暴。
    useEffect(() => {
        const element = nodeRef.current;
        if (!element) return;
        registerNodeElement(node.id, element, view.zoom);
        return () => {
            unregisterNodeElement(node.id);
        };
    }, [node.id]);

    const shouldObserveResize = renderQuality !== 'low';
    useEffect(() => {
        const element = nodeRef.current;
        if (!element || !shouldObserveResize) return;
        registerSharedResizeObserver(element, node.id, onEdgeUpdate);
        return () => {
            unregisterSharedResizeObserver(element);
        };
    }, [node.id, shouldObserveResize, onEdgeUpdate]);

    useEffect(() => {
        // 拖动中优先写 live 坐标，避免 width/height 变化触发本 effect 时用旧 x/y 盖掉缓存
        const livePos = getCanvasNodeDragLivePosition(node.id);
        updateNodePositionCache(node.id, livePos?.x ?? node.x, livePos?.y ?? node.y);
        if (node.width > 0 && node.height > 0) {
            updateNodeSizeCache(node.id, node.width, node.height);
        }
    }, [node.id, node.x, node.y, node.width, node.height]);
    
    // 正常缩放：标签与节点同比例。缩到 tiny 档改走 --float-scale（见 canvasZoomBandOpacity.ts）
    // 与节点盒子一致的有效宽度（含自定义尺寸）
    const sanitizeNodeSize = (value: unknown, fallback: number): number => {
        const n = typeof value === 'number' ? value : Number(value);
        return Number.isFinite(n) && n > 0 ? n : fallback;
    };
    // 包边命令式改框：live size 优先，避免进度/content 重渲染用旧 node.width 拉回框
    const nodeSizeLive = getCanvasNodeSizeLive(node.id);
    const effectiveNodeWidth = sanitizeNodeSize(
        nodeSizeLive?.width ??
            (node.settings?.hasCustomSize && (node.settings as Record<string, unknown>).savedNodeWidth != null
                ? (node.settings as Record<string, unknown>).savedNodeWidth
                : node.width),
        200
    );
    const effectiveNodeHeight = sanitizeNodeSize(
        nodeSizeLive?.height ??
            (node.settings?.hasCustomSize && (node.settings as Record<string, unknown>).savedNodeHeight != null
                ? (node.settings as Record<string, unknown>).savedNodeHeight
                : node.height),
        120
    );
    const nodeLocalGenerating = isGenerationTimerActive || node.isGenerating === true || node.settings?.isGenerating === true;

    const handleConnectorGestureStart = useConnectorGesture({
        setHover: setNodeHoverChrome, begin: onBeginConnectGesture, hideDial: onHideConnectionDial,
        startInput: onStartConnectFromInput, startOutput: onStartConnectFromOutput,
    });
    const {
        elementRef: outputConnectorFollowElRef,
        onMouseEnter: handleOutputConnectorMagnetEnter,
        onMouseMove: handleOutputConnectorMouseMove,
        onMouseLeave: handleOutputConnectorMouseLeave,
    } = useConnectorMagnet(view.zoom, handleConnectorHoverChromeLeave, HANDLE_PROXIMITY.right);
    const {
        elementRef: inputConnectorFollowElRef,
        onMouseEnter: handleInputConnectorMagnetEnter,
        onMouseMove: handleInputConnectorMouseMove,
        onMouseLeave: handleInputConnectorMouseLeave,
    } = useConnectorMagnet(view.zoom, handleConnectorHoverChromeLeave, HANDLE_PROXIMITY.left);

    const isCustomAgentNode = node.type === 'custom-agent';
    const isAgentCollapsed = isCustomAgentNode && !!(node.settings as Record<string, unknown>)?.isCollapsed;
    const isAgentExpanded = isCustomAgentNode && !isAgentCollapsed;
    const nodeStackZIndex = (() => {
        if (isNodeDragging) return 50;
        // 紧凑悬浮提示词面板打开：须高于展开 Agent(18–22)，否则面板会被 Agent 节点遮挡
        // 悬浮提示词面板须高于 GroupBorderLayer(z-100)，避免组名标签叠在输入框上
        if (hasOpenGenPromptPanel) {
            return isSelected && !suppressSelectionChrome ? 106 : 105;
        }
        if (isCustomAgentNode) {
            // 展开态需高于折叠 Agent(11) 与普通选中节点(15)，避免向下展开时被下方节点遮挡
            if (isAgentExpanded) {
                return isSelected && !suppressSelectionChrome ? 22 : 18;
            }
            return 11;
        }
        // 选中媒体的顶栏留在本节点上方，但要盖过展开 Agent(22)，避免被 Agent 卡片挡住
        if (
            isSelected &&
            !suppressSelectionChrome &&
            (node.type === 'gen-image' ||
                node.type === 'gen-video' ||
                node.type === 'input-image' ||
                node.type === 'text-node')
        ) {
            return 30;
        }
        return isSelected && !suppressSelectionChrome ? 15 : 10;
    })();
    const compactImageWidget = (node.settings as Record<string, unknown>)?.compactImageWidget as boolean | undefined;
    const isCompactImageWidget =
        (node.type === 'gen-image' || node.type === 'gen-video') &&
        compactImageWidget !== false;
    const nodeGeneratingNow =
        nodeLocalGenerating || isNodeGeneratingVisualActive(node.id);
    const [overlayDismissNonce, setOverlayDismissNonce] = useState(0);
    const handlePersistentRevealStart = useCallback(() => {
        setOverlayDismissNonce((n) => n + 1);
    }, []);

    const isFocusEditTargetGenNode =
        Boolean(focusEditTargetGenNodeId) &&
        focusEditTargetGenNodeId === node.id &&
        (node.type === 'gen-image' || node.type === 'gen-video');

    /** 图片输入：本节点设置隐藏 或 右上角全局「隐图」 */
    const inputImageLocalPreviewHidden =
        node.type === 'input-image' &&
        Boolean((node.settings as Record<string, unknown>)?.inputImagePreviewHidden);
    const inputImagePreviewHiddenEffective =
        node.type === 'input-image' && (hideAllInputImagePreviews || inputImageLocalPreviewHidden);
    const isInputImageAudio = isInputImageAudioNode(node);
    const isGenSpeechAudioStrip = isGenSpeechAudioStripNode(node);
    const isGenMusicAudioStrip = isGenMusicAudioStripNode(node);
    const isAudioStripNode = isInputImageAudio || isGenSpeechAudioStrip || isGenMusicAudioStrip;
    const expandSourceHidden = Boolean((node.settings as Record<string, unknown>)?._expandSourceHidden);
    /** 视口外媒体简壳：仅屏外 + low 时启用（屏内 low 仍显示缩略图，避免平移/轻壳时 img 被 CSS 藏掉） */
    const mediaViewportShell =
        renderQuality === 'low' &&
        !canvasStrictInView &&
        (node.type === 'preview' ||
            node.type === 'gen-image' ||
            node.type === 'gen-video' ||
            node.type === 'video-input' ||
            node.type === 'topaz-upscale' ||
            node.type === 'jimeng-super-resolution' ||
            node.type === 'image-wash' || node.type === 'image-upscale' || node.type === 'fal-rembg' || node.type === 'layer-decomposition' ||
            node.type === 'motion-control' || node.type === 'virtual-try-on' || node.type === 'video-relight');
    const hasStableMediaContent =
        (node.type === 'input-image' ||
            node.type === 'preview' ||
            node.type === 'gen-image' ||
            node.type === 'gen-video' ||
            node.type === 'video-input' ||
            node.type === 'topaz-upscale' ||
            node.type === 'jimeng-super-resolution' ||
            node.type === 'image-wash' || node.type === 'image-upscale' || node.type === 'fal-rembg' || node.type === 'layer-decomposition' ||
            node.type === 'motion-control' || node.type === 'virtual-try-on' || node.type === 'video-relight') &&
        (!!node.content ||
            !!(node.settings as Record<string, unknown>)?.generatedImageUrl ||
            (node.type === 'gen-video' &&
                !!(
                    (node as { videoPosterUrl?: string }).videoPosterUrl ||
                    (node.settings as Record<string, unknown>)?.videoPosterUrl
                )));
    /**
     * 屏外 + low：不挂 NodeContent 子树（观感仍是节点底色壳）。
     * input-image 不进 media-offscreen CSS（避免 OSS 直链冲突），但同样可卸内容树。
     */
    const omitOffscreenMediaContent = shouldOmitOffscreenMediaContent({
        hasStableMediaContent,
        renderQuality,
        // 与旧版媒体壳同一道门：进视口就显示内容，不先空壳再淡入。
        inView: canvasStrictInView || nodeGeneratingNow,
        shellCandidate:
            mediaViewportShell ||
            node.type === 'input-image' ||
            node.type === 'preview' ||
            node.type === 'gen-image' ||
            node.type === 'gen-video' ||
            node.type === 'video-input' ||
            node.type === 'topaz-upscale' ||
            node.type === 'jimeng-super-resolution' ||
            node.type === 'image-wash' || node.type === 'image-upscale' || node.type === 'fal-rembg' ||
            node.type === 'layer-decomposition' ||
            node.type === 'motion-control' ||
            node.type === 'virtual-try-on' ||
            node.type === 'video-relight',
    });
    const persistQiaodoumayiMedia =
        ((node.type === 'input-image' &&
            !node.settings?.imageFusionBoard &&
            !isInputImageAudio &&
            !inputImagePreviewHiddenEffective &&
            !expandSourceHidden) ||
            ((node.type === 'gen-image' || node.type === 'gen-video') && isCompactImageWidget)) &&
        !omitOffscreenMediaContent;
    const persistLightThumb =
        persistQiaodoumayiMedia &&
        shouldUseCanvasLightThumb(
            renderQuality,
            node,
            isSelected ? node.id : null,
            boxSelectLightShell,
            focusEditActiveSourceNodeId,
            { genPromptPanelOpen: hasOpenGenPromptPanel },
        );
    const qiaodoumayiToolMedia = Boolean(
        (node.settings as Record<string, unknown> | undefined)?.editImageToolActive ||
            (node.settings as Record<string, unknown> | undefined)?.eraserToolActive ||
            (node.settings as Record<string, unknown> | undefined)?.relightToolActive ||
            (node.settings as Record<string, unknown> | undefined)?.textEditToolActive ||
            expandSourceHidden ||
            focusEditActiveSourceNodeId === node.id,
    );
    const lightStackSizes =
        persistQiaodoumayiMedia &&
        (node.type === 'gen-image' || node.type === 'gen-video') &&
        !isSelected
            ? peekLightShellStackBackSizes(
                  node.settings as Record<string, unknown> | undefined,
                  { width: node.width, height: node.height },
              )
            : [];
    const lightStackBacks = lightStackSizes.length;
    /**
     * 上传静图点选会卸轻壳、改由完整壳铺图。完整壳对 PNG 透明像素会合成出纯黑。
     * 静图选中后仍把轻壳留在上层（点击穿透），画面与未选中一致。
     * 视频要露出播放器；标记/裁切要露出完整壳叠层。
     */
    const uploadStillImage =
        node.type === 'input-image' &&
        getInputImageNodeMediaType(node) !== 'video' &&
        getInputImageNodeMediaType(node) !== 'audio';
    const keepUploadShellAboveFull =
        uploadStillImage && !persistLightThumb && !isPaintToolMode;
    // 媒体自身已有圆角裁切。外层还承载工具栏/提示词，保持可溢出，
    // 不随点选反复拆建覆盖整棵媒体子树的裁切层。
    const overlayRunning = (persistQiaodoumayiMedia || isCompactImageWidget) && nodeGeneratingNow;
    const nodeSettingsRecord = (node.settings || {}) as Record<string, unknown>;
    const settingsError = nodeSettingsRecord.error;
    const settingsErrorMsg = nodeSettingsRecord.errorMsg;
    const nodeCarriesGenerationError =
        Boolean(String(node.errorMsg || '').trim()) ||
        (typeof settingsError === 'string' && settingsError.trim().length > 0) ||
        (settingsError != null && settingsError !== '' && settingsError !== false && typeof settingsError !== 'string') ||
        (typeof settingsErrorMsg === 'string' && settingsErrorMsg.trim().length > 0);
    const qiaodoumayiOverlay = useQiaodoumayiOverlayPresence(
        overlayRunning,
        overlayDismissNonce,
        {
            instantIn: true,
            nodeId: node.id,
            releaseImmediately: shouldReleaseQiaodoumayiOverlayAfterStop({
                running: overlayRunning,
                runtimeStatus: taskRuntimeStore.getNodeSnapshot(node.id).status,
                hasNodeError: nodeCarriesGenerationError,
            }),
        },
    );
    const showShellGenerationOverlay = qiaodoumayiOverlay.mounted;
    const hideNodeLabelForMediaShell =
        (mediaViewportShell || omitOffscreenMediaContent) &&
        hasStableMediaContent;
    const mediaNodeLabelDeferred = useMediaNodeLabelDeferred(node.id);
    /** 上传节点 / 图片增强 / 智能超清 / 动作迁移轻壳：分辨率仅完整壳（点击选中）时显示 */
    const hideMediaResolutionLabelOnLightThumb =
        (node.type === 'input-image' ||
            node.type === 'topaz-upscale' ||
            node.type === 'jimeng-super-resolution' ||
            node.type === 'image-wash' || node.type === 'image-upscale' || node.type === 'fal-rembg' || node.type === 'layer-decomposition' ||
            node.type === 'motion-control' || node.type === 'virtual-try-on' || node.type === 'video-relight') &&
        shouldUseCanvasLightThumb(
            renderQuality,
            node,
            isSelected ? node.id : null,
            boxSelectLightShell,
            focusEditActiveSourceNodeId,
            {
                genPromptPanelOpen: hasOpenGenPromptPanel,
            },
        );
    const showNodeLabelChrome =
        !mediaNodeLabelDeferred &&
        (!hideNodeLabelForMediaShell || ((node.type === 'gen-3d' || node.type === 'world-3d') && isSelected));
    /** 智能扩图 / 智能擦除结果窗：与图片增强同款单层预览壳（空态/生成中也去外层包裹） */
    const isExpandResultInputImage =
        node.type === 'input-image' &&
        (() => {
            const st = (node.settings || {}) as Record<string, unknown>;
            return (
                st._expandResultNode === true ||
                st._eraseResultNode === true ||
                Boolean(st.expandModelId) ||
                Boolean(st.expandModelName) ||
                Boolean((node as { _expandPending?: boolean })._expandPending) ||
                String(node.nodeName || '').includes('智能扩图') ||
                String(node.nodeName || '').includes('智能擦除')
            );
        })();
    /** 图片输入有素材且未开启「画布隐藏预览」时：无边框全幅贴图；隐藏预览时恢复普通节点边框 */
    const inputImageBleedChrome =
        node.type === 'input-image' &&
        (!!node.content || isExpandResultInputImage) &&
        !isInputImageAudio &&
        view.zoom > 0.25 &&
        !inputImagePreviewHiddenEffective &&
        !mediaViewportShell &&
        !omitOffscreenMediaContent;

    /** 图片输入节点：打开移动对象等侧栏时，抑制 hover chrome（X、+） */
    const suppressHoverUi = node.type === 'input-image' && Boolean((node.settings as Record<string, unknown>)?.suppressHoverUi);
    /** 智能扩图关闭/发送后：抑制「+」直到鼠标离开节点 */
    const expandSuppressPlus =
        node.type === 'input-image' && Boolean((node.settings as Record<string, unknown>)?._expandSuppressPlus);
    const suppressInputImageHoverUi = suppressHoverUi || expandSuppressPlus;
    /**
     * 工具打开时强制关掉 chrome，避免侧栏期误显「+」。
     * 关闭后若指针仍在节点上，需主动恢复：此时不会再次触发 mouseenter，否则「+」要移出再移入才出现。
     */
    useEffect(() => {
        if (suppressInputImageHoverUi) {
            setNodeHoverChrome(false);
            return;
        }
        const el = nodeRef.current;
        if (!el) return;
        const raf = window.requestAnimationFrame(() => {
            try {
                if (el.matches(':hover')) {
                    setNodeHoverChrome(true);
                }
            } catch {
                /* ignore */
            }
        });
        return () => window.cancelAnimationFrame(raf);
    }, [suppressInputImageHoverUi]);
    const storeDropdownOpen = useHasOpenNodeDropdown(node.id);
    const nodeHasOpenDropdown = hasOpenDropdown || storeDropdownOpen;
    /** 与下拉同理：侧栏工具期也要禁用左右「+」命中层（命中区在节点外侧，避免误触连线） */
    const blockConnectorInteractions = nodeHasOpenDropdown || suppressInputImageHoverUi || isCanvasPanning;

    const hideInputConnectorDot = hidesInputConnectorDot(node.type);

    // 左侧「+」：文字 / 上传 / AI 绘画·视频 / 音频 与右侧「+」对称
    // 独立工具节点仍不显示左侧加号
    const usePlusInputConnector =
        (node.type === 'gen-image' ||
            node.type === 'gen-video' ||
            node.type === 'input-image' ||
            !isCompactImageWidget) &&
        !isStandaloneCanvasNode(node.type);

    // 折叠叠卡成员：groupOutput 有组、展开组没有 → 隐形锚点（Qiaodoumayi pile-member-anchor）
    const isPileMemberAnchor = Boolean(_groupId && !isInGroup);
    const isExpandedCompactResults = isExpandedCompactResultNode(node);
    const hideSideConnectors = hidesSideConnectorsForNode(node);
    // Ctrl 框选多选（包围框已出现）或展开组内：隐藏单节点「+」，改用包围框右侧「+」/ 组框「+」
    // suppress 只藏连接点与缩放手柄；选中描边（node-selected-border）仍显示
    const hideNodeConnectorsInSelectionGroup = suppressSelectionChrome || isInGroup || isPileMemberAnchor;
    const showSelectedStroke = isSelected;
    // 有画面的媒体节点平时已经无边框。选中再加 1px border 会在 border-box 里把内容挤窄，
    // 视频 object-contain 就会在描边左右露出缝。描边本身画在内容层上，不需要这圈布局边。
    const selectedMediaFrameBorderless =
        showSelectedStroke &&
        view.zoom > 0.25 &&
        !mediaViewportShell &&
        (inputImageBleedChrome ||
            (isCompactImageWidget && hasStableMediaContent) ||
            node.type === 'preview');

    // 图片对比、涂鸦画板、3D 等节点无需连接下游，不显示输出加号与拨盘
    // 内嵌预览绘画节点（compactImageWidget）仍需输出加号，便于连到预览窗口等下游
    // 多图/多视频结果展开态下隐藏左右加号，避免悬停展开卡片时加号弹出并与次卡重叠
    const showOutputConnector =
        !isCompactUiMode &&
        !hideNodeConnectorsInSelectionGroup &&
        !hideSideConnectors &&
        !hidesOutputConnector(node.type);
    const showInputPlusConnector =
        !isCompactUiMode &&
        usePlusInputConnector &&
        !hideNodeConnectorsInSelectionGroup &&
        !hideSideConnectors;
    connectorScaleKeepActiveRef.current = Boolean(
        !hideSideConnectors && (isSelected || showConnectionDial),
    );
    useLayoutEffect(() => {
        const inputEl = inputConnectorHitRef.current;
        const outputEl = outputConnectorHitRef.current;
        const active = Boolean(
            !hideSideConnectors &&
                (isSelected || showConnectionDial || nodeHoverChromeOnRef.current),
        );
        setConnectorScaleActive(inputEl, active);
        setConnectorScaleActive(outputEl, active);
        return () => {
            setConnectorScaleActive(inputEl, false);
            setConnectorScaleActive(outputEl, false);
        };
    }, [isSelected, showConnectionDial, showInputPlusConnector, showOutputConnector, hideSideConnectors]);

    const isForwardConnecting =
        !!connectingSource || (multiConnectingSourceIds?.length ?? 0) > 0;
    const isReverseConnecting =
        !!connectingTarget || (multiConnectingTargetIds?.length ?? 0) > 0;
    const isThisNodeConnectingSource =
        connectingSource === node.id || (multiConnectingSourceIds?.includes(node.id) ?? false);
    const isThisNodeConnectingTarget =
        connectingTarget === node.id || (multiConnectingTargetIds?.includes(node.id) ?? false);
    /**
     * 拉线只点亮当前吸附目标的左右「+」，不要用 connectingSource 真值给所有兄弟节点加 is-active。
     */
    const isConnectDropTarget =
        connectWireHoverActive &&
        (isForwardConnecting || isReverseConnecting) &&
        !isThisNodeConnectingSource &&
        !isThisNodeConnectingTarget;
    const inputPlusDropActive = isConnectDropTarget;
    const outputPlusDropActive = isConnectDropTarget;

    /** 已从本节点右侧「+」拉出预览线时隐藏该「+」，避免与线重叠 */
    const hideOutputPlusWhileDraggingWire = isThisNodeConnectingSource;
    /** 已从本节点左侧「+」反向拉线时隐藏左侧「+」 */
    const hideInputPlusWhileDraggingWire = isThisNodeConnectingTarget;
    /** 拖动节点时同步隐藏左右「+」，避免加号跟着节点跑 */
    const hideConnectorsWhileNodeDragging = isNodeDragging;
    const hideOutputPlusChrome = hideOutputPlusWhileDraggingWire || hideConnectorsWhileNodeDragging;
    const hideInputPlusChrome = hideInputPlusWhileDraggingWire || hideConnectorsWhileNodeDragging;

    /**
     * 连线「+」命中区：与旧版本地缓存一致保持可悬停（.connector:hover 控制显隐），
     * 折叠/隐图后节点主体可能无法先触发 nodeHoverChrome，若此处也 gate 则无法拉线。
     */
    const outputConnectorHitPointerEvents =
        hideOutputPlusChrome || blockConnectorInteractions ? 'none' : 'auto';
    const inputConnectorHitPointerEvents =
        hideInputPlusChrome || blockConnectorInteractions ? 'none' : 'auto';

    const preferOssDomDisplay = canvasNodePrefersOssDomDisplay(node);

    /** 拉线邻近 3D 倾斜时外层须保持 2D translate，否则选中态 translate3d 会压平 preserve-3d 子层 */
    const connectWireTiltActive =
        enableConnectWireTilt && connectWireHoverActive && node.type !== 'custom-agent';
    const referencePickActive = Boolean(compactRefCanvasPickTargetId);
    const referencePickIsTarget = compactRefCanvasPickTargetId === node.id;
    const referencePickIsCandidate =
        referencePickActive && !referencePickIsTarget && compactRefCanvasPickEligible;
    const referencePickRole = !referencePickActive
        ? undefined
        : referencePickIsTarget
          ? 'target'
          : compactRefCanvasPickSelected
            ? 'selected'
          : referencePickIsCandidate
            ? 'candidate'
            : 'blocked';
    const referencePickLabel =
        sanitizeCanvasDisplayText(node.nodeName) ||
        CANONICAL_NODE_HEADER_LABELS[node.type] ||
        (node.type === 'gen-speech' ? 'Audio' : '节点');
    // 悬浮提示词面板打开时外层始终 2D translate，避免拉线 hover 切换 translate3d↔translate 造成整框闪跳
    // 有图上传 / 紧凑绘画·视频：选中勿强制 translate3d，合成层切换会在圆角裁切处压出一圈内凹黑边
    const preferTranslate3dPosition =
        !hasOpenGenPromptPanel &&
        (isNodeDragging ||
            isAgentExpanded ||
            (isSelected && !(inputImageBleedChrome || isCompactImageWidget))) &&
        !connectWireTiltActive && !referencePickActive;

    // 框选组层拖动：仅当 DOM 仍挂在组层下才冻锚点（delta 由父层承担）。
    // API 回传重挂后旧壳已断开：若仍读锚点会钉在起点，而包围框带着 delta → 漂移。
    // 此时改读 live（锚点+delta 的世界坐标），与 chrome 对齐，直到 rAF 补收养。
    // 普通拖拽：Map 有值时无论 isNodeDragging 是否已同步进本帧 props，
    // 都必须优先生效，避免重渲染用旧 node.x/y 把节点拉回导致框选拖动飘逸。
    const groupDragAnchor = shouldFreezeBoxSelectDragGroupAnchor(node.id)
        ? getBoxSelectDragGroupAnchor(node.id)
        : null;
    const nodeDragLivePos = groupDragAnchor ?? getCanvasNodeDragLivePosition(node.id);
    const nodePositionX = nodeDragLivePos?.x ?? node.x;
    const nodePositionY = nodeDragLivePos?.y ?? node.y;
    /** 空态比例改框：与提示词壳同款 300ms 伸展；拖动中强制关闭避免残影 */
    const viewportSizeTransition =
        !expandSourceHidden &&
        !isNodeDragging &&
        viewportSizeTransitionArmed
            ? COMPACT_GEN_VIEWPORT_SIZE_TRANSITION
            : undefined;
    return (
        <div
            ref={nodeRef}
            data-node-id={node.id}
            data-compact-results-owner={isExpandedCompactResults ? 'true' : undefined}
            data-node-type={node.type}
            data-canvas-generating-media={nodeLocalGenerating ? 'true' : undefined}
            data-canvas-strict-in-view={canvasStrictInView ? 'true' : 'false'}
            data-canvas-pan-paint={panPaintKeep ? 'keep' : 'skip'}
            data-oss-dom-display={preferOssDomDisplay ? 'true' : undefined}
            data-render-quality={renderQuality}
            data-preview-collapsed={isPreviewCollapsed ? 'true' : undefined}
            data-pile-member-anchor={isPileMemberAnchor ? 'true' : undefined}
            data-box-select-stack-anim-hidden={stackAnimHidden ? 'true' : undefined}
            aria-hidden={isPileMemberAnchor || stackAnimHidden ? true : undefined}
            data-has-image={
                inputImageBleedChrome || (isCompactImageWidget && hasStableMediaContent)
                    ? 'true'
                    : undefined
            }
            data-highlighted={
                ((node.type === 'input-image' ||
                    node.type === 'gen-image' ||
                    node.type === 'gen-video') &&
                    (node.settings as Record<string, unknown>)?.highlighted)
                    ? 'true'
                    : undefined
            }
            data-color-pins={parseColorPins(node).join(' ') || undefined}
            data-node-selected={isSelected ? 'true' : undefined}
            data-node-dial-open={showConnectionDial ? 'true' : undefined}
            data-canvas-persistent-media={
                persistQiaodoumayiMedia && isSelected && !qiaodoumayiToolMedia ? 'true' : undefined
            }
            data-upload-shell-cover={keepUploadShellAboveFull ? 'true' : undefined}
            data-canvas-tool-media={qiaodoumayiToolMedia ? 'true' : undefined}
            data-gen-prompt-panel-open={hasOpenGenPromptPanel ? 'true' : undefined}
            data-reference-pick-role={referencePickRole}
            className={`absolute rounded-2xl group flex flex-col node-wrapper node-move-cursor render-quality-${renderQuality} ${mountFadeOnRef.current && !mountFadeFinishedRef.current ? 'node-mount-fade-in' : ''} ${
                mediaViewportShell ? 'media-viewport-shell media-offscreen' : ''
            } ${
                (nodeHasOpenDropdown || suppressInputImageHoverUi) ? 'node-wrapper-has-open-dropdown' : ''
            } ${connectWireTiltActive ? 'node-connect-wire-hover' : ''} ${
                isConnectDuplicateBlocked ? 'node-connect-duplicate-blocked' : ''
            } ${
                enableConnectWireMarquee && connectEdgeGlowOn && connectEdgeGlowMode === 'commit' ? 'node-connect-edge-glow' : ''
            } ${
                isPreviewCollapsed ? 'group-preview-collapsed' : ''
            } ${
                isPileMemberAnchor ? 'pile-member-anchor' : ''
            } ${
                stackAnimHidden ? 'box-select-stack-anim-hidden' : ''
            } ${
                showSelectedStroke ? `${selectedMediaFrameBorderless ? '!border-0' : 'border'} node-selected-border` : (
                    // 图片输入节点有图时：正常缩放(zoom>25%)边框不可见；缩小后(zoom<=25%)恢复边框以便可见
                    // 默认 1px 描边对齐侧边工具栏：暗色 rgba(255,255,255,0.06) / 亮色 rgba(0,0,0,0.18)
                    // 绘画/视频紧凑节点保留外层细描边（不再 !border-0）
                    (node.type === 'input-image' && node.content && view.zoom <= 0.25)
                        ? (isDark ? 'border border-[rgba(255,255,255,0.06)]' : 'border border-[rgba(0,0,0,0.18)]')
                        : mediaViewportShell
                            ? (isDark ? 'border border-[rgba(255,255,255,0.06)]' : 'border border-[rgba(0,0,0,0.18)]')
                            : (inputImageBleedChrome ||
                                  (isCompactImageWidget && hasStableMediaContent) ||
                                  node.type === 'preview') &&
                              view.zoom > 0.25
                                ? '!border-0'
                                : (isDark ? 'border border-[rgba(255,255,255,0.06)]' : 'border border-[rgba(0,0,0,0.18)]')
                )
            } ${
                mediaViewportShell
                    ? (isDark ? 'bg-[#1f1f1f]' : 'bg-white')
                    : (inputImageBleedChrome || isCompactImageWidget) && view.zoom > 0.25
                        ? '!bg-transparent'
                        : (isDark ? 'bg-[#1f1f1f]' : 'bg-white')
            } ${isNodeDragging ? 'node-move-cursor-dragging node-dragging-self' : ''} ${
                isCanvasNodeSelectionChromeHidden(node.id) ? 'node-selection-hidden' : ''
            }`}
            data-connect-glow-side={enableConnectWireMarquee && connectEdgeGlowOn ? connectEdgeGlowSide : undefined}
            style={{
                // 【合成层优化】只有「正在拖 / 选中 / 视口交互」的节点才用 translate3d 强制独立合成层；
                // 其余节点用 2D translate，让浏览器自行决定是否提层（layer squashing），
                // 避免 200+ 节点时常驻几百个合成层，浪费 GPU 显存且首次栅格化慢。
                // 拉线 3D 倾斜期间改用 2D translate：外层 translate3d 会破坏 tilt-host 的 preserve-3d。
                // 拖动中 mousemove 会直写 el.style.transform；此处仍保留 node.x/y 作初始锚点，避免 mousedown 帧无 transform 闪到 (0,0)。
                // 空态比例过渡改用 left/top，与 width/height 同走布局线程；
                // 底边中心锚点因此逐帧严格不变，悬浮提示词不会因 transform/布局不同步而抖动。
                transform: viewportSizeTransitionArmed
                    ? 'translate(0px, 0px)'
                    : preferTranslate3dPosition
                      ? `translate3d(${nodePositionX}px, ${nodePositionY}px, 0)`
                      : `translate(${nodePositionX}px, ${nodePositionY}px)`,
                left: viewportSizeTransitionArmed ? nodePositionX : undefined,
                top: viewportSizeTransitionArmed ? nodePositionY : undefined,
                perspective: connectWireTiltActive ? `${getConnectHoverPerspective()}px` : undefined,
                ...(connectWireTiltActive ? { transformStyle: 'preserve-3d' as const } : {}),
                width: effectiveNodeWidth,
                height: effectiveNodeHeight,
                zIndex: nodeStackZIndex,
                overflow: 'visible',
                // 亮色主题：节点无投影（描边见 class / CSS）
                // 媒体选中描边由 .canvas-node-selection-frame / CSS 紧贴智能包边，勿在此写死 none 盖掉
                boxShadow:
                    showSelectedStroke &&
                    (node.type === 'input-image' ||
                        node.type === 'gen-image' ||
                        node.type === 'gen-video')
                        ? undefined
                        : isDark
                          ? undefined
                          : 'none',
                // 图片输入有图 bleed 时清边框；绘画/视频紧凑节点保留默认细描边
                ...(inputImageBleedChrome ? { border: 'none' } : {}),
                // 【性能优化】拖动时提示浏览器优化 transform 性能
                // Leave the idle value unset so CSS can pre-promote only the
                // node under the pointer. This avoids a compositor layer swap
                // on mousedown (the visible one-frame black flash) without
                // keeping hundreds of nodes in GPU layers permanently.
                willChange: isNodeDragging ? 'transform' : undefined,
                // 【第二阶段优化】CSS containment：固定为 layout + style，不再加 paint（paint 会裁掉盒外 UI）。
                // 不在本层使用 content-visibility / contain-intrinsic-size：加在整节点壳上时，浏览器会把
                // 绝对定位在盒外的删除钮、左右「+」命中区一并裁进 intrinsic 盒或跳过绘制，导致叉/+ 显示异常。
                contain: 'layout style',
                // 已挂载的节点始终保留命中能力。canvasStrictInView 只负责媒体轻壳/内容裁剪，
                // 不能再参与 pointer-events：新节点（HD、拖入文件等）创建后的首个可见性快照
                // 可能仍是上一帧，若在这里禁用命中，会出现“节点已经可见、旧节点可拖，
                // 但新节点永远点不到”的状态。真正屏外的节点本身不会被鼠标命中；
                // _expandSourceHidden 仍是明确需要穿透的业务态，继续禁用事件。
                ...(expandSourceHidden
                    ? {
                          opacity: 0,
                          transition: 'none',
                          pointerEvents: 'none' as const,
                      }
                    : {
                          opacity: 1,
                          pointerEvents: 'auto' as const,
                          ...(viewportSizeTransition ? { transition: viewportSizeTransition } : {}),
                      }),
            }}
            onMouseEnter={handleWrapperMouseEnter}
            onMouseMove={handleWrapperMouseMove}
            onMouseLeave={handleWrapperMouseLeave}
            onMouseUp={onNodeMouseUp}
            onPointerDown={(e) => {
                const target = e.target as HTMLElement;
                if (!shouldForwardTouchPointerToNodeMouseDown(e.pointerType, e.button, target)) {
                    return;
                }
                e.preventDefault();
                markCanvasTouchNodeGesture();
                touchNodeMouseForwardAtRef.current = performance.now();
                const deferredHost = target.closest(
                    TOUCH_FORWARD_DEFERRED_HOST_SELECTOR,
                ) as HTMLElement | null;
                (deferredHost ?? e.currentTarget).dispatchEvent(
                    new MouseEvent('mousedown', {
                        bubbles: true,
                        cancelable: true,
                        view: window,
                        button: 0,
                        buttons: 1,
                        clientX: e.clientX,
                        clientY: e.clientY,
                        ctrlKey: e.ctrlKey,
                        metaKey: e.metaKey,
                        altKey: e.altKey,
                        shiftKey: e.shiftKey,
                    }),
                );
            }}
            onMouseDownCapture={(e) => {
                if (referencePickActive) return;
                const target = e.target as HTMLElement;
                const captureIntent = resolveNodeShellMouseDownCaptureIntent({
                    button: e.button,
                    nodeDragBlocked: isNodeDragBlockedNow(e.currentTarget as HTMLElement),
                    target,
                    nodeType: node.type,
                    shiftKey: e.shiftKey,
                    agentBlankTextarea: resolveAgentBodyBlankTextarea(
                        target,
                        node.type,
                        e.clientX,
                        e.clientY,
                    ),
                });
                if (captureIntent.type === 'agent-blank') {
                    e.preventDefault();
                    e.stopPropagation();
                    startAgentTextareaBlankDeferredDrag(
                        e,
                        e.currentTarget as HTMLElement,
                        captureIntent.textarea,
                    );
                    return;
                }
                if (captureIntent.type === 'long-press') {
                    startInputLongPressDrag(e, e.currentTarget as HTMLElement);
                }
            }}
            onMouseDown={(e) => {
                const downTarget = e.target as HTMLElement;
                const nodeDragBlocked = isNodeDragBlockedNow(e.currentTarget as HTMLElement);
                const intent = resolveNodeShellMouseDownIntent({
                    isTrusted: e.nativeEvent.isTrusted,
                    echoElapsedMs: performance.now() - touchNodeMouseForwardAtRef.current,
                    button: e.button,
                    ctrlKey: e.ctrlKey,
                    metaKey: e.metaKey,
                    target: downTarget,
                    nodeId: node.id,
                    nodeType: node.type,
                    nodeDragBlocked,
                    focusEditTargetGenNodeId,
                    isFocusEditTargetGenNode,
                    isCompactImageWidget,
                    focusEditActiveSourceNodeId,
                    isValidFocusEditSource: Boolean(
                        focusEditTargetGenNodeId &&
                            isValidCompactRefCanvasPickSource(node, focusEditTargetGenNodeId),
                    ),
                    storyboardCanvasPickBoardId,
                    compactRefCanvasPickTargetId,
                    compactRefCanvasPickEligible,
                    isAudioStripNode,
                    isGenSpeechAudioStrip,
                    isGenMusicAudioStrip,
                    globalCanvasDoodleBrushOrEraser,
                });
                if (intent.type === 'echo' || intent.type === 'pass') return;
                if (intent.type === 'stop') {
                    e.stopPropagation();
                    return;
                }
                if (intent.type === 'focus-edit-open-prompt') {
                    e.stopPropagation();
                    onFocusEditOpenTargetPrompt?.(node.id);
                    return;
                }
                if (intent.type === 'focus-edit-deferred') {
                    e.stopPropagation();
                    startFocusEditDeferredInteraction(
                        e,
                        e.currentTarget as HTMLElement,
                        intent.mode,
                        intent.wasNewSource,
                    );
                    return;
                }
                if (intent.type === 'storyboard-pick') {
                    e.stopPropagation();
                    e.preventDefault();
                    if (intent.action === 'cancel') onStoryboardCanvasPickCancel?.();
                    else onStoryboardCanvasPickPickedNode?.(node.id);
                    return;
                }
                if (intent.type === 'reference-pick') {
                    bindReferencePickClick({
                        start: { x: e.clientX, y: e.clientY },
                        slopPx: REFERENCE_PICK_PAN_SLOP_PX,
                        onClick: () => {
                            if (intent.shouldCancel) onCompactRefCanvasPickCancel?.();
                            else onCompactRefCanvasPickedNode?.(node.id);
                        },
                    });
                    e.preventDefault();
                    return;
                }
                if (intent.type === 'deferred-audio-wave') {
                    e.stopPropagation();
                    startAudioWaveformDeferredNodeDrag(e, e.currentTarget as HTMLElement);
                    return;
                }
                if (intent.type === 'deferred-text-overlay') {
                    e.stopPropagation();
                    startTextNodeDragOverlayDeferredDrag(e, e.currentTarget as HTMLElement);
                    return;
                }
                if (intent.type === 'deferred-compact-preview') {
                    e.stopPropagation();
                    startCompactGenPreviewDeferredNodeDrag(e, e.currentTarget as HTMLElement);
                    return;
                }
                onNodeMouseDown(e);
            }}
            onDoubleClick={(e) => {
                // 检查是否点击在交互元素上（如下载按钮），如果是则阻止全屏
                const target = e.target as HTMLElement;
                if (isNodeShellNodeNameLabelHit(target)) {
                    e.preventDefault();
                    e.stopPropagation();
                    nodeTitleRef.current?.startEditing();
                    return;
                }
                // 图片输入「文字编辑」面板内：不打开大图灯箱
                if (isNodeShellTextEditPanelHit(target) || isNodeShellSideToolHit(target)) {
                    e.preventDefault();
                    e.stopPropagation();
                    return;
                }
                if (isNodeShellDownloadControlHit(target)) {
                    e.preventDefault();
                    e.stopPropagation();
                    return;
                }
                
                // 【修复】预览节点由 PreviewNodeInline 内部处理双击（含多图选中索引），此处不处理，避免异步覆盖导致显示错误图片
                if (node.type === 'preview') return;
                // 图片输入节点完整壳有自己的本地缓存原图/OSS 隔离灯箱逻辑；
                // 轻壳模式下 InputImageNode 未挂载，外层需要兜底处理双击，否则命中会丢失。
                if (node.type === 'input-image' && renderQuality === 'high') return;
                // 紧凑生图/视频：预览区由 GenImageVideoNodeInline 处理多版本灯箱，避免全局 OSS/历史覆盖当前主图
                // 【修复】但节点内部若无版本（__handledByNode 未标记），则事件冒泡回来，此处降级处理以避免双击弹出画布右键菜单
                if (isCompactImageWidget && (e.nativeEvent as MouseEvent & { __handledByNode?: boolean }).__handledByNode) {
                    return;
                }
                // 紧凑生图/视频：生成中或失败占位无展示内容时，阻止双击冒泡到画布菜单
                if (isCompactImageWidget && (node.isGenerating || node.errorMsg)) {
                    e.stopPropagation();
                    e.preventDefault();
                    return;
                }
                if (isCompactImageWidget && !node.content && !getGenNodeOssOriginalUrl(node)) {
                    const st = (node.settings || {}) as Record<string, unknown>;
                    const hasOssRemote =
                        typeof st._ossRemoteUrl === 'string' &&
                        /^https?:\/\//i.test(String(st._ossRemoteUrl).trim());
                    if (!hasOssRemote) {
                        e.stopPropagation();
                        e.preventDefault();
                        return;
                    }
                }
                
                // 功能：双击图片、视频或音频节点显示预览弹窗
                // 支持 input-image, video-input, gen-image, gen-video, rh-app, rh-comfy, jimeng-super-resolution, topaz-upscale, fal-rembg, layer-decomposition 节点（preview 已在上方排除）
                const isImageNode = node.type === 'input-image' || node.type === 'gen-image' || node.type === 'gen-video' || node.type === 'rh-app' || node.type === 'rh-comfy' || node.type === 'jimeng-super-resolution' || node.type === 'topaz-upscale' || node.type === 'image-wash' || node.type === 'image-upscale' || node.type === 'fal-rembg' || node.type === 'virtual-try-on' || node.type === 'video-relight' || node.type === 'layer-decomposition';
                const isVideoNode = node.type === 'video-input';
                
                if ((isImageNode || isVideoNode) && node.content && setLightboxItem) {
                    e.stopPropagation();
                    
                    const isVideoUrl = (url: string) => {
                        if (!url) return false;
                        if (url.startsWith('data:video')) return true;
                        if (url.includes('force_video_display=true')) return true;
                        const ext = url.split('.').pop()?.split('?')[0].toLowerCase();
                        return ['mp4', 'webm', 'ogg', 'mov'].includes(ext || '');
                    };
                    const isAudioUrl = (url: string) => {
                        if (!url) return false;
                        if (url.startsWith('data:audio')) return true;
                        const ext = url.split('.').pop()?.split('?')[0].toLowerCase();
                        return ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac'].includes(ext || '');
                    };
                    const mediaType = node.type === 'input-image'
                        ? getInputImageNodeMediaType(node) ?? (isVideoUrl(node.content) ? 'video' : isAudioUrl(node.content) ? 'audio' : 'image')
                        : (isVideoUrl(node.content) ? 'video' : isAudioUrl(node.content) ? 'audio' : 'image');
                    const settings = node.settings || {};
                    const st = settings as Record<string, unknown>;
                    // settings 若包含 _contentAssetId 键（含显式 undefined）则以 settings 为准，避免浅合并遗留顶层旧 ID
                    const effectiveContentAssetId = Object.prototype.hasOwnProperty.call(st, '_contentAssetId')
                        ? (typeof st._contentAssetId === 'string' && st._contentAssetId ? st._contentAssetId : undefined)
                        : node._contentAssetId;
                    const effectivePreviewMjAssetIds = Object.prototype.hasOwnProperty.call(st, '_previewMjAssetIds')
                        ? (Array.isArray(st._previewMjAssetIds)
                            ? (st._previewMjAssetIds as (string | undefined)[])
                            : undefined)
                        : node._previewMjAssetIds;
                    const multiImages = (settings.mjImages || settings.previewMjImages || settings.batchImages) as string[] | undefined;
                    
                    // 双击查看原图：图片输入轻壳与完整壳共用 inputImageLightbox 解析（OSS / 本地缓存分离）
                    (async () => {
                        if (mediaType === 'image') stashUploadLightboxMotion(node.id);
                        // 紧凑绘画/视频轻壳：完整 GenImageVideoNodeInline 未挂载，必须走多结果主图配对，
                        // 禁止用 node.content（常为 thumbnails/）或标量最新 _ossRemoteUrl 直接开灯箱。
                        if (
                            (node.type === 'gen-image' || node.type === 'gen-video') &&
                            mediaType === 'image'
                        ) {
                            try {
                                const {
                                    resolveCompactGenMainDisplayOriginalUrl,
                                    buildCompactGenNodeLightboxPayload,
                                    pickCompactOssOriginalUrl,
                                    pickCompactOssVideoPlaybackUrl,
                                } = await import('../../utils/compactGenVersions');
                                const { getCanvasGenNodeThumbSyncUrl } = await import(
                                    '../../utils/canvasNodeThumbUrl'
                                );
                                const {
                                    getGenNodeOssVideoPlaybackUrl,
                                    isLikelyImageDisplayUrl,
                                } = await import('../../utils/globalOssMaterial');
                                const liveDisplay =
                                    getCanvasGenNodeThumbSyncUrl(node) ||
                                    (typeof node.content === 'string' ? node.content.trim() : '') ||
                                    '';
                                const resolved = resolveCompactGenMainDisplayOriginalUrl(
                                    node,
                                    liveDisplay,
                                );
                                // 轻壳 gen-video：封面 mediaType 常为 image，但仍须开 videos/ 播放链
                                if (node.type === 'gen-video') {
                                    const videoUrl =
                                        pickCompactOssVideoPlaybackUrl(
                                            getGenNodeOssVideoPlaybackUrl(node),
                                            resolved.entry?.ossRemoteUrl,
                                            resolved.entry?.originalUrl,
                                            typeof (node.settings as Record<string, unknown> | undefined)
                                                ?._ossRemoteUrl === 'string'
                                                ? String(
                                                      (node.settings as Record<string, unknown>)
                                                          ._ossRemoteUrl,
                                                  ).trim()
                                                : '',
                                        ) || '';
                                    if (videoUrl && !/\/thumbnails\//i.test(videoUrl)) {
                                        const poster =
                                            (liveDisplay && isLikelyImageDisplayUrl(liveDisplay)
                                                ? liveDisplay
                                                : '') || undefined;
                                        setLightboxItem({
                                            id: `${node.id}_lightbox`,
                                            url: videoUrl,
                                            type: 'video',
                                            originalUrl: videoUrl,
                                            prompt: (node.prompt || '').trim(),
                                            modelName: String(
                                                (node.settings as Record<string, unknown> | undefined)
                                                    ?.modelName ||
                                                    (node.settings as Record<string, unknown> | undefined)
                                                        ?.modelId ||
                                                    '',
                                            ),
                                            time: '',
                                            status: 'completed',
                                            progress: 100,
                                            _ossRemoteUrl: videoUrl,
                                            _globalOssUrlOnly: true,
                                            ossUploaded: true,
                                            preferDisplayUrls: true,
                                            ...(poster ? { videoPosterUrl: poster } : {}),
                                        });
                                        if (setLightboxOpen) setLightboxOpen(true);
                                        return;
                                    }
                                }
                                const paired =
                                    (resolved.originalUrl &&
                                    !/\/thumbnails\//i.test(resolved.originalUrl)
                                        ? resolved.originalUrl
                                        : '') ||
                                    pickCompactOssOriginalUrl(
                                        resolved.entry?.ossRemoteUrl,
                                        resolved.entry?.originalUrl,
                                        liveDisplay,
                                    );
                                if (paired && !/\/thumbnails\//i.test(paired) && node.type !== 'gen-video') {
                                    setLightboxItem({
                                        id: `${node.id}_lightbox`,
                                        url: paired,
                                        type: 'image',
                                        originalUrl: paired,
                                        prompt: (node.prompt || '').trim(),
                                        modelName: String(
                                            (node.settings as Record<string, unknown> | undefined)
                                                ?.modelName ||
                                                (node.settings as Record<string, unknown> | undefined)
                                                    ?.modelId ||
                                                '',
                                        ),
                                        time: '',
                                        status: 'completed',
                                        progress: 100,
                                        _ossRemoteUrl: paired,
                                        _globalOssUrlOnly: true,
                                        ossUploaded: true,
                                        preferDisplayUrls: true,
                                    });
                                    if (setLightboxOpen) setLightboxOpen(true);
                                    return;
                                }
                                const payload = await buildCompactGenNodeLightboxPayload(node, {
                                    displayFallbackUrl: liveDisplay || undefined,
                                    isVideoNode: node.type === 'gen-video',
                                });
                                if (
                                    String(payload.url || '').trim() ||
                                    String(payload.originalUrl || '').trim()
                                ) {
                                    setLightboxItem(payload);
                                    if (setLightboxOpen) setLightboxOpen(true);
                                    return;
                                }
                            } catch (err) {
                                console.warn(
                                    '[CanvasNodeWrapper] 紧凑绘画灯箱主图配对失败，回退通用路径:',
                                    err,
                                );
                            }
                        }

                        if (node.type === 'input-image' && mediaType === 'image') {
                            try {
                                const { buildInputImageLightboxPayload } = await import(
                                    '../../utils/inputImageLightbox'
                                );
                                const payload = await buildInputImageLightboxPayload(node, {
                                    displayHintUrl:
                                        typeof node.content === 'string' ? node.content : undefined,
                                });
                                if (payload?.url) {
                                    setLightboxItem({
                                        ...payload,
                                        id: node.id,
                                        type: 'image',
                                    });
                                    if (setLightboxOpen) setLightboxOpen(true);
                                    return;
                                }
                            } catch (err) {
                                console.warn(
                                    '[CanvasNodeWrapper] input-image 灯箱解析失败，回退 blob:',
                                    err,
                                );
                            }
                        }

                        let urlForLightbox = node.type === 'input-image' && mediaType === 'video'
                            ? pickInputImageVideoPlayUrl(node) || node.content as string
                            : node.content as string;
                        let mjImagesForLightbox: string[] | undefined = multiImages && multiImages.length > 1 ? multiImages : undefined;
                        const relPath = st._compactOriginalRelPath as string | undefined;
                        let imageResolvedViaMapping = false;

                        if (mediaType === 'image') {
                            const { getFullBlobUrlForDisplayUrl } = await import('../../utils/helpers');
                            const isMultiThumb = !!(multiImages && multiImages.length > 1);

                            if (!isMultiThumb && urlForLightbox.startsWith('blob:')) {
                                const mapped = await getFullBlobUrlForDisplayUrl(
                                    urlForLightbox,
                                    effectiveContentAssetId ?? null,
                                    relPath ?? null
                                );
                                if (mapped) {
                                    urlForLightbox = mapped;
                                    imageResolvedViaMapping = true;
                                }
                            } else if (isMultiThumb && multiImages && effectivePreviewMjAssetIds) {
                                const resolvedList: string[] = [];
                                for (let i = 0; i < multiImages.length; i++) {
                                    const thumb = multiImages[i];
                                    if (thumb?.startsWith('blob:')) {
                                        const one = await getFullBlobUrlForDisplayUrl(
                                            thumb,
                                            effectivePreviewMjAssetIds[i] ?? null,
                                            relPath ?? null
                                        );
                                        resolvedList.push(one || thumb);
                                    } else {
                                        resolvedList.push(thumb || '');
                                    }
                                }
                                const fullList = resolvedList.filter(Boolean);
                                if (fullList.length > 0) {
                                    urlForLightbox = fullList[0];
                                    mjImagesForLightbox = fullList.length > 1 ? fullList : mjImagesForLightbox;
                                    imageResolvedViaMapping = true;
                                }
                            }

                            if (
                                !imageResolvedViaMapping &&
                                (effectiveContentAssetId || (effectivePreviewMjAssetIds && effectivePreviewMjAssetIds.length > 0))
                            ) {
                                const assetIds = effectivePreviewMjAssetIds && effectivePreviewMjAssetIds.length > 0
                                    ? effectivePreviewMjAssetIds
                                    : effectiveContentAssetId ? [effectiveContentAssetId] : [];
                                if (assetIds.length > 0) {
                                    try {
                                        const { localCacheManager } = await import('../../hooks/useCacheDirectory');
                                        const { assetStore } = await import('../../utils/assetStore');
                                        const resolvedUrls: string[] = [];
                                        for (let i = 0; i < assetIds.length; i++) {
                                            const aid = assetIds[i];
                                            if (!aid) {
                                                resolvedUrls.push(multiImages?.[i] || '');
                                                continue;
                                            }
                                            let u: string | null = null;
                                            if (localCacheManager.isAvailable() && localCacheManager.hasAsset(aid)) {
                                                u = await localCacheManager.readAssetAsUrl(aid);
                                            }
                                            if (!u) {
                                                const blob = await assetStore.getAssetBlob(aid);
                                                if (blob) u = URL.createObjectURL(blob);
                                            }
                                            resolvedUrls.push(u || '');
                                        }
                                        const fullList = resolvedUrls.filter(Boolean);
                                        if (fullList.length > 0) {
                                            urlForLightbox = fullList[0];
                                            if (fullList.length > 1) mjImagesForLightbox = fullList;
                                        }
                                    } catch (_) {}
                                }
                            }

                            if (!imageResolvedViaMapping && urlForLightbox.startsWith('blob:')) {
                                const mapped = await getFullBlobUrlForDisplayUrl(urlForLightbox, null, relPath ?? null);
                                if (mapped) urlForLightbox = mapped;
                            }
                        }
                        
                        const wrapperLocalAssetId =
                            (typeof st._localCacheAssetId === 'string' ? st._localCacheAssetId : '') ||
                            effectiveContentAssetId ||
                            (typeof st._contentAssetId === 'string' ? st._contentAssetId : '') ||
                            (typeof st._assetId === 'string' ? st._assetId : '') ||
                            (node as { _contentAssetId?: string })._contentAssetId ||
                            '';
                        if (mediaType === 'image' && wrapperLocalAssetId) {
                            try {
                                const { readLocalOriginalAssetAsUrl } = await import('../../utils/historyLocalAssetResolve');
                                const localOriginalUrlHint =
                                    typeof st._localOriginalUrlHint === 'string' ? st._localOriginalUrlHint : undefined;
                                const fromLocal = await readLocalOriginalAssetAsUrl(
                                    wrapperLocalAssetId,
                                    localOriginalUrlHint
                                );
                                if (fromLocal) {
                                    urlForLightbox = fromLocal;
                                }
                            } catch (err) {
                                console.warn('[CanvasNodeWrapper] 本地原图灯箱读取失败:', err);
                            }
                        }

                        const lightboxData = {
                            id: node.id,
                            url: urlForLightbox,
                            originalUrl: urlForLightbox,
                            type: mediaType,
                            mjImages: mjImagesForLightbox,
                            _assetId: wrapperLocalAssetId || undefined,
                            preferDisplayUrls: false,
                        };
                        setLightboxItem(lightboxData);
                        if (setLightboxOpen) setLightboxOpen(true);
                    })();
                    return;
                }
                
                // 紧凑绘画/视频：未在预览区处理时，交给 canvas-bg → handleNodeDoubleClick（标题栏双击等）
                if (isCompactImageWidget) {
                    return;
                }

                // 对于其他节点，阻止双击事件冒泡到画布
                e.stopPropagation();
            }}
        >
            {/* 倾斜 transform 由 writeConnectWireTiltDom 直写（每帧变化，勿走 React state） */}
            <div
                ref={connectTiltHostRef}
                data-connect-tilt-host=""
                data-node-drag-lift=""
                data-connect-tilt-enabled={enableConnectWireTilt ? 'true' : 'false'}
                className={`node-connect-tilt-host relative flex min-h-0 w-full flex-1 flex-col${
                    connectWireTiltActive ? ' node-connect-tilt-host--active' : ''
                }`}
                style={connectWireTiltActive ? { transformStyle: 'preserve-3d' } : undefined}
            >
            {showSelectedStroke && (
                <div className="node-reflective-border" aria-hidden="true" />
            )}
            {/* 删除叉叉：与选中描边同级且 z>5，圆心压在右上角描边上（勿放入下方 z-[1] 内容层） */}
            {showNodeDeleteButton && (
            <div
                data-node-hover-chrome-body
                data-node-delete-chrome
                onMouseEnter={handleNodeHoverChromeEnter}
                onMouseLeave={handleNodeHoverChromeBodyLeave}
                className={`absolute z-[20] transition-opacity duration-200 ease-out${useFloatScaleChrome ? ' node-float-chrome' : ''}`}
                style={{
                    top: useFloatScaleChrome ? 'calc(-10px - var(--float-offset, 12px))' : '-10px',
                    right: '-10px',
                    opacity: useFloatScaleChrome ? undefined : zoomBandUiOpacity,
                    transformOrigin: 'top right',
                }}
            >
                <button
                    type="button"
                    data-node-delete-button
                    aria-label={tUi("删除节点")}
                    title={tUi("删除节点")}
                    onClick={(e) => { e.stopPropagation(); onDeleteNode(); }}
                    className={`p-1 rounded-full shadow border opacity-0 pointer-events-none group-hover:pointer-events-auto focus-visible:pointer-events-auto focus-visible:opacity-100 scale-90 hover:scale-100 cursor-pointer ${
                        isDark
                            ? 'bg-zinc-800 text-zinc-400 hover:text-red-500 hover:bg-zinc-700 border-zinc-700'
                            : 'bg-zinc-100 text-zinc-500 hover:text-red-500 hover:bg-zinc-200 border-zinc-300'
                    }`}
                    style={{ visibility: isCanvasPanning ? 'hidden' : 'visible' }}
                    onMouseDown={(e) => e.stopPropagation()}
                >
                    <X size={12} />
                </button>
            </div>
            )}
            <CanvasNodeStatusChrome node={node} isDark={isDark}
                isGenerationTimerActive={isGenerationTimerActive} showCanvasGenerationTimer={showCanvasGenerationTimer}
                clipboardPromptReplaceTipNonce={clipboardPromptReplaceTipNonce} zoomBandUiOpacity={zoomBandUiOpacity}
                useFloatScaleChrome={useFloatScaleChrome}>
            <CanvasNodeTitle ref={nodeTitleRef} node={node} visible={showNodeLabelChrome}
                isDark={isDark} width={effectiveNodeWidth} isPaintToolMode={isPaintToolMode}
                useFloatScaleChrome={useFloatScaleChrome} updateNode={updateNode}
                hideAllInputImagePreviews={hideAllInputImagePreviews}
                inputImageLocalPreviewHidden={inputImageLocalPreviewHidden}
                hideMediaResolutionLabelOnLightThumb={hideMediaResolutionLabelOnLightThumb}
                handleNodeHoverChromeEnter={handleNodeHoverChromeEnter}
                handleNodeHoverChromeBodyLeave={handleNodeHoverChromeBodyLeave} />

            {/* 缩放手柄：仅选中/自拖时挂载，未聚焦媒体少 8 个命中层 */}
            {/* 折叠状态下隐藏缩放手柄，防止拖拽导致节点变大 */}
            {/* 多选/框选：不挂载四角/边手柄，避免误触单节点缩放导致连线撕裂、组拖卡顿 */}
            {!node.settings?.isCollapsed && node.type !== 'video-timeline' && !isAudioStripNode && !disableResizeHandles && !suppressSelectionChrome && (isSelected || isNodeDragging) && (<>
            {/* 右下角 */}
            <div 
                className="absolute z-[110] resize-handle resize-handle-corner resize-handle-corner-rb resize-handle-corner-grip resize-handle-corner-grip--se"
                style={{ pointerEvents: isPaintToolMode ? 'none' : undefined }}
                onMouseDown={(e) => { 
                    e.stopPropagation(); 
                    e.preventDefault(); 
                    onStartResize({ horizontal: 'right', vertical: 'bottom' }); 
                }}
            >
                <svg className="node-resize-corner-arc" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
                    <path d="M1.5 17.5 A 16 16 0 0 0 17.5 1.5" fill="none" stroke="currentColor" strokeWidth="2.35" strokeLinecap="round" />
                </svg>
            </div>
            {/* 左下角 */}
            <div 
                className="absolute z-[110] resize-handle resize-handle-corner resize-handle-corner-grip resize-handle-corner-grip--sw"
                style={{ pointerEvents: isPaintToolMode ? 'none' : undefined }}
                onMouseDown={(e) => { 
                    e.stopPropagation(); 
                    e.preventDefault(); 
                    onStartResize({ horizontal: 'left', vertical: 'bottom' }); 
                }}
            >
                <svg className="node-resize-corner-arc" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
                    <path d="M1.5 17.5 A 16 16 0 0 0 17.5 1.5" fill="none" stroke="currentColor" strokeWidth="2.35" strokeLinecap="round" />
                </svg>
            </div>
            {/* 右上角 */}
            <div 
                className="absolute z-[110] resize-handle resize-handle-corner resize-handle-corner-grip resize-handle-corner-grip--ne"
                style={{ pointerEvents: isPaintToolMode ? 'none' : undefined }}
                onMouseDown={(e) => { 
                    e.stopPropagation(); 
                    e.preventDefault(); 
                    onStartResize({ horizontal: 'right', vertical: 'top' }); 
                }}
            >
                <svg className="node-resize-corner-arc" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
                    <path d="M1.5 17.5 A 16 16 0 0 0 17.5 1.5" fill="none" stroke="currentColor" strokeWidth="2.35" strokeLinecap="round" />
                </svg>
            </div>
            {/* 左上角 */}
            <div 
                className="absolute z-[110] resize-handle resize-handle-corner resize-handle-corner-rb resize-handle-corner-grip resize-handle-corner-grip--nw"
                style={{ pointerEvents: isPaintToolMode ? 'none' : undefined }}
                onMouseDown={(e) => { 
                    e.stopPropagation(); 
                    e.preventDefault(); 
                    onStartResize({ horizontal: 'left', vertical: 'top' }); 
                }}
            >
                <svg className="node-resize-corner-arc" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
                    <path d="M1.5 17.5 A 16 16 0 0 0 17.5 1.5" fill="none" stroke="currentColor" strokeWidth="2.35" strokeLinecap="round" />
                </svg>
            </div>
            {/* 右边 - 整条边（避开角落）；涂鸦画板/裁剪框选绘制中时禁用；分镜图表等：仅最右 3px 触发拉伸 */}
            <div 
                className="absolute top-4 right-0 bottom-4 w-4 z-[100] resize-handle resize-handle-side"
                style={{ marginRight: '-4px', pointerEvents: (node.type === 'storyboard-chart-node' || isDoodleDrawing || isPaintToolMode) ? 'none' : undefined }}
                onMouseDown={node.type === 'storyboard-chart-node' ? undefined : (e) => { 
                    e.stopPropagation(); 
                    e.preventDefault(); 
                    onStartResize({ horizontal: 'right', vertical: 'none' }); 
                }}
            >
                {node.type === 'storyboard-chart-node' ? (
                    <div 
                        className="absolute top-0 bottom-0 right-0 w-[3px] resize-handle-side"
                        style={{ pointerEvents: 'auto' }}
                        onMouseDown={(e) => { 
                            e.stopPropagation(); 
                            e.preventDefault(); 
                            onStartResize({ horizontal: 'right', vertical: 'none' }); 
                        }}
                    />
                ) : null}
            </div>
            {/* 左边 - 整条边（避开角落）；涂鸦画板/裁剪框选绘制中时禁用，避免脱手和误触拉伸 */}
            <div 
                className="absolute top-4 left-0 bottom-4 w-4 z-[100] resize-handle resize-handle-side"
                style={{ marginLeft: '-4px', pointerEvents: (isDoodleDrawing || isPaintToolMode) ? 'none' : undefined }}
                onMouseDown={(e) => { 
                    e.stopPropagation(); 
                    e.preventDefault(); 
                    onStartResize({ horizontal: 'left', vertical: 'none' }); 
                }}
            />
            {/* 下边 - 整条边（避开角落）；裁剪框选绘制中时禁用 */}
            <div 
                className="absolute bottom-0 left-4 right-4 h-4 z-[100] resize-handle resize-handle-top-bottom"
                style={{ marginBottom: '-4px', pointerEvents: isPaintToolMode ? 'none' : undefined }}
                onMouseDown={(e) => { 
                    e.stopPropagation(); 
                    e.preventDefault(); 
                    onStartResize({ horizontal: 'none', vertical: 'bottom' }); 
                }}
            />
            </>)}
            {/* 音频长条：仅允许左右拉宽，锁定长条比例；多选/框选同样禁用，避免误触单节点缩放 */}
            {!node.settings?.isCollapsed && isAudioStripNode && !disableResizeHandles && !suppressSelectionChrome && (isSelected || isNodeDragging) && (<>
            <div
                className="absolute top-4 left-0 bottom-4 w-4 z-[100] resize-handle resize-handle-side"
                style={{ marginLeft: '-4px', pointerEvents: isPaintToolMode ? 'none' : undefined }}
                onMouseDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    onStartResize({ horizontal: 'left', vertical: 'none' });
                }}
            />
            <div
                className="absolute top-4 right-0 bottom-4 w-4 z-[100] resize-handle resize-handle-side"
                style={{ marginRight: '-4px', pointerEvents: isPaintToolMode ? 'none' : undefined }}
                onMouseDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    onStartResize({ horizontal: 'right', vertical: 'none' });
                }}
            />
            </>)}
            
            {lightStackBacks > 0 ? (
                <CompactLightStackBacks backs={lightStackBacks} sizes={lightStackSizes} isDark={isDark} />
            ) : null}
            {/* 节点内容容器 - 预览节点也填充容器；图片输入有图时：正常缩放下无边框透明，缩小后恢复 */}
            <div 
                data-node-hover-chrome-body={isGenAiCompactPreviewHoverChrome ? undefined : true}
                data-input-image-content={inputImageBleedChrome ? 'true' : undefined}
                onMouseEnter={isGenAiCompactPreviewHoverChrome ? undefined : handleNodeHoverChromeEnter}
                onMouseLeave={isGenAiCompactPreviewHoverChrome ? undefined : handleNodeHoverChromeBodyLeave}
                className={`${node.type === 'input-image' || node.type === 'custom-agent' || node.type === 'gen-image' || node.type === 'gen-video' || node.type === 'motion-control' || node.type === 'virtual-try-on' || node.type === 'video-relight' || node.type === 'rh-app' || node.type === 'rh-comfy' || node.type === 'preview' || node.type === 'storyboard-chart-node' || node.type === 'global-perspective' || node.type === 'gen-music' || node.type === 'gen-speech' || node.type === 'text-node' || node.type === 'topaz-upscale' || node.type === 'jimeng-super-resolution' || node.type === 'image-wash' || node.type === 'image-upscale' || node.type === 'fal-rembg' || node.type === 'layer-decomposition' || node.type === 'video-timeline' || node.type === 'script-parse' || node.type === 'image-compare' || node.type === 'image-tile' || node.type === 'gen-3d' || node.type === 'world-3d' || node.type === 'three-d-studio' || node.type === 'table-editor-node' ? 'overflow-visible' : 'overflow-hidden'} ${
                    (node.type === 'input-image' || node.type === 'preview' || node.type === 'image-compare' || node.type === 'image-tile' || node.type === 'gen-image' || node.type === 'gen-video' || node.type === 'topaz-upscale' || node.type === 'jimeng-super-resolution' || node.type === 'image-wash' || node.type === 'image-upscale' || node.type === 'fal-rembg' || node.type === 'layer-decomposition' || node.type === 'motion-control' || node.type === 'virtual-try-on' || node.type === 'video-relight' || isCompactImageWidget) ? 'smart-image-container' : ''
                } rounded-2xl flex flex-col w-full relative z-[1] pointer-events-auto ${
                    (node.type === 'gen-image' || node.type === 'gen-video') && !isCompactImageWidget
                        ? 'flex-none h-auto min-h-0'
                        : 'flex-1 h-full'
                } ${
                    (inputImageBleedChrome || isCompactImageWidget || node.type === 'topaz-upscale' || node.type === 'jimeng-super-resolution' || node.type === 'image-wash' || node.type === 'image-upscale' || node.type === 'fal-rembg' || node.type === 'layer-decomposition' || node.type === 'motion-control' || node.type === 'virtual-try-on' || node.type === 'video-relight') && view.zoom > 0.25
                        ? '!bg-transparent !border-0 !outline-none'
                        : `${node.type === 'preview' ? '!border-0 !outline-none ' : ''}${isDark ? 'bg-[#1f1f1f]' : 'bg-white'}`
                }`}
                onDoubleClick={(e) => {
                    // input-image / preview：不阻止冒泡，方便节点内或外层打开 lightbox（打组内双击预览可正常放大）
                    if (node.type === 'input-image' || node.type === 'preview') {
                        return;
                    }
                    // 紧凑绘画/视频：预览区与外层 wrapper 各自处理灯箱，勿在此处截断冒泡
                    if (isCompactImageWidget) {
                        return;
                    }
                    // 对于其他节点，阻止事件冒泡
                    e.stopPropagation();
                }}
                onPointerDown={(e) => {
                    const target = e.target as HTMLElement;
                    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || 
                        target.tagName === 'BUTTON' ||
                        target.isContentEditable || target.closest('input, textarea, select, button, [contenteditable="true"], [role="button"]') ||
                        target.closest('[data-gen-prompt-apply]') ||
                        target.closest('.rh-list-dropdown') ||
                        target.closest('.node-dropdown-button') ||
                        target.closest('.node-dropdown-menu') ||
                        target.closest('[data-model-select-area]') ||
                        target.closest('[data-table-editor-controls]') || target.closest('[data-table-editor-toolbar]')) {
                        e.stopPropagation();
                    }
                }}
                onMouseDown={(e) => {
                    const target = e.target as HTMLElement;
                    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || 
                        target.tagName === 'BUTTON' ||
                        target.isContentEditable || target.closest('input, textarea, select, button, [contenteditable="true"], [role="button"]') ||
                        target.closest('[data-gen-prompt-apply]') ||
                        target.closest('.rh-list-dropdown') ||
                        target.closest('.node-dropdown-button') ||
                        target.closest('.node-dropdown-menu') ||
                        target.closest('[data-model-select-area]') ||
                        target.closest('[data-table-editor-controls]') || target.closest('[data-table-editor-toolbar]')) {
                        e.stopPropagation();
                    }
                }}
            >
                {omitOffscreenMediaContent ? null : (
                    <>
                        {persistQiaodoumayiMedia && !qiaodoumayiToolMedia ? (
                            <div
                                className={`${
                                    (persistLightThumb && node.type !== 'gen-video') ||
                                    keepUploadShellAboveFull
                                        ? `absolute inset-0 z-[2] overflow-hidden rounded-2xl${
                                              keepUploadShellAboveFull ? ' pointer-events-none' : ''
                                          }`
                                        : 'pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-2xl'
                                }`}
                                data-canvas-persistent-media-layer
                                data-canvas-media-clip=""
                                aria-hidden
                            >
                                {node.type === 'input-image' ? (
                                    <CanvasInputImageThumb
                                        enableHoverPlayback={false}
                                        node={node}
                                        isDark={isDark}
                                        boxSelectLightShell={boxSelectLightShell}
                                        matteColor={isDark ? '#1f1f1f' : '#ffffff'}
                                        loadingOverlayActive={qiaodoumayiOverlay.loadingOverlayActive}
                                        onRevealStart={handlePersistentRevealStart}
                                    />
                                ) : node.type === 'gen-image' && node.settings?._tableBatchSnap ? (
                                    <TableBatchFan snapshot={String(node.settings._tableBatchSnap)} isDark={isDark} />
                                ) : (
                                    <CanvasGenMediaThumb
                                        node={node}
                                        isDark={isDark}
                                        boxSelectLightShell={boxSelectLightShell}
                                        enableGenerationNodeAnimation={enableGenerationNodeAnimation}
                                        enableHoverPlayback={false}
                                        loadingOverlayActive={
                                            qiaodoumayiOverlay.loadingOverlayActive ? true : undefined
                                        }
                                        onRevealStart={handlePersistentRevealStart}
                                    />
                                )}
                            </div>
                        ) : null}
                        {/* z-0 绝对层会盖住普通文档流；完整壳必须另开叠层，否则点击提层时底图黑蒙版压在预览上 */}
                        <div className="relative z-[1] flex h-full min-h-0 w-full flex-col">
                            {children}
                            {focusEditTargetGenNodeId &&
                            (focusEditActiveSourceNodeId === node.id ||
                                focusEditAnalyzingNodeId === node.id ||
                                (focusEditAnalyses && focusEditAnalyses.length > 0)) ? (
                                <FocusEditOverlay
                                    analyses={focusEditAnalyses}
                                    isAnalyzing={focusEditAnalyzingNodeId === node.id}
                                    isActiveSource={focusEditActiveSourceNodeId === node.id}
                                    isDark={isDark}
                                    onLevelChange={(markId, level) => onFocusEditLevelChange?.(node.id, markId, level)}
                                    onDismissAnalysis={(markId) => onFocusEditDismissAnalysis?.(node.id, markId)}
                                />
                            ) : null}
                        </div>
                    </>
                )}
                {showShellGenerationOverlay ? (
                    <div
                        className="pointer-events-none absolute inset-0 z-[70] overflow-visible rounded-2xl"
                        data-canvas-shell-generation-overlay
                        style={qiaodoumayiOverlay.style}
                        aria-hidden
                    >
                        <GenerationNodeOverlay
                            seed={node.id}
                            mediaType="image"
                            isDark={isDark}
                            hasUnderlyingContent={false}
                            prompt={
                                String((node.settings as { prompt?: unknown } | undefined)?.prompt || '').trim() ||
                                String(node.prompt || '')
                            }
                        />
                    </div>
                ) : null}
                <CanvasNodeSelectionFrame nodeType={node.type} />
                <CanvasPinFilterRing node={node} />
                <CanvasPinToolbarOverlay node={node} isSelected={isSelected} isDark={isDark} />
            </div>
            
            {/* 左侧输入：叠在内容底层（z-0），隐藏时缩进被主体盖住，悬停从边缘钻出 */}
            {showInputPlusConnector && (
                <div
                    ref={inputConnectorHitRef}
                    className="node-input-connector-hit absolute top-1/2 -translate-y-1/2 right-full z-0 flex h-20 w-20 shrink-0 items-center justify-center touch-none"
                    style={{
                        pointerEvents: inputConnectorHitPointerEvents,
                        visibility: hideInputPlusChrome ? 'hidden' : undefined,
                        transformOrigin: 'right center',
                    }}
                    onMouseEnter={(e) => {
                        handleNodeHoverChromeEnter();
                        handleInputConnectorMagnetEnter(e);
                    }}
                    onMouseMove={handleInputConnectorMouseMove}
                    onMouseLeave={handleInputConnectorMouseLeave}
                    onPointerDown={(e) => handleConnectorGestureStart(e, 'input')}
                >
                    <div className={`qiaodoumayi-node-handle-slide ${inputPlusDropActive ? 'is-active' : ''} ${hideInputPlusChrome ? 'is-force-hidden' : ''}`}>
                    <div
                        ref={inputConnectorFollowElRef}
                        className={`connector connector-left qiaodoumayi-node-handle ${isConnected ? 'connected' : ''} ${inputPlusDropActive ? 'active' : ''}`}
                        role="button"
                        aria-label={tUi("从左侧拖拽连接上游节点")}
                        tabIndex={-1}
                        style={{
                            '--qiaodoumayi-handle-color': isDark ? 'rgb(122 122 122)' : 'rgb(113 113 122)',
                            '--qiaodoumayi-handle-hover-color': isDark ? 'rgb(245 245 245)' : 'rgb(24 24 27)',
                            '--qiaodoumayi-handle-bg': isDark ? 'transparent' : 'rgba(255,255,255,0.94)',
                        } as React.CSSProperties}
                        onMouseUp={onConnectToInput}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <Plus size={22} strokeWidth={2} aria-hidden style={{ pointerEvents: 'none' }} />
                    </div>
                    </div>
                </div>
            )}
            {!isCompactUiMode && !usePlusInputConnector && !hideNodeConnectorsInSelectionGroup && !hideSideConnectors && !isCompactImageWidget && node.type !== 'input-image' && !isStandaloneCanvasNode(node.type) && (
                <div
                    className={`input-point ${isConnected ? 'connected' : ''} ${inputPlusDropActive ? 'active' : ''}`}
                    style={{
                        position: 'absolute',
                        top: '50%',
                        left: '-0.35rem',
                        transform: 'translateY(-50%)',
                        width: '0.6rem',
                        height: '0.6rem',
                        backgroundColor: isConnected ? '#ffffff' : '#52525b',
                        borderRadius: '50%',
                        zIndex: 200,
                        cursor: 'crosshair',
                        pointerEvents: 'auto',
                        opacity: hideInputConnectorDot ? 0 : 1,
                    }}
                    onMouseEnter={handleNodeHoverChromeEnter}
                    onMouseLeave={handleNodeHoverChromeBodyLeave}
                    onPointerDown={(e) => {
                        e.stopPropagation();
                        onBeginConnectGesture?.();
                        onStartConnectFromInput(e as unknown as React.MouseEvent);
                    }}
                    onMouseUp={onConnectToInput}
                />
            )}
            
            {/* 输出连接点：统一放在节点右侧外部，并在悬停时做小范围跟随鼠标位移 */}
            {showOutputConnector && (
                <div
                    ref={outputConnectorHitRef}
                    className="node-output-connector-hit absolute top-1/2 -translate-y-1/2 left-full z-0 flex h-20 w-20 shrink-0 items-center justify-center touch-none"
                    style={{
                        pointerEvents: outputConnectorHitPointerEvents,
                        visibility: hideOutputPlusChrome ? 'hidden' : undefined,
                        transformOrigin: 'left center',
                    }}
                    onMouseEnter={(e) => {
                        handleNodeHoverChromeEnter();
                        handleOutputConnectorMagnetEnter(e);
                    }}
                    onMouseMove={handleOutputConnectorMouseMove}
                    onMouseLeave={handleOutputConnectorMouseLeave}
                    onPointerDown={(e) => handleConnectorGestureStart(e, 'output')}
                >
                    <div className={`qiaodoumayi-node-handle-slide ${outputPlusDropActive ? 'is-active' : ''} ${hideOutputPlusChrome ? 'is-force-hidden' : ''}`}>
                    <div
                        ref={outputConnectorFollowElRef}
                        className={`connector connector-right qiaodoumayi-node-handle ${outputPlusDropActive ? 'active' : ''}`}
                        role="button"
                        aria-label={tUi("从右侧拖拽连接下游节点")}
                        tabIndex={-1}
                        style={{
                            '--qiaodoumayi-handle-color': isDark ? 'rgb(122 122 122)' : 'rgb(113 113 122)',
                            '--qiaodoumayi-handle-hover-color': isDark ? 'rgb(245 245 245)' : 'rgb(24 24 27)',
                            '--qiaodoumayi-handle-bg': isDark ? 'transparent' : 'rgba(255,255,255,0.94)',
                        } as React.CSSProperties}
                        onMouseUp={onConnectToOutput}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <Plus size={22} strokeWidth={2} aria-hidden style={{ pointerEvents: 'none' }} />
                    </div>
                    </div>
                </div>
            )}
            
            {showConnectionDial && !hideSideConnectors && connectionDialOptions && connectionDialOptions.length > 0 && onConnectionDialSelect ? (
                <ConnectionDial
                    visible
                    nodeId={node.id}
                    direction={connectionDialDirection ?? 'output'}
                    options={connectionDialOptions}
                    onSelect={onConnectionDialSelect}
                    onClose={() => onHideConnectionDial?.()}
                    isDark={isDark}
                />
            ) : null}
            </CanvasNodeStatusChrome>
            {enableConnectWireMarquee && connectEdgeGlowOn && node.type !== 'custom-agent' && (
                <BorderBeam
                    mode={connectEdgeGlowMode}
                    side={connectEdgeGlowSide}
                    isDark={isDark}
                />
            )}
            {referencePickActive && !referencePickIsTarget ? (
                <CanvasReferencePickChrome label={referencePickLabel} isDark={isDark}
                    selected={compactRefCanvasPickSelected}
                    blockedReason={referencePickIsCandidate ? undefined : tUi('此节点暂不能用于当前参考')}
                    onSelect={() => onCompactRefCanvasPickedNode?.(node.id)} />
            ) : null}
            </div>
        </div>
    );
};

// P0优化: 启用memo避免不必要的重渲染
// areCanvasNodeWrapperPropsEqual 已经正确处理了 view.x/y 的忽略，拖动画布时不会触发节点重渲染
const CanvasNodeWrapper = memo(CanvasNodeWrapperComponent, areCanvasNodeWrapperPropsEqual);

export default CanvasNodeWrapper;
