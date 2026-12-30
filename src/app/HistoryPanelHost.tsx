import { memo, useEffect, type ComponentProps } from 'react';
import {
    MountWhen,
    LazyHistoryPanel,
    SketchHistoryLoadingShell,
    schedulePrefetchHistoryPanel,
    schedulePrefetchBatchManageModal,
} from './lazyDeferredUi';
import { closeHistoryPanel, useIsHistoryOpen } from '../utils/historyPanelOpenStore';
import { isEditingShortcutTarget } from './keyboard/keyboardEventPolicy';
import type { HistoryPanelProps } from '../components/panels/HistoryPanel';

type LazyHistoryPanelProps = ComponentProps<typeof LazyHistoryPanel>;

/**
 * 生成历史侧栏宿主：仅本组件订阅开合 store。
 * App 根不因开关生成历史而重渲染；chunk 空闲预取 + Suspense 壳层保证点击后立刻有侧栏轮廓。
 * 打开后仍拖画布：舞台壳 contain:paint 与侧栏 contain:layout 隔离重绘，
 * body.canvas-interacting 时侧栏不抢指针；进度提交走交互期合并。
 */
export type HistoryPanelHostProps = Omit<HistoryPanelProps, 'isOpen' | 'onClose'> & {
    onClose?: () => void;
};

function HistoryPanelHostComponent(props: HistoryPanelHostProps) {
    const isOpen = useIsHistoryOpen();
    const { onClose, ...panelProps } = props;

    useEffect(() => {
        schedulePrefetchHistoryPanel();
        schedulePrefetchBatchManageModal();
    }, []);

    const handleClose = onClose ?? closeHistoryPanel;

    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape' || event.defaultPrevented) return;
            if (isEditingShortcutTarget(event.target)) return;
            if (document.querySelector('[aria-modal="true"], dialog[open]')) return;
            event.preventDefault();
            handleClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen, handleClose]);

    return (
        <MountWhen
            show={isOpen}
            fallback={<SketchHistoryLoadingShell isDark={panelProps.isDark} onClose={handleClose} />}
        >
            <LazyHistoryPanel
                {...(panelProps as LazyHistoryPanelProps)}
                isOpen={isOpen}
                onClose={handleClose}
            />
        </MountWhen>
    );
}

export const HistoryPanelHost = memo(HistoryPanelHostComponent);
