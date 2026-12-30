import { DesktopPetChat } from '../features/desktopPet/DesktopPetChat';
import { memo, useEffect, type ComponentProps } from 'react';
import {
    MountWhen,
    LazyChatPanel,
    SketchChatLoadingShell,
    schedulePrefetchChatPanel,
} from './lazyDeferredUi';
import { closeChatPanel, useIsChatOpen } from '../utils/chatPanelOpenStore';
import { isEditingShortcutTarget } from './keyboard/keyboardEventPolicy';
import type { ChatPanelProps } from '../components/panels/ChatPanel';

type LazyChatPanelProps = ComponentProps<typeof LazyChatPanel>;

/**
 * Chat 侧栏宿主：仅本组件订阅开合 store。
 * App 根不因开关 Chat 而重渲染；chunk 空闲预取 + Suspense 壳层保证点击后立刻有侧栏轮廓。
 * 必须挂在 .app-canvas-viewport / [data-canvas-container] 外面：二者 overflow/contain:paint
 * 会把 position:fixed 收成内部定位，画布一让位侧栏就跟着缩进去、右边空出一条黑边。
 */
export type ChatPanelHostProps = Omit<ChatPanelProps, 'isOpen' | 'onClose'> & {
    onClose?: () => void;
};

function ChatPanelHostComponent(props: ChatPanelHostProps) {
    const isOpen = useIsChatOpen();
    const { onClose, ...panelProps } = props;

    useEffect(() => {
        schedulePrefetchChatPanel();
    }, []);

    const handleClose = onClose ?? closeChatPanel;

    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape' || event.defaultPrevented) return;
            if (isEditingShortcutTarget(event.target)) return;
            const target = event.target as HTMLElement | null;
            if (target?.closest?.('.desktop-pet-chat')) return;
            if (document.querySelector('[aria-modal="true"], dialog[open]')) return;
            event.preventDefault();
            handleClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen, handleClose]);

    return (
        <>
        <DesktopPetChat {...props} />
        <MountWhen
            show={isOpen}
            fallback={
                <SketchChatLoadingShell
                    isDark={panelProps.isDark}
                    chatWidth={panelProps.chatWidth}
                    canvasBackdropColor={panelProps.canvasBackdropColor}
                    onClose={handleClose}
                />
            }
        >
            <LazyChatPanel
                {...(panelProps as LazyChatPanelProps)}
                isOpen={isOpen}
                onClose={handleClose}
            />
        </MountWhen>
        </>
    );
}

export const ChatPanelHost = memo(ChatPanelHostComponent);
