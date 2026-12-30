import React from 'react';
import { prefetchChatPanel } from '../../app/lazyDeferredUi';
import { toggleChatPanel, useIsChatOpen } from '../../utils/chatPanelOpenStore';
import { useDesktopPetChat } from '../../features/desktopPet/desktopPetChatStore';
import { tUi, useUiLanguage } from '../../i18n/uiLanguage';


interface CanvasAiOrbProps {
    isDark: boolean;
    hidden?: boolean;
}

/**
 * 画布右下角 AI 入口。
 * 极简波形入口：白色圆形与五段音频柱，悬停时柱体形成上下波纹律动。
 */
export function CanvasAiOrb({
    isDark,
    hidden = false,
}: CanvasAiOrbProps) {
    useUiLanguage();
    const isChatOpen = useIsChatOpen();
    const petChat = useDesktopPetChat();
    if (hidden || isChatOpen || petChat.open) return null;

    return (
        <button
            type="button"
            className={`canvas-ai-orb ${isDark ? 'canvas-ai-orb--dark' : 'canvas-ai-orb--light'}`}
            onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                toggleChatPanel();
            }}
            onMouseEnter={prefetchChatPanel}
            onFocus={prefetchChatPanel}
            aria-label={tUi("打开 AI 对话")}
        >
            <span className="canvas-ai-orb__wave" aria-hidden>
                <i />
                <i />
                <i />
                <i />
                <i />
            </span>
            <span className="canvas-ai-orb__label" aria-hidden>
                {tUi("AI 对话")}</span>
        </button>
    );
}
