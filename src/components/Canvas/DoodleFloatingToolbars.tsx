import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Eraser, MousePointer2 } from 'lucide-react';
import { DoodleStrokeIcon } from '../UI/DoodleStrokeIcon';
import { useApplyCanvasLockedUiScale } from '../../hooks/useApplyCanvasLockedUiScale';
import { getFrameAboveToolbarWrapStyle } from '../../utils/selectionFrameStyles';
import { tUi, useUiLanguage } from '../../i18n/uiLanguage';


/** 涂鸦取色预设（浮层向上展开，内含原生取色器作精细调节） */
const DOODLE_PRESET_COLORS = [
    '#171717',
    '#ef4444',
    '#f97316',
    '#eab308',
    '#22c55e',
    '#06b6d4',
    '#3b82f6',
    '#8b5cf6',
    '#ec4899',
    '#ffffff',
];

export type DoodleSubTool = 'brush' | 'eraser' | 'select';

interface DoodleBottomToolbarProps {
    visible: boolean;
    isDark: boolean;
    compact?: boolean;
    bottomOffset?: number;
    subTool: DoodleSubTool;
    onSubToolChange: (t: DoodleSubTool) => void;
    brushColor: string;
    onBrushColorChange: (hex: string) => void;
    brushWidth: number;
    onBrushWidthChange: (w: number) => void;
    eraserWidth: number;
    onEraserWidthChange: (w: number) => void;
}

/** 亮色与 LeftToolbar / 上传节点顶栏一致为实色底，不使用磨砂 */
const pillRow = 'flex items-center gap-1 px-2 py-2 rounded-full border transition-all';
const solidPillShell = (isDark: boolean, compact = false) =>
    isDark
        ? `${pillRow} ${compact ? 'px-1.5 py-1.5 gap-0.5' : ''} bg-zinc-900 border-zinc-800 text-zinc-100 shadow-none`
        : `${pillRow} ${compact ? 'px-1.5 py-1.5 gap-0.5' : ''} bg-[#f6f6f6] border-zinc-200 text-zinc-800 shadow-md shadow-zinc-400/20`;

export const DoodleBottomToolbar: React.FC<DoodleBottomToolbarProps> = ({
    visible,
    isDark,
    compact = false,
    bottomOffset = 24,
    subTool,
    onSubToolChange,
    brushColor,
    onBrushColorChange,
    brushWidth,
    onBrushWidthChange,
    eraserWidth,
    onEraserWidthChange,
}) => {
    useUiLanguage();
    const [colorMenuOpen, setColorMenuOpen] = useState(false);
    const colorMenuRef = useRef<HTMLDivElement>(null);
    const barRef = useRef<HTMLDivElement>(null);
    const [safeLayout, setSafeLayout] = useState<{ centerX?: number; bottom: number }>({ bottom: bottomOffset });

    useLayoutEffect(() => {
        if (!visible) return;
        const measure = () => {
            const barEl = barRef.current;
            const barWidth = barEl?.offsetWidth ?? 360;
            const viewport = document.querySelector('.app-canvas-viewport') as HTMLElement | null;
            const vpRect = viewport?.getBoundingClientRect();
            const vpLeft = vpRect ? vpRect.left : 0;
            const vpRight = vpRect ? vpRect.right : window.innerWidth;
            const dockEl = document.querySelector('[data-canvas-bottom-left-dock="true"]') as HTMLElement | null;
            const dockRect = dockEl?.getBoundingClientRect();
            const orbEl = document.querySelector('.canvas-ai-orb') as HTMLElement | null;
            const orbRect = orbEl?.getBoundingClientRect();
            const minLeft = dockRect && dockRect.width > 1 ? dockRect.right + 12 : vpLeft + 16;
            const maxRight = orbRect && orbRect.width > 1 ? Math.min(vpRight - 16, orbRect.left - 12) : vpRight - 16;
            const avail = maxRight - minLeft;
            if (avail >= barWidth) {
                const defaultCenter = (vpLeft + vpRight) / 2;
                const clampedCenter = Math.max(minLeft + barWidth / 2, Math.min(maxRight - barWidth / 2, defaultCenter));
                setSafeLayout({ centerX: Math.round(clampedCenter), bottom: bottomOffset });
            } else {
                const dockClearBottom = dockRect && dockRect.height > 1 ? Math.round(dockRect.height + 24) : bottomOffset;
                setSafeLayout({ centerX: Math.round((vpLeft + vpRight) / 2), bottom: Math.max(bottomOffset, dockClearBottom) });
            }
        };
        measure();
        const raf = requestAnimationFrame(measure);
        window.addEventListener('resize', measure);
        return () => {
            cancelAnimationFrame(raf);
            window.removeEventListener('resize', measure);
        };
    }, [visible, bottomOffset, subTool, compact]);

    useEffect(() => {
        if (!colorMenuOpen) return;
        const onDoc = (e: MouseEvent) => {
            if (colorMenuRef.current && !colorMenuRef.current.contains(e.target as Node)) {
                setColorMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', onDoc, true);
        return () => document.removeEventListener('mousedown', onDoc, true);
    }, [colorMenuOpen]);

    useEffect(() => {
        if (!visible) setColorMenuOpen(false);
    }, [visible]);

    if (!visible) return null;

    const eraserFillPct = ((Math.min(48, Math.max(4, eraserWidth)) - 4) / (48 - 4)) * 100;

    const shell = solidPillShell(isDark, compact);

    const segBtn = (active: boolean) =>
        `p-2 rounded-full transition-colors ${
            active
                ? isDark
                    ? 'bg-white text-zinc-900'
                    : 'bg-zinc-900 text-white'
                : isDark
                  ? 'text-zinc-400 hover:bg-zinc-800/80'
                  : 'text-zinc-600 hover:bg-zinc-100'
        }`;

    const divider = `w-px h-6 shrink-0 ${isDark ? 'bg-zinc-800' : 'bg-zinc-200'}`;

    /** 暗色：滑块白/灰极简；亮色保持蓝/橙 accent */
    const rangeBrushClass = isDark
        ? `${compact ? 'w-14' : 'w-20'} h-1.5 rounded-full bg-white/15 accent-zinc-100`
        : `${compact ? 'w-14' : 'w-20'} h-1.5 accent-blue-500 bg-zinc-200`;
    const rangeEraserClass = isDark
        ? `${compact ? 'w-14' : 'w-20'} h-1.5 rounded-full bg-white/15 accent-zinc-100`
        : `doodle-toolbar-eraser-range-light ${compact ? 'w-14' : 'w-20'} h-[6px] rounded-full bg-transparent`;

    return (
        <div
            ref={barRef}
            className="fixed -translate-x-1/2 z-[160] pointer-events-auto"
            style={{
                left: safeLayout.centerX != null ? `${safeLayout.centerX}px` : '50%',
                bottom: safeLayout.bottom,
            }}
            onMouseDown={e => e.stopPropagation()}
            onClick={e => e.stopPropagation()}
        >
            <div
                className={`${shell} doodle-bottom-toolbar-fast-tooltip max-w-[calc(100vw-32px)] flex-nowrap ${isDark ? 'doodle-bottom-toolbar-fast-tooltip--dark' : 'doodle-bottom-toolbar-fast-tooltip--light'}`}
            >
                <button
                    type="button"
                    className={segBtn(subTool === 'select')}
                    onClick={() => onSubToolChange('select')}
                    data-tip={tUi("选择 / 框选 (V)")}
                    aria-label={tUi("选择 / 框选，快捷键 V")}
                >
                    <MousePointer2 size={compact ? 16 : 18} />
                </button>
                <button
                    type="button"
                    className={segBtn(subTool === 'brush')}
                    onClick={() => onSubToolChange('brush')}
                    data-tip={tUi("画笔 (B)")}
                    aria-label={tUi("画笔，快捷键 B")}
                >
                    <DoodleStrokeIcon size={compact ? 16 : 18} />
                </button>
                <button
                    type="button"
                    className={segBtn(subTool === 'eraser')}
                    onClick={() => onSubToolChange('eraser')}
                    data-tip={tUi("橡皮擦 (E)")}
                    aria-label={tUi("橡皮擦，快捷键 E")}
                >
                    <Eraser size={compact ? 16 : 18} />
                </button>

                <div className={divider} aria-hidden />

                <div
                    ref={colorMenuRef}
                    className={`relative flex items-center gap-1.5 px-1 ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}
                >
                    <button
                        type="button"
                        data-tip={tUi("画笔颜色")}
                        aria-label={tUi("画笔颜色")}
                        onMouseDown={e => e.stopPropagation()}
                        onClick={e => {
                            e.preventDefault();
                            e.stopPropagation();
                            setColorMenuOpen(o => !o);
                        }}
                        className={`w-8 h-8 rounded-full shrink-0 border ${isDark ? 'border-zinc-600' : 'border-zinc-300'}`}
                        style={{
                            backgroundColor: /^#[0-9a-fA-F]{6}$/.test(brushColor) ? brushColor : '#171717',
                        }}
                    />
                    <span className="text-[11px] whitespace-nowrap hidden sm:inline pointer-events-none">
                        {tUi("颜色")}</span>
                    {colorMenuOpen && (
                        <div
                            className={`absolute z-[140] left-0 bottom-full mb-2 min-w-[200px] p-2 rounded-xl border shadow-xl ${
                                isDark
                                    ? 'bg-zinc-900 border-zinc-700'
                                    : 'bg-white border-zinc-200'
                            }`}
                            onMouseDown={e => e.stopPropagation()}
                        >
                            <div className="grid grid-cols-5 gap-1.5 mb-2">
                                {DOODLE_PRESET_COLORS.map(c => (
                                    <button
                                        key={c}
                                        type="button"
                                        title={c}
                                        className={`w-7 h-7 rounded-md border-2 transition-transform hover:scale-105 ${
                                            brushColor.toLowerCase() === c.toLowerCase()
                                                ? isDark
                                                    ? 'border-white'
                                                    : 'border-zinc-900'
                                                : isDark
                                                  ? 'border-zinc-600'
                                                  : 'border-zinc-300'
                                        }`}
                                        style={{ backgroundColor: c }}
                                        onClick={() => onBrushColorChange(c)}
                                    />
                                ))}
                            </div>
                            <label className="flex items-center gap-2 cursor-pointer text-[11px]">
                                <span className={isDark ? 'text-zinc-400' : 'text-zinc-600'}>{tUi("更多")}</span>
                                <input
                                    type="color"
                                    value={/^#[0-9a-fA-F]{6}$/.test(brushColor) ? brushColor : '#171717'}
                                    onChange={e => onBrushColorChange(e.target.value)}
                                    className="h-8 w-full min-w-0 cursor-pointer rounded border-0 bg-transparent"
                                />
                            </label>
                        </div>
                    )}
                </div>

                <div
                    className={`flex items-center gap-1 px-1 ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}
                    data-tip={tUi("画笔粗细")}
                >
                    <span className="text-[11px] whitespace-nowrap">{tUi("粗细")}</span>
                    <input
                        type="range"
                        min={1}
                        max={16}
                        step={0.5}
                        value={brushWidth}
                        onChange={e => onBrushWidthChange(Number(e.target.value))}
                        className={rangeBrushClass}
                    />
                    <span className="text-[10px] w-7 tabular-nums">{brushWidth.toFixed(1)}</span>
                </div>

                <div className={divider} aria-hidden />

                <div
                    className={`flex items-center gap-1 px-1 ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}
                    data-tip={tUi("橡皮大小")}
                >
                    <span className="text-[11px] whitespace-nowrap">{tUi("橡皮")}</span>
                    <input
                        type="range"
                        min={4}
                        max={48}
                        step={1}
                        value={eraserWidth}
                        onChange={e => onEraserWidthChange(Number(e.target.value))}
                        className={rangeEraserClass}
                        style={
                            !isDark
                                ? ({ '--eraser-fill-pct': `${eraserFillPct}%` } as React.CSSProperties)
                                : undefined
                        }
                    />
                    <span className="text-[10px] w-7 tabular-nums">{eraserWidth}</span>
                </div>
            </div>
        </div>
    );
};

interface DoodleSelectionCapsuleProps {
    visible: boolean;
    isDark: boolean;
    /** 选区世界坐标包围盒（与 canvas-world 同系） */
    bounds: { x: number; y: number; width: number; height: number };
    selectionColor: string;
    onSelectionColorChange: (hex: string) => void;
    onCreateArtboard: () => void;
}

/**
 * 涂鸦选区上方胶囊：挂在 canvas-world 内，外层世界坐标锚点，
 * 内层 scale(1/zoom) 同帧直写——与上传节点 InputImageTopToolbar 一致。
 */
export const DoodleSelectionCapsule: React.FC<DoodleSelectionCapsuleProps> = ({
    visible,
    isDark,
    bounds,
    selectionColor,
    onSelectionColorChange,
    onCreateArtboard,
}) => {
    useUiLanguage();
    const [colorMenuOpen, setColorMenuOpen] = useState(false);
    const colorMenuRef = useRef<HTMLDivElement>(null);
    const zoomCompRef = useRef<HTMLDivElement | null>(null);

    // 与上传节点顶部工具栏一致：scale(1/zoom) 经 publishCanvasView 同帧直写
    useApplyCanvasLockedUiScale(zoomCompRef, '50% 100%', visible);

    useEffect(() => {
        if (!colorMenuOpen) return;
        const onDoc = (e: MouseEvent) => {
            if (colorMenuRef.current && !colorMenuRef.current.contains(e.target as Node)) {
                setColorMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', onDoc, true);
        return () => document.removeEventListener('mousedown', onDoc, true);
    }, [colorMenuOpen]);

    useEffect(() => {
        if (!visible) setColorMenuOpen(false);
    }, [visible]);

    if (!visible) return null;

    const shell = isDark
        ? 'flex items-center gap-0 rounded-full border border-zinc-800 bg-zinc-900 text-zinc-100 shadow-none'
        : 'flex items-center gap-0 rounded-full border border-zinc-200 bg-[#f6f6f6] text-zinc-800 shadow-xl shadow-zinc-400/20';

    const vdiv = `w-px h-5 shrink-0 ${isDark ? 'bg-zinc-600' : 'bg-zinc-200'}`;
    const wrapStyle = getFrameAboveToolbarWrapStyle(bounds);

    return (
        <div
            className="absolute z-[161] pointer-events-auto"
            style={wrapStyle}
            onMouseDown={e => e.stopPropagation()}
            onClick={e => e.stopPropagation()}
        >
            {/* 缩放补偿层：勿在 React style 写 transform，由 useApplyCanvasLockedUiScale 直写 */}
            <div ref={zoomCompRef} style={{ transition: 'none', willChange: 'transform' }}>
                <div
                    className={`${shell} doodle-bottom-toolbar-fast-tooltip ${isDark ? 'doodle-bottom-toolbar-fast-tooltip--dark' : 'doodle-bottom-toolbar-fast-tooltip--light'}`}
                >
                    <div ref={colorMenuRef} className="relative flex items-center gap-1.5 px-3 py-2">
                        <button
                            type="button"
                            data-tip={tUi("选中笔迹颜色")}
                            aria-label={tUi("选中笔迹颜色")}
                            onMouseDown={e => e.stopPropagation()}
                            onClick={e => {
                                e.preventDefault();
                                e.stopPropagation();
                                setColorMenuOpen(o => !o);
                            }}
                            className={`w-7 h-7 rounded-full shrink-0 border ${isDark ? 'border-zinc-600' : 'border-zinc-300'}`}
                            style={{
                                backgroundColor: /^#[0-9a-fA-F]{6}$/.test(selectionColor)
                                    ? selectionColor
                                    : '#171717',
                            }}
                        />
                        <span className="text-xs">{tUi("颜色")}</span>
                        {colorMenuOpen && (
                            <div
                                className={`absolute z-[140] left-2 bottom-full mb-2 min-w-[200px] p-2 rounded-xl border shadow-xl ${
                                    isDark
                                        ? 'bg-zinc-900 border-zinc-700'
                                        : 'bg-white border-zinc-200'
                                }`}
                                onMouseDown={e => e.stopPropagation()}
                            >
                                <div className="grid grid-cols-5 gap-1.5 mb-2">
                                    {DOODLE_PRESET_COLORS.map(c => (
                                        <button
                                            key={c}
                                            type="button"
                                            title={c}
                                            className={`w-7 h-7 rounded-md border-2 transition-transform hover:scale-105 ${
                                                selectionColor.toLowerCase() === c.toLowerCase()
                                                    ? isDark
                                                        ? 'border-white'
                                                        : 'border-zinc-900'
                                                    : isDark
                                                      ? 'border-zinc-600'
                                                      : 'border-zinc-300'
                                            }`}
                                            style={{ backgroundColor: c }}
                                            onClick={() => onSelectionColorChange(c)}
                                        />
                                    ))}
                                </div>
                                <label className="flex items-center gap-2 cursor-pointer text-[11px]">
                                    <span className={isDark ? 'text-zinc-400' : 'text-zinc-600'}>{tUi("更多")}</span>
                                    <input
                                        type="color"
                                        value={
                                            /^#[0-9a-fA-F]{6}$/.test(selectionColor)
                                                ? selectionColor
                                                : '#171717'
                                        }
                                        onChange={e => onSelectionColorChange(e.target.value)}
                                        className="h-8 w-full min-w-0 cursor-pointer rounded border-0 bg-transparent"
                                    />
                                </label>
                            </div>
                        )}
                    </div>
                    <div className={vdiv} aria-hidden />
                    <button
                        type="button"
                        className="px-3 py-2 text-xs font-medium hover:opacity-90 transition-opacity"
                        onClick={onCreateArtboard}
                        data-tip={tUi("以选区大小导出为灰白底草稿图并生成图片节点")}
                        aria-label={tUi("以选区大小导出为灰白底草稿图并生成图片节点")}
                    >
                        {tUi("创建画板")}</button>
                </div>
            </div>
        </div>
    );
};
