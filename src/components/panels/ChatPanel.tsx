import { getCustomModelConfig } from '../../config/customModelTemplates';
import { ChatConversationLocator, buildChatQueryLocatorItems, type ChatQueryLocatorItem } from './ChatConversationLocator';
import { ChatUserMediaStrip, type ChatFile } from './ChatUserMediaStrip';
import { ChatInputAttachThumb, ShotBreakdownInputChip, type ChatInputFile } from './ChatInputAttachThumb';
import { appendChatAttachmentFiles, CHAT_MAX_ATTACHMENTS, CHAT_FILE_ACCEPT, type ChatPanelAttachmentFile, type SetChatFilesFn } from './chatAttachmentFiles';
import React, { useState, memo, useCallback, useRef, useEffect, useMemo, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
    X, Plus, ChevronLeft, ChevronRight, ChevronUp, ChevronDown, Copy, Quote,
    ArrowUp, Loader2, FileText, Pencil, RotateCcw, Square, ImageIcon,
    Folder,
    FolderPlus,
    Search,
    Trash2,
} from 'lucide-react';
import { ChatAttachHoverPreview } from './ChatAttachHoverPreview';
import { ChatAgentGenPrefsPopover } from './ChatAgentGenPrefsPopover';
import { ChatComposerMorePopover } from './ChatComposerMorePopover';
import { PromptEnhanceControl } from '../UI/PromptEnhanceControl';
import { ChatAgentMindPanel, buildAgentStreamSegments, computeAgentTailContent } from './ChatAgentMindPanel';
import { CODEX_CHAT_MODELS, isCodexChatModel, useCodexChatCatalog, codexEffortOptions } from '../../utils/codexChat';
import { ChatPendingThinking } from './ChatThinkingMotion';
import { openChatContextDirectory } from '../../utils/chatSqlite';
import { isTauriEnvironment } from '../../utils/tauriProxy';
import { ChatLocalSkillFileCards } from './ChatLocalSkillFileCard';
import { ChatLocalSkillFilesDrawer, collectLocalSkillSessionRelPaths, type LocalSkillPreviewRequest } from './ChatLocalSkillFilesDrawer';
import { agentWorkspaceSourceId } from '../../utils/agentRuntimePermission';
import {
    collectLocalSkillMentionContextPaths,
    hydrateLocalSkillChatImageLinks,
    linkifyLocalSkillMarkdownHtml,
    resolveLocalSkillMentionPath,
} from '../../utils/localSkillChatLinks';
import type { LocalSkillImageDisplayHint } from '../../utils/localSkillImageDisplay';
import { copyMarkdownCodeBlockFromEvent, copyTextToClipboard } from '../../utils/copyTextToClipboard';
import {
    resolveLocalSkillClickTarget,
    toLocalSkillRelPath,
    pickLocalSkillReadPath,
    ensureLocalSkillAssetProtocolScope,
    invalidateLocalSkillAssetProtocolScopeCache,
} from '../../utils/localSkillWorkspace';
import {
    loadKnownLocalSkillWorkspaces,
    localSkillWorkspaceName,
    sameLocalSkillRoot,
    isHiddenLocalSkillWorkspace,
} from '../../utils/localSkillRoots';
import { ChatAgentSkillPicker } from './ChatAgentSkillPicker';
import { ChatSkillCreatorQuestions } from './ChatSkillCreatorQuestions';
import { ChatAskAnswerMemory } from './ChatAskAnswerMemory';
import { ChatSkillCard, ChatSkillCardSkeleton } from './ChatSkillCard';
import { isSkillCreatePrompt } from '../../utils/skillCreator';
import { GenPromptAtMentionDropdown } from '../nodes/genImageVideo/GenPromptAtMentionDropdown';
import { useChatAssetAtMention } from '../../hooks/useChatAssetAtMention';
import { useChatSkillSlash } from '../../hooks/useChatSkillSlash';
import { ChatComposerSkillChip, ChatComposerSkillSlashMenu } from './ChatComposerSkillSlash';
import type { AtMentionImageAssetItem } from '../nodes/genImageVideo/types/genImageVideoNodeTypes';
import { materialMimeFromName } from '../../config/materialLibrary';
import { ChatAgentQuickReplyBar } from './ChatAgentQuickReplyBar';
import { ChatEmptyGreeting } from './ChatEmptyGreeting';
import { isPlaceholderChatSessionTitle } from '../../utils/chatSessionMemory';
import type { ChatAgentCreativeProject } from '../../utils/chatAgentCreativeProject';
import type { ProductionRun } from '../../utils/productionRun';
import { collectAgentGenerationReceipts, collectGenerationReferenceGroups, fileRefIdForAsset, formatQiaodoumayiGenerationBody, referenceAssetsToDisplayAttachments, rewriteGenerationBodyAtMentions, splitGenerationPromptReferences } from '../../utils/chatAgentGenerationPresentation';
import { attachmentId, hasMentionTokens, isBoilerplateGenerationWrapUp, referencedFileIds } from '../../utils/chatAttachmentDisplay';
import { MessageThumbRow, MentionText, indexAttachmentMap } from './attachment/AttachmentDisplay';
import { deriveAgentTaskSnapshot } from '../../utils/chatAgentTaskSnapshot';
import { capsuleFromSnapshot } from '../../utils/taskProgress.util';
import { TaskHistoryCard, TodoQueueSheet } from './agentTask/AgentTaskUi';
import { sanitizeAgentChatContent } from '../../utils/sanitizeAgentChatContent';
import { extractLetterAskChoices } from '../../utils/chatAgentQuickReplies';
import { isCompiledAskFeedback, stripAskConfirmationCopy } from '../../utils/chatAgentAskEngine';
import {
    buildChatAgentMemoryFiles,
    memoryFileAnchorLabel,
    replaceMemoryFileNodeMentions,
    resolveMemoryFileAnchor,
    type ChatAgentMemoryFileId,
    type MemoryFileNodeMention,
} from '../../utils/chatAgentMemoryFiles';
import { applyReferencePoolToAssets, referencePoolCardMeta } from '../../utils/chatAgentReferencePool';
import type { ChatAgentReferencePoolItem } from '../../types';
import type { ChatAgentGenPrefs } from '../../utils/chatAgentGenPrefs';
import { marked, Renderer, type Tokens } from 'marked';
import {
    supportsWebSearchForModel,
    type ChatApiProtocol,
} from '../../utils/webSearchChat';
import { renderStudioMarkdown } from '../../utils/studioMarkdown';
import { openProviderWebsite } from '../../features/apiAccess/openProviderWebsite';
import {
    DEFAULT_REASONING_EFFORT,
    getReasoningEffortOptionsForModel,
    normalizeReasoningEffortForModel,
    supportsReasoningEffortForModel,
    type ReasoningEffort,
} from '../../utils/reasoningEffort';
import { useChatOssBackup } from '../../hooks/useChatOssBackup';
import { useMediaHostingBackupUi } from '../../hooks/useMediaHostingBackupUi';
import { Cloud, Settings, Download, Upload, AlertCircle } from 'lucide-react';
import { isAntigravityModel, withAntigravityModels } from '../../config/antigravityModels';
import { ChatModelDropdown, type ChatModelConfig, type ChatModelDropdownActive } from '../UI/ChatModelDropdown';
import { OpenRouterReplyDetails } from '../UI/OpenRouterReplyDetails';
import { isOpenRouterModel } from '../../config/openRouterModels';
import { DeepSeekContextRing } from './DeepSeekContextRing';
import { resolveSessionUsedChatModelId, sessionUsesBoundChatModel } from '../../utils/chatSessionModel';
import { isDeepSeekOfficialChatModel } from '../../utils/deepseekOfficial';
import { isMimoOfficialChatModel, isMimoOfficialUrl, shouldShowMimoOfficialVideoSendMode } from '../../utils/mimoOfficial';
import { MimoOfficialVideoSendDropdown, useMimoOfficialVideoSendMode } from '../UI/MimoOfficialVideoSendDropdown';
import { GeminiApiFormatDropdown } from '../UI/GeminiApiFormatDropdown';
import { isGeminiChatModel, type GeminiChatApiFormat } from '../../utils/geminiChatApi';
import { apiConfigManager } from '../../config';
import { useShowGatewayKeyPicker } from '../../hooks/usePlatformGroupTokens';
import { useDropdownScrollToSelected } from '../../hooks/useDropdownScrollToSelected';
import { DROPDOWN_OPTION_SELECTED_ATTR } from '../../utils/dropdownScrollToSelected';
import { CHAT_SIDEBAR_MIN_WIDTH, CHAT_SIDEBAR_DEFAULT_WIDTH, isChatErrorMessage } from '../../hooks/useChat';
import { resolveEffectiveChatSidebarWidth } from '../../utils/chatPanelOpenStore';
import { isChatPrefsPopoverMode, type ChatLocalSkillFileEdit, type ChatSessionMode } from '../../types';
import { yieldToMain } from '../../utils/yieldToMain';
import {
    buildChatMessageQuoteFromMessage,
    buildChatMessageQuoteFromText,
} from '../../utils/chatMessageQuote';
import type { ChatMessageQuote, ChatAgentGenerationReceipt, ChatAgentReferenceAsset } from '../../types';
import { requestCanvasNodeFocus } from '../../utils/requestCanvasNodeFocus';
import { ChatAgentInlineRefThumb } from './ChatAgentInlineRefThumb';
import {
    collectChatAgentReferenceAssetsByMessageId,
} from '../../utils/chatAgentReferenceAssets';
import { addSavedSkill, SAVED_SKILLS_CHANGED_EVENT } from '../../config/savedSkills';
import {
    LOCAL_FILE_SKILLS_CHANGED_EVENT,
    resolveSkillLibraryItem,
} from '../../config/localFileSkills';
import {
    acceptChatListDisplayUrl,
    buildChatComposerMediaFromUrl,
    revokeChatComposerEphemeralPreview,
    revokeChatComposerEphemeralPreviews,
    } from '../../utils/chatLocalMedia';
import { acceptHistoryListDisplayUrl } from '../../utils/historyListLoadPolicy';
import { resolveCompactUiThumbnailUrl } from '../../utils/ossThumbLodUrl';
import { displayShotBreakdownUserMessage, isShotBreakdownChatChip } from '../../utils/shotBreakdownChat';
import { resolveModelBrandLogoUrl } from '../../utils/resolveModelBrandLogo';
import { useLiveStreamMessage } from '../../utils/chatStreamingStore';
import { useChatComposerInput, setChatComposerInput, useChatComposerFiles, setChatComposerFiles, useChatComposerQuote, setChatComposerQuote } from '../../utils/chatComposerStore';
import {
    MEDIA_HOSTING_OSS_CONFIG_CHANGED_EVENT,
    getMediaHostingNodeToggleLabel,
    getMediaHostingNodeToggleTitle,
    getMediaHostingProvider,
    isGlobalOssUploadEnabled,
    isMediaHostingOssConfigured,
    type MediaHostingProvider,
} from '../../utils/mediaHostingOss';
import { getUiLanguage, tUi, UI_LANGUAGES, useUiLanguage } from '../../i18n/uiLanguage';


// 配置 marked 选项
marked.setOptions({
    breaks: true, // 支持换行
    gfm: true,    // 支持 GitHub 风格 Markdown
});

function escapeChatMarkdownHtml(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/**
 * 流式期间轻量渲染：纯文本 + 换行，不做 markdown parse。
 * 长回复每 80ms 全量 parse 一次 markdown 是最贵单点，这里在流式进行时降级为纯文本，
 * 流结束（isChatSending 翻转）后自动切回完整 markdown。
 */
function escapeStreamingTextToHtml(text: string): string {
    return escapeChatMarkdownHtml(text).replace(/\r\n?/g, '\n').replace(/\n/g, '<br>');
}

// 回复中的链接改为纯文本（不输出 <a>，避免误点）；代码块带独立复制按钮；
// 原始 HTML（<script>/<img onerror> 等）一律转义为纯文本，防止模型回显注入
marked.use({
    renderer: {
        html(token: Tokens.HTML | Tokens.Tag): string {
            return escapeChatMarkdownHtml(token.text);
        },
        link(this: Renderer, token: Tokens.Link): string {
            return this.parser.parseInline(token.tokens);
        },
        code(token: Tokens.Code): string {
            const code = escapeChatMarkdownHtml(token.text);
            const lang = token.lang?.trim();
            const label = lang ? escapeChatMarkdownHtml(lang) : '内容';
            return [
                '<div class="chat-md-code-card">',
                '<div class="chat-md-code-head">',
                `<span class="chat-md-code-label">${label}</span>`,
                '<button type="button" class="chat-md-code-copy" data-chat-block-copy title="复制此段" aria-label="复制此段">',
                '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
                '<span>复制</span>',
                '</button>',
                '</div>',
                `<pre><code>${code}</code></pre>`,
                '</div>',
            ].join('');
        },
    },
});

// 仅 textarea 可调高度
const CHAT_TEXTAREA_DEFAULT_HEIGHT = 128;
const CHAT_TEXTAREA_MIN_HEIGHT = 48;
const CHAT_TEXTAREA_MAX_HEIGHT = 240;

/**
 * 渲染 Markdown 内容为 HTML
 * 用于 AI 回复的格式化显示
 */
const renderMarkdown = (content: string): string => {
    try {
        return renderStudioMarkdown(content);
    } catch {
        return content;
    }
};

type SkillSavePromptState = {
    defaultName: string;
    content: string;
    title: string;
    onAfterSave?: () => void;
};

function isNodeInChatCopyZone(node: Node | null | undefined, root: HTMLElement | null): boolean {
    if (!node || !root) return false;
    const el = node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as HTMLElement);
    return !!el?.closest('[data-chat-copy-zone]');
}

/**
 * 从剪贴板提取文件（截图、资源管理器复制的文件等）
 * 注意：Chromium/WebView 常把同一张图同时放在 items 与 files 里，但 name/lastModified 可能不一致，
 * 若两处合并去重会漏判 → 粘贴出现两张相同图。因此：有 file 类 items 时只读 items，否则再读 files。
 */
function collectClipboardFiles(data: DataTransfer | null): File[] {
    if (!data) return [];
    const keyOf = (f: File) => `${f.name}:${f.size}:${f.lastModified}`;
    const dedupeByKey = (arr: File[]) => {
        const seen = new Set<string>();
        const out: File[] = [];
        for (const f of arr) {
            const k = keyOf(f);
            if (seen.has(k)) continue;
            seen.add(k);
            out.push(f);
        }
        return out;
    };
    try {
        const fromItems: File[] = [];
        for (const item of Array.from(data.items || [])) {
            if (item.kind !== 'file') continue;
            const f = item.getAsFile();
            if (f) fromItems.push(f);
        }
        if (fromItems.length > 0) {
            return dedupeByKey(fromItems);
        }
        return dedupeByKey(Array.from(data.files || []));
    } catch {
        return [];
    }
}

async function appendChatAtMentionAsset(
    item: AtMentionImageAssetItem,
    currentCount: number,
    onSetChatFiles: SetChatFilesFn,
): Promise<void> {
    if (currentCount >= CHAT_MAX_ATTACHMENTS) {
        alert(tUi("最多只能上传{0}个文件，当前已有{1}个", CHAT_MAX_ATTACHMENTS, currentCount));
        return;
    }

    const isVideo =
        item.canvasMediaKind === 'video' || item.materialAsset?.kind === 'video';
    const isImage = !isVideo;
    const displayName =
        item.materialAsset?.name ||
        item.name ||
        (isVideo ? 'video.mp4' : 'image.png');
    const mimeType = item.materialAsset
        ? materialMimeFromName(item.materialAsset.name)
        : isVideo
          ? 'video/mp4'
          : 'image/png';
    const pendingToken = `pending_at_${Date.now()}_${currentCount + 1}`;
    const seededPreview = acceptChatListDisplayUrl(item.thumbnailUrl) || item.thumbnailUrl || '';

    if (seededPreview) {
        onSetChatFiles((prev) => {
            if (prev.length >= CHAT_MAX_ATTACHMENTS) return prev;
            return [
                ...prev,
                {
                    name: displayName,
                    displayName,
                    type: mimeType,
                    preview: seededPreview,
                    isImage,
                    isVideo,
                    _pendingToken: pendingToken,
                } as ChatPanelAttachmentFile,
            ];
        });
    }

    try {
        let sourceUrl = item.canvasImageUrl || item.thumbnailUrl || '';
        let assetId = item.canvasAssetId;
        if (!item.fromCanvas && item.materialAsset) {
            const { resolveMaterialLibraryAssetForCanvas } = await import(
                '../../utils/materialLibraryCanvasResolve'
            );
            const resolved = await resolveMaterialLibraryAssetForCanvas(item.materialAsset);
            sourceUrl = resolved?.content || sourceUrl;
            const extras = resolved?.settingsExtras || {};
            const fromExtras =
                (typeof extras._assetId === 'string' && extras._assetId) ||
                (typeof extras._contentAssetId === 'string' && extras._contentAssetId) ||
                '';
            if (fromExtras) assetId = fromExtras;
        }

        const attachment = await buildChatComposerMediaFromUrl({
            sourceUrl,
            assetId,
            seededPreview: acceptChatListDisplayUrl(seededPreview) || undefined,
            name: displayName,
            isImage,
            isVideo,
            mimeType,
            index: Date.now() % 100000,
        });
        if (!attachment) {
            onSetChatFiles((prev) => prev.filter((f) => f._pendingToken !== pendingToken));
            alert(tUi("无法添加「{0}」，请稍后重试。", displayName));
            return;
        }
        onSetChatFiles((prev) => {
            const nextFile = {
                name: attachment.name,
                displayName: attachment.displayName,
                type: attachment.type,
                _assetId: attachment._assetId,
                preview: attachment.preview,
                isImage: attachment.isImage,
                isVideo: attachment.isVideo,
                isAudio: attachment.isAudio,
                fileExt: attachment.fileExt,
            } as ChatPanelAttachmentFile;
            const idx = prev.findIndex((f) => f._pendingToken === pendingToken);
            if (idx >= 0) {
                const next = [...prev];
                next[idx] = nextFile;
                return next;
            }
            if (prev.length >= CHAT_MAX_ATTACHMENTS) return prev;
            return [...prev, nextFile];
        });
    } catch (err) {
        console.error('[ChatPanel] @ 引用素材失败:', err);
        onSetChatFiles((prev) => prev.filter((f) => f._pendingToken !== pendingToken));
        alert(tUi("无法添加「{0}」，请稍后重试。", displayName));
    }
}

interface ChatMessage {
    openRouterReply?: import('../../utils/openRouterResponse').OpenRouterReplyInfo;
    codexUsage?: import('../../utils/codexChat').CodexChatUsage;
    id: string;
    role: 'user' | 'assistant';
    content: string;
    timestamp?: number;
    files?: ChatFile[];
    quotedFrom?: ChatMessageQuote;
    modelId?: string;
    agentStatus?: 'thinking' | 'executing' | 'waiting_choice' | 'done';
    toolSteps?: Array<{
        id: string;
        tool: string;
        action?: string;
        summary: string;
        ok: boolean;
        status?: 'running' | 'done' | 'error';
        command?: string;
        meta?: string;
        targetNodeId?: string;
        submittedNodeIds?: string[];
        generation?: ChatAgentGenerationReceipt;
        generations?: ChatAgentGenerationReceipt[];
        taskSnapshot?: import('../../utils/taskProgress.util').AgentTaskSnapshot;
    }>;
    agentPendingStep?: { id: string; tool: string; action?: string; summary: string };
    agentReasoning?: string;
    agentStatusDetail?: string;
    agentMindTrace?: Array<{
        id: string;
        kind: 'thought' | 'plan' | 'observe' | 'execute' | 'ask';
        label: string;
        command?: string;
        meta?: string;
        preview?: string;
        ok?: boolean;
        status?: 'running' | 'done' | 'error';
        startedAt?: number;
        endedAt?: number;
    }>;
    agentStartedAt?: number;
    agentEndedAt?: number;
    agentPendingChoice?: {
        toolCallId: string;
        question: string;
        choices: Array<{ id: string; label: string; hint?: string }>;
        choiceType?: string;
        questions?: Array<{
            id: string;
            question: string;
            mode?: 'single' | 'multiple';
            options?: Array<{ id: string; label: string }>;
        }>;
        resolvedChoiceId?: string;
        resolvedLabel?: string;
    };
    appliedSkillId?: string;
    appliedSkillName?: string;
    agentMindCollapsed?: boolean;
    contentFolded?: boolean;
    agentPlanContent?: string;
    userContentExpanded?: boolean;
    agentQuickRepliesDismissed?: boolean;
    agentCreativeProject?: ChatAgentCreativeProject;
    agentProductionRun?: ProductionRun;
    agentTaskSnapshot?: import('../../utils/taskProgress.util').AgentTaskSnapshot;
    agentReferenceAssets?: ChatAgentReferenceAsset[];
    localSkillEdits?: ChatLocalSkillFileEdit[];
    skillCreatorQuestions?: import('../../utils/skillCreator').SkillCreatorQuestion[];
    skillCreatorAnswerText?: string;
    agentAskAnswerText?: string;
    skillArtifact?: import('../../utils/skillCreator').ChatSkillArtifact;
}

interface ChatSession {
    id: string;
    title: string;
    messages: ChatMessage[];
    mode?: ChatSessionMode;
    officialContextUsage?: import('../../types').ChatSession['officialContextUsage'];
    localSkillRootPath?: string;
    /** 会话级上下文日志（markdown）：主体/风格锚点、最近成品、已确认选择 */
    agentContextLog?: string;
    /** 对话附图分析后的参考池 */
    agentReferencePool?: import('../../types').ChatAgentReferencePoolItem[];
    /** 本对话绑定的画布 Skill */
    agentActiveSkillId?: string;
    /** 与会话绑定的创作项目；与上下文日志共同投影为两份可回读记忆文件 */
    agentCreativeProject?: ChatAgentCreativeProject;
    /** 当前统一生产任务（作用范围、审批、事件与变更集） */
    agentProductionRun?: ProductionRun;
}

const CHAT_SESSION_DATE_FORMATTERS = Object.fromEntries(UI_LANGUAGES.map(({ id, locale }) => [id, new Intl.DateTimeFormat(locale, {
    month: 'numeric',
    day: 'numeric',
})]));

const LOCAL_SKILL_WORKSPACE_SESSION_PREVIEW = 5;

function localSkillWorkspaceKey(path: string): string {
    return String(path || '')
        .replace(/\\/g, '/')
        .replace(/\/+$/, '')
        .toLowerCase();
}

function formatChatSessionAge(session: ChatSession, lastTsHint?: number): string {
    const dateFormatter = CHAT_SESSION_DATE_FORMATTERS[getUiLanguage()];
    let lastTimestamp: number | undefined;
    for (let index = session.messages.length - 1; index >= 0; index -= 1) {
        const timestamp = session.messages[index]?.timestamp;
        if (typeof timestamp === 'number' && timestamp > 0) {
            lastTimestamp = timestamp;
            break;
        }
    }
    if (!lastTimestamp && typeof lastTsHint === 'number' && lastTsHint > 0) {
        lastTimestamp = lastTsHint;
    }

    // 无时间戳：显示当天日期（不再显示「新建」）
    if (!lastTimestamp) {
        return dateFormatter.format(new Date());
    }

    const normalizedTimestamp = lastTimestamp < 1_000_000_000_000
        ? lastTimestamp * 1000
        : lastTimestamp;
    const elapsedMs = Math.max(0, Date.now() - normalizedTimestamp);
    const minute = 60_000;
    const hour = 60 * minute;
    const day = 24 * hour;

    if (elapsedMs < minute) return tUi('刚刚');
    if (elapsedMs < hour) return tUi('{0}分钟', Math.floor(elapsedMs / minute));
    if (elapsedMs < day) return tUi('{0}小时', Math.floor(elapsedMs / hour));
    if (elapsedMs < 30 * day) return tUi('{0}天', Math.floor(elapsedMs / day));

    return dateFormatter.format(new Date(normalizedTimestamp));
}

interface ChatMessageContextMenu {
    open: boolean;
    x: number;
    y: number;
    targetMessageId: string | null;
}

const CHAT_MESSAGE_MENU_EDGE_PADDING = 10;
/** 相对右键点偏移，避免菜单盖住点击处文字 /「已选中」徽标 */
const CHAT_MESSAGE_MENU_CURSOR_GAP = 6;

function clampChatMessageMenuPosition(
    anchorX: number,
    anchorY: number,
    menuWidth: number,
    menuHeight: number,
    bounds: Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>,
    padding = CHAT_MESSAGE_MENU_EDGE_PADDING,
): { x: number; y: number } {
    // Chat 在右侧栏：优先菜单出现在指针左下方，少挡正文
    let x = anchorX - menuWidth - CHAT_MESSAGE_MENU_CURSOR_GAP;
    let y = anchorY + CHAT_MESSAGE_MENU_CURSOR_GAP;

    if (x < bounds.left + padding) {
        x = anchorX + CHAT_MESSAGE_MENU_CURSOR_GAP;
    }
    if (x + menuWidth > bounds.right - padding) {
        x = bounds.right - padding - menuWidth;
    }
    if (x < bounds.left + padding) {
        x = bounds.left + padding;
    }

    if (y + menuHeight > bounds.bottom - padding) {
        y = anchorY - menuHeight - CHAT_MESSAGE_MENU_CURSOR_GAP;
    }
    if (y < bounds.top + padding) {
        y = bounds.top + padding;
    }
    if (y + menuHeight > bounds.bottom - padding) {
        y = Math.max(bounds.top + padding, bounds.bottom - padding - menuHeight);
    }

    return { x, y };
}

/** 聊天区字体大小：小 12px / 中 14px / 大 16px */
export type ChatFontSize = 'small' | 'medium' | 'large';

export interface ChatPanelProps {
    isOpen: boolean;
    onClose: () => void;
    isDark: boolean;
    /** 侧栏圆角外侧露出的背景色，应与当前画布底色一致 */
    canvasBackdropColor?: string;
    chatWidth: number;
    chatFontSize?: ChatFontSize;
    onSetChatFontSize?: (size: ChatFontSize) => void;
    chatModel: string;
    chatSessions: ChatSession[];
    currentChatId: string;
    isChatSending: boolean;
    sendingChatSessionIds?: string[];
    historyMessageCount: number; // 新增：历史消息回读数量
    chatWebSearchEnabled?: boolean;
    /** Chat Completions / Responses 接口协议 */
    chatApiProtocol?: ChatApiProtocol;
    /** Gemini 模型：OpenAI 兼容 / 官方 generateContent */
    chatGeminiApiFormat?: GeminiChatApiFormat;
    chatReasoningEffort?: ReasoningEffort;
    chatUseAliyunOss?: boolean;
    chatOssImageBase64?: boolean;
    onSetChatModel: (model: string) => void;
    chatPlatformGroup?: string;
    onSetChatPlatformGroup?: (group: string) => void;
    onSetChatWebSearchEnabled?: (enabled: boolean) => void;
    onSetChatApiProtocol?: (protocol: ChatApiProtocol) => void;
    onSetChatGeminiApiFormat?: (format: GeminiChatApiFormat) => void;
    onSetChatReasoningEffort?: (effort: ReasoningEffort) => void;
    onSetChatUseAliyunOss?: (enabled: boolean) => void;
    onSetChatOssImageBase64?: (enabled: boolean) => void;
    onSetCurrentChatId: (id: string) => void;
    onSetHistoryMessageCount: (count: number) => void; // 新增：设置历史消息数量
    onCreateNewChat: (opts?: { localSkillRootPath?: string }) => void;
    onDeleteChatSession: (e: React.MouseEvent, sessionId: string) => void;
    onDeleteChatMessages?: (sessionId: string, messageIds: string[]) => void;
    onRenameChatSession?: (sessionId: string, newTitle: string) => void;
    onSendChatMessage: (content: string, options?: { desktopPet?: boolean; filesOverride?: ChatFile[]; quotedFromOverride?: null }) => void;
    onCreateSkillFromChat?: () => void;
    onCancelChatSend?: () => void;
    onResendChatMessage?: (errorMessageId: string) => void;
    onChatResizeStart: (e: React.PointerEvent) => void;
    isResizingChat?: boolean;
    apiConfigs?: Array<{ id: string; provider: string; type: string; modelName?: string; url?: string }>;
    /** 侧栏模式：普通对话 / Skill 制作 / Agent 画布助手 / Local Skill */
    chatPanelMode?: ChatSessionMode;
    onSetChatPanelMode?: (mode: ChatSessionMode) => void;
    /** 当前模式下的会话列表 */
    sessionsForCurrentMode?: ChatSession[];
    /** 历史下拉：全部模式会话 */
    chatSessionsForHistory?: ChatSession[];
    /** 会话最近消息时间（窗口化后补日期显示） */
    chatSessionLastTsById?: Record<string, number>;
    /** 从历史选中会话并自动切换模式 */
    onSelectChatSession?: (sessionId: string) => void;
    /** 从 Skill 生成工作流：打开弹窗并可选预填当前会话最后一条用户消息 */
    onOpenSkillToWorkflow?: (initialSkillText?: string) => void;
    chatAgentGenPrefs?: ChatAgentGenPrefs;
    onSetChatAgentGenPrefs?: (next: ChatAgentGenPrefs) => void;
    onResolveAgentChoice?: (messageId: string, choiceId: string, choiceLabel?: string) => void;
    onPatchChatMessage?: (messageId: string, patch: Partial<import('../../types').ChatMessage>) => void;
    onBindLocalSkillRoot?: () => void;
    localSkillPermission?: import('../../utils/localSkillPermission').LocalSkillPermissionMode;
    onSetLocalSkillPermission?: (mode: import('../../utils/localSkillPermission').LocalSkillPermissionMode) => void;
    onUndoLocalSkillEdit?: (messageId: string, undoId: string) => void;
    onReviewLocalSkillFile?: (absPath: string, opts?: { copy?: boolean }) => void;
    /** 双击 Chat 历史附件打开全局灯箱 */
    onOpenChatMediaLightbox?: (file: ChatFile, displaySrc: string) => void;
    /** 画布节点快照：@ 弹层「从画布上选择」 */
    getCanvasAtMentionItems?: () => AtMentionImageAssetItem[];
    /** 把记忆文件正文落到画布文字节点 */
    onAddTextNodeToCanvas?: (payload: { name: string; markdown: string }) => void;
    /** Local Skill 图片预览发送到画布（input-image） */
    onSendImageToCanvas?: (imageUrls: string[]) => void | Promise<void>;
    onSendLocalSkillImageToCanvas?: (payload: { rootPath: string; relPath: string }) => void | Promise<void>;
    onAddLocalSkillWorkspace?: () => void;
    onOpenLocalSkillWorkspace?: (rootPath: string) => void;
    onRemoveLocalSkillWorkspace?: (rootPath: string) => void;
    localSkillWorkspaces?: string[];
}

const CHAT_FONT_SIZE_MAP: Record<ChatFontSize, number> = { small: 12, medium: 13, large: 15 };

const CHAT_HISTORY_MESSAGE_OPTIONS = [
    { value: '3', label: '回读3条' },
    { value: '5', label: '回读5条' },
    { value: '10', label: '回读10条' },
    { value: '20', label: '回读20条' },
    { value: '50', label: '回读50条' },
    { value: '100', label: '回读100条' },
    { value: '150', label: '回读150条' },
    { value: '200', label: '回读200条' },
];

const CHAT_PANEL_MODE_OPTIONS: { value: ChatSessionMode; label: string }[] = [
    { value: 'normal', label: '普通' },
    { value: 'skill', label: 'Skill' },
    { value: 'agent', label: 'Agent' },
];

const CHAT_EMPTY_QUICK_CHIPS: Record<ChatSessionMode, { label: string; prompt: string }[]> = {
    normal: [
        { label: '润色提示词', prompt: '帮我把这段画面描述润色成更精致的视觉提示词：' },
        { label: '分析参考图', prompt: '帮我分析 @ 参考图的光影、构图与色彩风格' },
        { label: '头脑风暴', prompt: '围绕下面这个主题，给我 3 个风格迥异的视觉创意方向：' },
    ],
    skill: [
        { label: '新建 Skill', prompt: '我想创建一个可复用的创作 Skill，触发场景是：' },
        { label: '整理当前风格', prompt: '帮我把当前画布的视觉风格整理成一套固定提示词 Skill' },
        { label: '分镜模板 Skill', prompt: '帮我做一个自动输出四宫格分镜脚本与提示词的 Skill' },
    ],
    agent: [
        { label: '画布生图', prompt: '帮我根据以下创意规划画面并直接在画布生成：' },
        { label: '分镜拆解', prompt: '为下面这段剧情拆解 4 个连续分镜并生成到画布：' },
        { label: '延展参考图', prompt: '基于 @ 参考图延展生成一组不同景别与视角的画面' },
    ],
    'local-skill': [
        { label: '读取素材', prompt: '先读取当前工作区里的素材并总结结构' },
        { label: '编写技能', prompt: '在当前工作区里帮我新建一个技能包：' },
    ],
};

function isLocalSkillHistorySession(session: ChatSession): boolean {
    if (session.mode === 'skill') return false;
    return session.mode === 'local-skill' || Boolean(session.localSkillRootPath);
}

const CHAT_API_PROTOCOL_OPTIONS: { value: ChatApiProtocol; label: string }[] = [
    { value: 'chat', label: 'Chat' },
    { value: 'responses', label: 'Responses' },
];

const USER_MESSAGE_COLLAPSE_LINES = 3;
const CHAT_ASSISTANT_COLLAPSE_LINES = 3;
const CHAT_VIRTUALIZE_THRESHOLD = 32;
const CHAT_MESSAGE_ESTIMATED_HEIGHT = 112;
const CHAT_MESSAGE_ROW_GAP_PX = 0;
const CHAT_MESSAGE_OVERSCAN_PX = 420;
const CHAT_MESSAGE_DEFAULT_VIEWPORT_HEIGHT = 720;
/** 会话下拉顶部最多展示条数，其余收进「更早的对话」按需展开 */
const CHAT_SESSION_RECENT_LIMIT = 3;

type ChatSelectionQuoteUi = {
    text: string;
    messageId: string;
    role: 'user' | 'assistant';
    top: number;
    left: number;
    width: number;
    height: number;
};

function ChatQuoteHoverPreview({
    anchorRect,
    text,
    isDark,
}: {
    anchorRect: DOMRect;
    text: string;
    isDark: boolean;
}) {
    useUiLanguage();
    const left = anchorRect.left + anchorRect.width / 2;
    const top = anchorRect.top - 8;

    return createPortal(
        <div
            className="pointer-events-none fixed z-[200]"
            data-chat-quote-hover-preview
            style={{
                left,
                top,
                transform: 'translate(-50%, -100%)',
            }}
        >
            <div
                className={`sketch-chat-quote-hover-card ${
                    isDark ? 'sketch-chat-quote-hover-card-dark' : ''
                }`}
            >
                <div
                    className={`sketch-chat-quote-hover-text chat-markdown prose prose-sm max-w-none dark:prose-invert ${isDark ? 'text-zinc-200' : 'text-zinc-700'}`}
                    dangerouslySetInnerHTML={{ __html: renderMarkdown(text) }}
                />
                <div className="sketch-chat-quote-hover-label">{tUi("引用文本")}</div>
            </div>
        </div>,
        document.body,
    );
}

function ChatQuoteInputChip({
    quote,
    isDark,
    onClear,
}: {
    quote: ChatMessageQuote;
    isDark: boolean;
    onClear: () => void;
}) {
    useUiLanguage();
    const [hovered, setHovered] = useState(false);
    const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
    const chipRef = useRef<HTMLDivElement>(null);

    return (
        <>
            <div
                ref={chipRef}
                className="sketch-chat-attach-thumb-wrap sketch-chat-quote-chip-wrap group"
                onMouseEnter={() => {
                    const el = chipRef.current;
                    if (!el) return;
                    setAnchorRect(el.getBoundingClientRect());
                    setHovered(true);
                }}
                onMouseLeave={() => {
                    setHovered(false);
                    setAnchorRect(null);
                }}
            >
                <button
                    type="button"
                    onClick={onClear}
                    className={`sketch-chat-attach-thumb-remove ${isDark ? 'sketch-chat-attach-thumb-remove-dark' : ''}`}
                    title={tUi("取消引用")}
                    aria-label={tUi("取消引用")}
                >
                    <X size={12} strokeWidth={2} />
                </button>
                <div
                    className={`sketch-chat-attach-thumb sketch-chat-quote-chip ${
                        isDark ? 'sketch-chat-quote-chip-dark' : ''
                    }`}
                    title={tUi("引用文本")}
                    aria-label={tUi("引用文本")}
                >
                    <Quote size={16} strokeWidth={2} aria-hidden />
                </div>
            </div>
            {hovered && anchorRect ? (
                <ChatQuoteHoverPreview
                    anchorRect={anchorRect}
                    text={quote.fullContent || quote.snippet}
                    isDark={isDark}
                />
            ) : null}
        </>
    );
}

function ChatSelectionQuoteBar({
    ui,
    isDark,
    onQuote,
}: {
    ui: ChatSelectionQuoteUi;
    isDark: boolean;
    onQuote: () => void;
}) {
    useUiLanguage();
    const left = ui.left + ui.width / 2;
    const top = ui.top - 8;

    return createPortal(
        <div
            className="fixed z-[210]"
            data-chat-selection-quote-bar
            style={{
                left,
                top,
                transform: 'translate(-50%, -100%)',
            }}
        >
            <button
                type="button"
                className={`sketch-chat-selection-quote-btn ${
                    isDark ? 'sketch-chat-selection-quote-btn-dark' : ''
                }`}
                onMouseDown={(e) => {
                    // 避免 mousedown 清掉选区导致 click 读不到文字
                    e.preventDefault();
                    e.stopPropagation();
                }}
                onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onQuote();
                }}
            >
                <Quote size={13} strokeWidth={2.25} aria-hidden />
                <span>{tUi("加入引用")}</span>
            </button>
        </div>,
        document.body,
    );
}

function chatInputAttachHoverKey(file: ChatInputFile, idx: number): string {
    return String(file._assetId || file._pendingToken || `${file.name || file.displayName || 'f'}-${idx}`);
}

function chatInputAttachStillPresent(
    files: ChatInputFile[],
    hovered: { fileKey: string; fileName: string },
): boolean {
    return files.some((file, idx) => {
        if (chatInputAttachHoverKey(file, idx) === hovered.fileKey) return true;
        // 转码完成后 _pendingToken 会换成 _assetId，用文件名兜住同一项，避免悬停预览闪断
        return (file.displayName || file.name || 'unnamed') === hovered.fileName;
    });
}

function ChatInputAttachStrip({
    files,
    isDark,
    quotedMessage,
    onClearQuote,
    onRemove,
    onClearAll,
}: {
    files: ChatInputFile[];
    isDark: boolean;
    quotedMessage?: ChatMessageQuote | null;
    onClearQuote?: () => void;
    onRemove: (index: number) => void;
    onClearAll: () => void;
}) {
    useUiLanguage();
    const [hovered, setHovered] = useState<{
        fileKey: string;
        rect: DOMRect;
        previewSrc: string;
        fileName: string;
        isVideo: boolean;
    } | null>(null);

    const clearHover = useCallback(() => setHovered(null), []);

    useLayoutEffect(() => {
        if (!hovered) return;
        if (!chatInputAttachStillPresent(files, hovered)) {
            setHovered(null);
        }
    }, [files, hovered]);

    const showHoverPreview = hovered != null && Boolean(hovered.previewSrc);
    const hasQuote = Boolean(quotedMessage && onClearQuote);
    const hasFiles = files.length > 0;
    if (!hasQuote && !hasFiles) return null;

    return (
        <>
            <div className={`sketch-chat-attach-row ${isDark ? 'sketch-chat-attach-row-dark' : ''}`}>
                <div className="sketch-chat-attach-scroll rh-scroll-minimal">
                    <div className="sketch-chat-attach-strip">
                    {hasQuote && quotedMessage && onClearQuote ? (
                        <div className="sketch-chat-attach-item group shrink-0">
                            <ChatQuoteInputChip
                                quote={quotedMessage}
                                isDark={isDark}
                                onClear={onClearQuote}
                            />
                        </div>
                    ) : null}
                    {files.map((file, idx) => {
                        const fileKey = chatInputAttachHoverKey(file, idx);
                        return (
                        <div key={`${file._assetId || file.name || 'f'}-${idx}`} className="sketch-chat-attach-item group shrink-0">
                            <ChatInputAttachThumb
                                file={file}
                                isDark={isDark}
                                onRemove={() => {
                                    clearHover();
                                    onRemove(idx);
                                }}
                                onHover={(rect, previewSrc, fileName, isVideo) =>
                                    setHovered({ fileKey, rect, previewSrc, fileName, isVideo })
                                }
                                onLeave={clearHover}
                            />
                        </div>
                        );
                    })}
                    </div>
                </div>
                {hasFiles ? (
                    <button
                        type="button"
                        className="sketch-chat-attach-clear-btn"
                        onPointerDown={clearHover}
                        onClick={() => {
                            clearHover();
                            onClearAll();
                        }}
                        title={tUi("清除")}
                        aria-label={tUi("清除全部附件")}
                    >
                        <X size={14} strokeWidth={2} />
                    </button>
                ) : null}
            </div>
            <ChatAttachHoverPreview preview={showHoverPreview ? hovered : null} isDark={isDark} />
        </>
    );
}

function CollapsibleUserMessageText({
    content,
    remeasureKey,
    expanded,
    onExpandedChange,
}: {
    content: string;
    remeasureKey?: string | number;
    expanded?: boolean;
    onExpandedChange?: (expanded: boolean) => void;
}) {
    useUiLanguage();
    const [internalExpanded, setInternalExpanded] = useState(false);
    const isExpanded = expanded ?? internalExpanded;
    const setExpanded = useCallback(
        (next: boolean | ((prev: boolean) => boolean)) => {
            const resolved = typeof next === 'function' ? next(isExpanded) : next;
            onExpandedChange?.(resolved);
            if (expanded === undefined) setInternalExpanded(resolved);
        },
        [expanded, isExpanded, onExpandedChange],
    );
    const [needsCollapse, setNeedsCollapse] = useState(false);
    const textRef = useRef<HTMLDivElement>(null);

    useLayoutEffect(() => {
        const el = textRef.current;
        if (!el || !content.trim()) {
            setNeedsCollapse(false);
            return;
        }
        const lineHeight = parseFloat(getComputedStyle(el).lineHeight) || 20;
        setNeedsCollapse(el.scrollHeight > lineHeight * USER_MESSAGE_COLLAPSE_LINES + 2);
    }, [content, remeasureKey]);

    if (!content.trim()) return null;

    const collapsed = needsCollapse && !isExpanded;

    return (
        <div className={`sketch-chat-user-text-wrap ${needsCollapse ? 'sketch-chat-user-text-wrap--collapsible' : ''}`}>
            <div
                ref={textRef}
                className={`whitespace-pre-wrap sketch-chat-user-text ${collapsed ? 'sketch-chat-user-text--collapsed' : ''}`}
            >
                {content}
            </div>
            {needsCollapse ? (
                <button
                    type="button"
                    className="sketch-chat-user-fold-btn"
                    onClick={() => setExpanded((v) => !v)}
                    title={isExpanded ? tUi("收起") : tUi("展开全文")}
                    aria-expanded={isExpanded}
                >
                    <ChevronDown size={12} className={`transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                </button>
            ) : null}
        </div>
    );
}

/** qiaodomayi 风格的画布级文件抽屉：独立于消息流，展示与 Agent 每轮实际回读相同的内容。 */
function referencePoolQuoteMarkdown(item: ChatAgentReferencePoolItem): string {
    return [
        item.title,
        referencePoolCardMeta(item),
        item.consumedUsage,
        item.usage,
        item.facts,
    ].filter(Boolean).join('\n');
}

function memoryFileAnchorChipHtml(
    pool: ChatAgentReferencePoolItem[],
    canvasItems: AtMentionImageAssetItem[],
    mention: MemoryFileNodeMention,
    isDark: boolean,
): string {
    const fromPool = mention.imageIndex
        ? resolveMemoryFileAnchor(pool, {
            imageIndex: mention.imageIndex,
            fileName: mention.fileName || mention.title,
            nodeId: mention.nodeId,
        })
        : pool.find((item) => item.assetId === mention.nodeId || item.id === mention.nodeId);
    const fromCanvas = canvasItems.find((item) =>
        item.sourceCanvasNodeId === mention.nodeId || item.canvasAssetId === mention.nodeId,
    );
    const label = memoryFileAnchorLabel(
        fromPool?.title || fromCanvas?.name || mention.title,
        mention.fileName || '',
        mention.imageIndex || 0,
    ) || mention.role || '成品';
    const src = acceptHistoryListDisplayUrl(fromPool?.preview)
        || acceptHistoryListDisplayUrl(fromCanvas?.thumbnailUrl)
        || '';
    const img = src ? `<img src="${escapeChatMarkdownHtml(resolveCompactUiThumbnailUrl(src))}" alt="" />` : '';
    const refAttr = fromPool ? ` data-memory-ref-id="${escapeChatMarkdownHtml(fromPool.id)}"` : '';
    const nodeAttr = mention.nodeId ? ` data-memory-node-id="${escapeChatMarkdownHtml(mention.nodeId)}"` : '';
    return `<button type="button" class="sketch-chat-agent-inline-ref${isDark ? ' is-dark' : ''}"${refAttr}${nodeAttr} title="${escapeChatMarkdownHtml(label)}">${img}<span class="sketch-chat-agent-inline-ref-label">${escapeChatMarkdownHtml(label)}</span></button>`;
}

const MEMORY_DRAWER_MIN_WIDTH = 220;
const MEMORY_DRAWER_WIDTH_KEY = 'sketch-memory-drawer-width';

function readMemoryDrawerWidth(fallback: number): number {
    try {
        const saved = Number(sessionStorage.getItem(MEMORY_DRAWER_WIDTH_KEY));
        if (Number.isFinite(saved) && saved >= MEMORY_DRAWER_MIN_WIDTH) return saved;
    } catch { /* ignore */ }
    return fallback;
}

function clampMemoryDrawerWidth(width: number, rightOffset: number): number {
    const max = typeof window === 'undefined'
        ? 480
        : Math.max(MEMORY_DRAWER_MIN_WIDTH, window.innerWidth - rightOffset - 26);
    return Math.min(max, Math.max(MEMORY_DRAWER_MIN_WIDTH, width));
}

function ChatAgentMemoryFilesDrawer({
    project,
    contextLog,
    referencePool,
    isDark,
    rightOffset,
    onClose,
    onAddToCanvas,
    onSendImageToCanvas,
    onQuoteToChat,
    getCanvasAtMentionItems,
}: {
    project?: ChatAgentCreativeProject;
    contextLog?: string;
    referencePool?: ChatAgentReferencePoolItem[];
    isDark: boolean;
    rightOffset: number;
    onClose: () => void;
    onAddToCanvas?: (file: { name: string; markdown: string }) => void;
    onSendImageToCanvas?: (imageUrls: string[]) => void | Promise<void>;
    onQuoteToChat?: (file: { name: string; markdown: string }) => void;
    getCanvasAtMentionItems?: () => AtMentionImageAssetItem[];
}) {
    useUiLanguage();
    const [activeFileId, setActiveFileId] = useState<ChatAgentMemoryFileId | null>(null);
    const [activePoolId, setActivePoolId] = useState<string | null>(null);
    const [listTab, setListTab] = useState<'refs' | 'files'>('refs');
    const [copied, setCopied] = useState(false);
    const [isResizing, setIsResizing] = useState(false);
    const files = useMemo(
        () => buildChatAgentMemoryFiles({ project, contextLog }).filter((file) => file.ready),
        [project, contextLog],
    );
    const pool = referencePool || [];
    const activeFile = files.find((file) => file.id === activeFileId) ?? null;
    const activeRef = pool.find((item) => item.id === activePoolId) ?? null;
    const showTabs = pool.length > 0 && files.length > 0;
    const activeList = showTabs ? listTab : (pool.length > 0 ? 'refs' : 'files');
    const canvasItems = getCanvasAtMentionItems?.() || [];
    const activeFileHtml = activeFile
        ? replaceMemoryFileNodeMentions(renderMarkdown(activeFile.markdown), (mention) =>
            memoryFileAnchorChipHtml(pool, canvasItems, mention, isDark),
        )
        : '';
    const chatGap = 10;
    const [drawerWidth, setDrawerWidth] = useState(() =>
        clampMemoryDrawerWidth(readMemoryDrawerWidth(pool.length ? 260 : 300), rightOffset),
    );
    const drawerWidthRef = useRef(drawerWidth);
    drawerWidthRef.current = drawerWidth;

    useEffect(() => {
        setDrawerWidth((width) => clampMemoryDrawerWidth(width, rightOffset));
    }, [rightOffset]);

    const onDrawerResizeStart = (event: React.PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) return;
        event.preventDefault();
        const startX = event.clientX;
        const startWidth = drawerWidthRef.current;
        setIsResizing(true);
        const onMove = (moveEvent: PointerEvent) => {
            const next = clampMemoryDrawerWidth(startWidth + (startX - moveEvent.clientX), rightOffset);
            drawerWidthRef.current = next;
            setDrawerWidth(next);
        };
        const onUp = () => {
            setIsResizing(false);
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            try {
                sessionStorage.setItem(MEMORY_DRAWER_WIDTH_KEY, String(drawerWidthRef.current));
            } catch { /* ignore */ }
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
    };
    const copyFile = async () => {
        const text = activeRef
            ? referencePoolQuoteMarkdown(activeRef)
            : activeFile?.markdown || '（暂无内容）';
        try {
            await copyTextToClipboard(text);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
        } catch {
            /* clipboard unavailable */
        }
    };
    const backToList = () => {
        setActiveFileId(null);
        setActivePoolId(null);
    };

    if (typeof document === 'undefined') return null;

    return createPortal(
        <aside
            className={`sketch-chat-memory-files-drawer sketch-chat-canvas-files-drawer ${isDark ? 'sketch-chat-memory-files-drawer-dark dark' : ''}`}
            style={{ right: rightOffset + chatGap, width: drawerWidth }}
            aria-label={pool.length ? tUi("参考池") : tUi("项目记忆文件")}
        >
            <div
                className={`sketch-chat-resize-wrap ${isResizing ? 'sketch-chat-resize-wrap--active' : ''}`}
                onPointerDown={onDrawerResizeStart}
                title={tUi("拖动调整宽度")}
            >
                <div className={`sketch-chat-resize-handle ${isDark ? 'sketch-chat-resize-handle-dark' : ''}`} />
            </div>
            <div className="sketch-chat-memory-files-drawer-body">
            {activeRef ? (
                <>
                <div className={`flex h-12 shrink-0 items-center gap-2 border-b px-3 ${isDark ? 'border-white/10' : 'border-zinc-200'}`}>
                    <button
                        type="button"
                        className={`grid h-8 w-8 place-items-center rounded-lg transition-colors ${isDark ? 'text-zinc-400 hover:bg-white/8 hover:text-white' : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900'}`}
                        onClick={backToList}
                        title={tUi("返回参考")}
                    >
                        <ChevronLeft size={14} />
                    </button>
                    <span className={`min-w-0 flex-1 truncate text-[12px] font-medium ${isDark ? 'text-zinc-100' : 'text-zinc-800'}`}>{activeRef.title}</span>
                    <button
                        type="button"
                        className={`text-[10.5px] transition-opacity hover:opacity-70 ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}
                        onClick={() => void copyFile()}
                    >
                        {copied ? tUi("已复制 ✓") : tUi("复制")}
                    </button>
                    <button
                        type="button"
                        className={`grid h-8 w-8 place-items-center rounded-lg transition-colors ${isDark ? 'text-zinc-400 hover:bg-white/8 hover:text-white' : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900'}`}
                        onClick={onClose}
                        title={tUi("关闭参考")}
                    >
                        <X size={15} />
                    </button>
                </div>
                <div className="min-h-0 flex-1 overflow-auto rh-scroll-minimal">
                    {acceptHistoryListDisplayUrl(activeRef.preview) || activeRef.assetId ? (
                        <ChatAgentInlineRefThumb
                            src={activeRef.preview}
                            assetId={activeRef.assetId}
                            className="sketch-chat-ref-pool-detail-image"
                        />
                    ) : (
                        <div className={`grid h-48 place-items-center ${isDark ? 'bg-white/4 text-zinc-600' : 'bg-zinc-100 text-zinc-400'}`}>
                            <ImageIcon size={28} />
                        </div>
                    )}
                    <div className="space-y-3 px-5 py-4">
                        <div>
                            <div className={`text-[16px] font-semibold leading-6 ${isDark ? 'text-zinc-100' : 'text-zinc-800'}`}>{activeRef.title}</div>
                            <div className={`mt-1 flex flex-wrap items-center gap-1 text-[12px] leading-[18px] ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
                                {activeRef.rank === 'primary' ? (
                                    <span className="sketch-chat-ref-pool-anchor-inline">{tUi("锚点")}</span>
                                ) : null}
                                <span>{referencePoolCardMeta(activeRef)}</span>
                            </div>
                        </div>
                        {activeRef.facts ? (
                            <p className={`whitespace-pre-wrap text-[13px] leading-5 ${isDark ? 'text-zinc-300' : 'text-zinc-600'}`}>{activeRef.facts}</p>
                        ) : null}
                        {activeRef.usage ? (
                            <div className="flex flex-col gap-2">
                                <div className={`text-[13px] font-medium leading-5 ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>{tUi("Agent如何参考")}</div>
                                <p className={`whitespace-pre-wrap text-[13px] leading-5 ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>{activeRef.usage}</p>
                            </div>
                        ) : null}
                        {activeRef.consumedUsage ? (
                            <div className="flex flex-col gap-2">
                                <div className={`text-[13px] font-medium leading-5 ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>{tUi("本轮采用")}</div>
                                <p className={`whitespace-pre-wrap text-[13px] leading-5 ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>{activeRef.consumedUsage}</p>
                            </div>
                        ) : null}
                    </div>
                </div>
                <div className={`grid shrink-0 grid-cols-2 gap-2 border-t px-3 py-2.5 ${isDark ? 'border-white/10' : 'border-zinc-200'}`}>
                    <button
                        type="button"
                        disabled={!onSendImageToCanvas || !(activeRef.url || activeRef.preview)}
                        className={`h-8 rounded-full px-3 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${isDark ? 'bg-white/10 text-zinc-100 hover:bg-white/16' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'}`}
                        onClick={() => {
                            const src = activeRef.url || activeRef.preview;
                            if (src) void onSendImageToCanvas?.([src]);
                        }}
                    >
                        {tUi("添加到画布")}</button>
                    <button
                        type="button"
                        disabled={!onQuoteToChat}
                        className={`h-8 rounded-full px-3 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${isDark ? 'bg-white/10 text-zinc-100 hover:bg-white/16' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'}`}
                        onClick={() => onQuoteToChat?.({
                            name: activeRef.title,
                            markdown: referencePoolQuoteMarkdown(activeRef),
                        })}
                    >
                        {tUi("添加到对话")}</button>
                </div>
                </>
            ) : activeFile ? (
                <>
                <div className={`flex h-12 shrink-0 items-center gap-2 border-b px-3 ${isDark ? 'border-white/10' : 'border-zinc-200'}`}>
                    <button
                        type="button"
                        className={`grid h-8 w-8 place-items-center rounded-lg transition-colors ${isDark ? 'text-zinc-400 hover:bg-white/8 hover:text-white' : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900'}`}
                        onClick={backToList}
                        title={tUi("返回文件列表")}
                    >
                        <ChevronLeft size={14} />
                    </button>
                    <FileText size={14} className={isDark ? 'text-zinc-400' : 'text-zinc-500'} />
                    <span className={`min-w-0 flex-1 truncate text-[12px] font-medium ${isDark ? 'text-zinc-100' : 'text-zinc-800'}`}>{activeFile.name}</span>
                    <button
                        type="button"
                        className={`text-[10.5px] transition-opacity hover:opacity-70 ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}
                        onClick={() => void copyFile()}
                        disabled={!activeFile.ready}
                    >
                        {copied ? tUi("已复制 ✓") : tUi("复制")}
                    </button>
                    <button
                        type="button"
                        className={`grid h-8 w-8 place-items-center rounded-lg transition-colors ${isDark ? 'text-zinc-400 hover:bg-white/8 hover:text-white' : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900'}`}
                        onClick={onClose}
                        title={tUi("关闭文件")}
                    >
                        <X size={15} />
                    </button>
                </div>
                <div
                    className={`chat-markdown prose prose-sm min-h-0 max-w-none flex-1 overflow-auto px-6 py-5 text-[12px] leading-6 rh-scroll-minimal dark:prose-invert ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}
                    dangerouslySetInnerHTML={{ __html: activeFileHtml }}
                    onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        if (!(e.target as Element | null)?.closest?.('[data-chat-block-copy]')) return;
                        e.preventDefault();
                        e.stopPropagation();
                        copyMarkdownCodeBlockFromEvent(e.target);
                    }}
                    onClick={(e) => {
                        const chip = (e.target as Element | null)?.closest?.('[data-memory-ref-id], [data-memory-node-id]');
                        const refId = chip?.getAttribute('data-memory-ref-id');
                        const nodeId = chip?.getAttribute('data-memory-node-id');
                        if (refId) {
                            e.preventDefault();
                            e.stopPropagation();
                            setActivePoolId(refId);
                            return;
                        }
                        if (nodeId) {
                            e.preventDefault();
                            e.stopPropagation();
                            requestCanvasNodeFocus(nodeId);
                            return;
                        }
                        if (!copyMarkdownCodeBlockFromEvent(e.target)) return;
                        e.preventDefault();
                        e.stopPropagation();
                    }}
                />
                <div className={`grid shrink-0 grid-cols-2 gap-2 border-t px-3 py-2.5 ${isDark ? 'border-white/10' : 'border-zinc-200'}`}>
                    <button
                        type="button"
                        disabled={!activeFile.ready || !onAddToCanvas}
                        className={`h-8 rounded-full px-3 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${isDark ? 'bg-white/10 text-zinc-100 hover:bg-white/16' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'}`}
                        onClick={() => onAddToCanvas?.({ name: activeFile.name, markdown: activeFile.markdown })}
                    >
                        {tUi("添加到画布")}</button>
                    <button
                        type="button"
                        disabled={!activeFile.ready || !onQuoteToChat}
                        className={`h-8 rounded-full px-3 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${isDark ? 'bg-white/10 text-zinc-100 hover:bg-white/16' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'}`}
                        onClick={() => onQuoteToChat?.({ name: activeFile.name, markdown: activeFile.markdown })}
                    >
                        {tUi("在对话中讨论")}</button>
                </div>
                </>
            ) : (
                <>
                <div className={`flex h-12 shrink-0 items-center justify-between border-b px-4 ${isDark ? 'border-white/10' : 'border-zinc-200'}`}>
                    {showTabs ? (
                        <div className="sketch-chat-memory-files-tabs">
                            <button
                                type="button"
                                className={`sketch-chat-memory-files-tab ${activeList === 'refs' ? 'is-active' : ''}`}
                                onClick={() => setListTab('refs')}
                            >
                                {tUi("参考")}</button>
                            <button
                                type="button"
                                className={`sketch-chat-memory-files-tab ${activeList === 'files' ? 'is-active' : ''}`}
                                onClick={() => setListTab('files')}
                            >
                                {tUi("项目文件")}</button>
                        </div>
                    ) : (
                        <div className={`truncate text-[12px] font-medium ${isDark ? 'text-zinc-100' : 'text-zinc-800'}`}>{pool.length ? tUi("参考") : tUi("文件")}</div>
                    )}
                    <button
                        type="button"
                        className={`grid h-8 w-8 place-items-center rounded-lg transition-colors ${isDark ? 'text-zinc-400 hover:bg-white/8 hover:text-white' : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900'}`}
                        onClick={onClose}
                        title={pool.length ? tUi("关闭参考") : tUi("关闭文件")}
                    >
                        <X size={15} />
                    </button>
                </div>
                <div className="min-h-0 flex-1 overflow-auto px-3 py-2 rh-scroll-minimal">
                {activeList === 'refs' && pool.length > 0 ? (
                    <div className="sketch-chat-ref-pool-grid">
                        {pool.map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                className={`sketch-chat-ref-pool-card ${isDark ? 'is-dark' : ''}`}
                                onClick={() => setActivePoolId(item.id)}
                            >
                                <span className="sketch-chat-ref-pool-thumb">
                                    <div className="sketch-chat-ref-pool-fallback">
                                        {acceptHistoryListDisplayUrl(item.preview) || item.assetId ? (
                                            <ChatAgentInlineRefThumb src={item.preview} assetId={item.assetId} />
                                        ) : (
                                            <ImageIcon size={18} />
                                        )}
                                    </div>
                                    {item.rank === 'primary' ? (
                                        <span className="sketch-chat-ref-pool-anchor">{tUi("锚点")}</span>
                                    ) : null}
                                </span>
                                <span className="sketch-chat-ref-pool-card-title">{item.title}</span>
                                <span className="sketch-chat-ref-pool-card-meta">{referencePoolCardMeta(item)}</span>
                            </button>
                        ))}
                    </div>
                ) : null}
                {activeList === 'files' && files.length > 0 ? (
                    <div className="space-y-1">
                        {files.map((file) => (
                            <button
                                key={file.id}
                                type="button"
                                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${isDark ? 'hover:bg-white/7' : 'hover:bg-zinc-100'}`}
                                onClick={() => setActiveFileId(file.id)}
                            >
                                <FileText size={15} className={isDark ? 'text-zinc-400' : 'text-zinc-500'} />
                                <span className={`min-w-0 flex-1 truncate text-[12px] ${isDark ? 'text-zinc-200' : 'text-zinc-700'}`}>{file.name}</span>
                                <ChevronRight size={13} className={isDark ? 'text-zinc-600' : 'text-zinc-300'} />
                            </button>
                        ))}
                    </div>
                ) : null}
                </div>
                </>
            )}
            </div>
        </aside>,
        document.body,
    );
}

function formatGenerationQuality(raw?: string): string | undefined {
    const value = String(raw || '').trim();
    if (!value) return undefined;
    const map: Record<string, string> = {
        high: '高',
        medium: '中',
        low: '低',
        hd: 'HD',
        standard: 'Std',
        auto: '自动',
        '高画质': '高',
        '中画质': '中',
        '低画质': '低',
    };
    return map[value.toLowerCase()] || map[value] || value;
}

function formatGenerationResolution(raw?: string): string | undefined {
    const value = String(raw || '').trim();
    if (!value) return undefined;
    if (/^auto$/i.test(value)) return undefined;
    const compact = value.replace(/\s/g, '');
    if (/^(1|2|4)k$/i.test(compact)) return compact.toUpperCase();
    return value;
}

function formatGenerationRatio(raw?: string): string | undefined {
    const value = String(raw || '').trim();
    if (!value || value === '智能' || /^auto$/i.test(value)) return undefined;
    return value.replace(/\s/g, '');
}

export function ChatAgentGenerationCard({
    receipt,
    assets,
    canvasItems,
    getCanvasAtMentionItems,
    isDark,
}: {
    receipt: ChatAgentGenerationReceipt;
    assets: ChatAgentReferenceAsset[];
    canvasItems: AtMentionImageAssetItem[];
    getCanvasAtMentionItems?: () => AtMentionImageAssetItem[];
    isDark: boolean;
}) {
    useUiLanguage();
    const [expanded, setExpanded] = useState(false);
    const [referenceNotice, setReferenceNotice] = useState('');
    const prompt = String(receipt.prompt || '').trim();
    const needsFold = prompt.length > 140 || prompt.split('\n').length > 3;
    const referenceGroups = collectGenerationReferenceGroups(receipt, assets, canvasItems);
    const modelLogo = resolveModelBrandLogoUrl(receipt.modelId || receipt.model, 'image', isDark);
    const ratio = formatGenerationRatio(receipt.ratio);
    const resolution = formatGenerationResolution(receipt.resolution);
    const quality = formatGenerationQuality(receipt.quality);
    const quantity = Math.max(1, Math.round(Number(receipt.quantity) || 1));
    const params = [ratio, resolution, quality, `${quantity}x`].filter(Boolean) as string[];

    return (
        <div className={`sketch-chat-agent-generation-wrap ${isDark ? 'is-dark' : ''}`}>
            <section
                className={`sketch-chat-agent-generation-card is-locatable ${isDark ? 'is-dark' : ''}`}
                onClick={() => requestCanvasNodeFocus(receipt.nodeId)}
                title={tUi("定位到画布节点")}
            >
                <header className="sketch-chat-agent-generation-head">
                    <span className="sketch-chat-agent-generation-kind">
                        <ImageIcon size={13} strokeWidth={1.8} />
                        {tUi("图片生成")}</span>
                    {needsFold ? (
                        <button
                            type="button"
                            className="sketch-chat-agent-generation-expand"
                            onClick={(event) => {
                                event.stopPropagation();
                                setExpanded((value) => !value);
                            }}
                            aria-expanded={expanded}
                            title={expanded ? tUi("收起提示词") : tUi("展开提示词")}
                        >
                            <ChevronRight size={12} strokeWidth={2} className={expanded ? 'rotate-90' : ''} />
                        </button>
                    ) : null}
                </header>
                <div className="sketch-chat-agent-generation-body">
                    <div className={`sketch-chat-agent-generation-well ${expanded ? 'is-expanded' : ''}`}>
                        {receipt.title && receipt.title !== '图片生成' ? (
                            <div className="sketch-chat-agent-generation-title">{receipt.title}</div>
                        ) : null}
                        {referenceGroups.length > 0 ? (
                            <div className="sketch-chat-agent-generation-ref-groups">
                                {referenceGroups.map((group) => (
                                    <div key={group.role} className="sketch-chat-agent-generation-ref-group">
                                        <span className="sketch-chat-agent-generation-ref-group-label">{group.label}</span>
                                        <div className="sketch-chat-agent-generation-refs">
                                            {group.items.map((item, index) => (
                                                <button
                                                    key={`${item.sourceNodeId || item.assetId || item.index}-${index}`}
                                                    type="button"
                                                    className="sketch-chat-agent-generation-ref"
                                                    title={tUi("定位到参考图：{0}", item.name)}
                                                    onClick={(event) => {
                                                        event.stopPropagation();
                                                        if (item.sourceNodeId) {
                                                            setReferenceNotice('');
                                                            requestCanvasNodeFocus(item.sourceNodeId);
                                                        } else {
                                                            setReferenceNotice('未找到对应的画布参考图。');
                                                        }
                                                    }}
                                                >
                                                    {item.src || item.assetId ? (
                                                        <ChatAgentInlineRefThumb src={item.src} assetId={item.assetId} />
                                                    ) : (
                                                        <span className="sketch-chat-agent-generation-ref-placeholder">{tUi("图")}</span>
                                                    )}
                                                    <span>{item.name}</span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : null}
                        {prompt ? (
                            <p className={`sketch-chat-agent-generation-prompt ${needsFold && !expanded ? 'is-clamped' : ''}`}>
                                {splitGenerationPromptReferences(prompt, receipt, assets, canvasItems).map((part, index) => (
                                    part.kind === 'text' ? <React.Fragment key={index}>{part.text}</React.Fragment> : (
                                        <button
                                            key={index}
                                            type="button"
                                            className={`sketch-chat-agent-inline-ref ${isDark ? 'is-dark' : ''}`}
                                            title={tUi("定位到参考图：{0}", part.title)}
                                            onClick={(event) => {
                                                event.stopPropagation();
                                                const currentItems = getCanvasAtMentionItems?.() || canvasItems;
                                                const currentPart = splitGenerationPromptReferences(prompt, receipt, assets, currentItems)[index];
                                                const targetId = currentPart?.kind === 'reference' ? currentPart.sourceNodeId : undefined;
                                                if (targetId && currentItems.some((item) => item.sourceCanvasNodeId === targetId)) {
                                                    setReferenceNotice('');
                                                    requestCanvasNodeFocus(targetId);
                                                } else {
                                                    setReferenceNotice('未找到唯一对应的画布参考图，素材可能尚未放入画布、已被删除或存在多个副本。');
                                                }
                                            }}
                                        >
                                            <ChatAgentInlineRefThumb src={part.src} assetId={part.assetId} />
                                            <span className="sketch-chat-agent-inline-ref-label">{part.label}</span>
                                        </button>
                                    )
                                ))}
                            </p>
                        ) : null}
                        {referenceNotice ? <div role="status" className="mt-2 text-xs opacity-70">{referenceNotice}</div> : null}
                    </div>
                </div>
                <footer className="sketch-chat-agent-generation-foot">
                    <span className="sketch-chat-agent-generation-model">
                        {modelLogo ? (
                            <img className="sketch-chat-agent-generation-model-logo" src={modelLogo} alt="" />
                        ) : null}
                        {receipt.model || tUi("自动模型")}
                    </span>
                    <span className="sketch-chat-agent-generation-foot-right">
                        {params.length > 0 ? (
                            <span className="sketch-chat-agent-generation-params">
                                {params.map((param, index) => (
                                    <span key={`${param}-${index}`} className="sketch-chat-agent-generation-param">
                                        {param}
                                    </span>
                                ))}
                            </span>
                        ) : null}
                    </span>
                </footer>
            </section>
            {receipt.durationSeconds ? (
                <div className="sketch-chat-agent-generation-duration">{tUi("处理了 ")}{receipt.durationSeconds}s</div>
            ) : null}
        </div>
    );
}

function messageHasOpenAgentChoice(msg: {
    role?: string;
    agentStatus?: string;
    agentPendingChoice?: {
        resolvedChoiceId?: string;
        choices?: unknown[];
        questions?: unknown[];
    };
}): boolean {
    if (msg.role && msg.role !== 'assistant') return false;
    const pending = msg.agentPendingChoice;
    if (!pending || pending.resolvedChoiceId || msg.agentStatus === 'done') return false;
    return Boolean(pending.choices?.length || pending.questions?.length);
}

function ChatAssistantMessageContent({
    msg,
    isDark,
    selected,
    chatFontSize,
    isChatSending,
    isAgentPanelMode,
    isSkillPanelMode,
    chatAgentGenPrefs,
    onSetChatAgentGenPrefs,
    onPatchChatMessage,
    onSendChatMessage,
    onQuoteChatMessage,
    isLastAssistantMessage = false,
    onResendChatMessage,
    onResolveAgentChoice,
    sessionReferenceAssets,
    onUndoLocalSkillEdit,
    onReviewLocalSkillFile,
    localSkillWorkspaceRoot,
    getCanvasAtMentionItems,
}: {
    msg: ChatMessage;
    isDark: boolean;
    selected: boolean;
    chatFontSize: ChatFontSize;
    isChatSending: boolean;
    isAgentPanelMode?: boolean;
    isSkillPanelMode?: boolean;
    chatAgentGenPrefs?: ChatAgentGenPrefs;
    onSetChatAgentGenPrefs?: (next: ChatAgentGenPrefs) => void;
    onPatchChatMessage?: (messageId: string, patch: Partial<ChatMessage>) => void;
    onSendChatMessage?: (content: string) => void;
    onQuoteChatMessage?: (msg: ChatMessage) => void;
    isLastAssistantMessage?: boolean;
    onResendChatMessage?: (errorMessageId: string) => void;
    onResolveAgentChoice?: (messageId: string, choiceId: string, choiceLabel?: string) => void;
    sessionReferenceAssets?: ChatAgentReferenceAsset[];
    onUndoLocalSkillEdit?: (messageId: string, undoId: string) => void;
    onReviewLocalSkillFile?: (absPath: string, opts?: { copy?: boolean }) => void;
    localSkillWorkspaceRoot?: string;
    getCanvasAtMentionItems?: () => AtMentionImageAssetItem[];
}) {
    useUiLanguage();
    const [folded, setFolded] = useState(() => Boolean(msg.contentFolded));
    const [needsFold, setNeedsFold] = useState(false);
    const contentRef = useRef<HTMLDivElement>(null);
    const isError = isChatErrorMessage(msg);
    const generationReceipts = useMemo(
        () => collectAgentGenerationReceipts(msg.toolSteps),
        [msg.toolSteps],
    );
    const taskSnapshot = useMemo(
        () => msg.agentTaskSnapshot ?? deriveAgentTaskSnapshot(msg),
        [msg],
    );
    const displayContent = useMemo(() => {
        const plan = msg.agentPlanContent?.trim() || '';
        const body = msg.content?.trim() || '';
        const merged = !plan
            ? body
            : !body || body === plan
              ? plan
              : body.startsWith(plan)
                ? body
                : `${plan}\n\n---\n\n${body}`;
        return sanitizeAgentChatContent(merged);
    }, [msg.agentPlanContent, msg.content]);
    const isLiveStreaming = Boolean(isChatSending && isLastAssistantMessage);
    const agentStreamSegments = useMemo(
        () => buildAgentStreamSegments(msg.agentMindTrace || [], msg.appliedSkillName),
        [msg.agentMindTrace, msg.appliedSkillName],
    );
    const agentTailContent = useMemo(
        () => computeAgentTailContent(displayContent, agentStreamSegments),
        [displayContent, agentStreamSegments],
    );
    const referenceAssets = sessionReferenceAssets || msg.agentReferenceAssets || [];
    const [canvasItems, setCanvasItems] = useState<AtMentionImageAssetItem[]>([]);
    useEffect(() => {
        setCanvasItems(getCanvasAtMentionItems?.() || []);
    }, [getCanvasAtMentionItems, msg.id, msg.toolSteps]);
    const displayBody = useMemo(() => {
        const visibleTail = stripAskConfirmationCopy(agentTailContent);
        const withMentions = (text: string) =>
            rewriteGenerationBodyAtMentions(text, generationReceipts, referenceAssets, canvasItems);
        if (isLiveStreaming) return withMentions(visibleTail);
        const qiaodoumayiBody = generationReceipts.length > 0
            ? formatQiaodoumayiGenerationBody(
                generationReceipts,
                canvasItems.map((item) => ({
                    id: item.sourceCanvasNodeId || item.id,
                    nodeName: item.name,
                })),
                referenceAssets,
                canvasItems,
            )
            : '';
        const tailHasCompletedLayout =
            /画布节点：/.test(visibleTail) && /核心标题|视觉风格参考|角色主体参考|设计看点/.test(visibleTail);
        if (tailHasCompletedLayout && !isBoilerplateGenerationWrapUp(visibleTail)) {
            return withMentions(visibleTail);
        }
        if (qiaodoumayiBody) return withMentions(qiaodoumayiBody);
        if (isBoilerplateGenerationWrapUp(visibleTail)) return '';
        return withMentions(visibleTail);
    }, [agentTailContent, canvasItems, generationReceipts, isLiveStreaming, referenceAssets]);
    const displayAttachments = useMemo(
        () => referenceAssetsToDisplayAttachments(referenceAssets),
        [referenceAssets],
    );
    const unreferencedAttachments = useMemo(() => {
        const ids = referencedFileIds(displayBody);
        for (const asset of referenceAssets) {
            const keys = [fileRefIdForAsset(asset), `img-${asset.index}`, asset.assetId, asset.sourceNodeId]
                .filter((key): key is string => Boolean(key));
            if (keys.some((key) => ids.has(key))) keys.forEach((key) => ids.add(key));
        }
        return displayAttachments.filter((attachment) => !ids.has(attachmentId(attachment)));
    }, [displayAttachments, displayBody, referenceAssets]);
    const mentionAttachmentsById = useMemo(() => {
        const byId = indexAttachmentMap(displayAttachments);
        for (const asset of referenceAssets) {
            const canvasMatch = canvasItems.find((item) =>
                (asset.assetId && item.canvasAssetId === asset.assetId)
                || (asset.sourceNodeId && item.sourceCanvasNodeId === asset.sourceNodeId)
                || (asset.name && item.name === asset.name),
            );
            const attachment =
                byId.get(asset.assetId || '') ||
                byId.get(asset.sourceNodeId || '') ||
                displayAttachments.find((item) => item.fileName === asset.name);
            if (!attachment) continue;
            const located = {
                ...attachment,
                sourceNodeId: attachment.sourceNodeId || asset.sourceNodeId || canvasMatch?.sourceCanvasNodeId,
            };
            byId.set(`img-${asset.index}`, located);
            if (asset.assetId) byId.set(asset.assetId, located);
            if (located.sourceNodeId) byId.set(located.sourceNodeId, located);
            byId.set(String(asset.index), located);
        }
        return byId;
    }, [canvasItems, displayAttachments, referenceAssets]);
    const nodeInfoMap = useMemo(() => {
        const map = new Map<string, { id: string; title?: string; thumb?: string }>();
        for (const item of canvasItems) {
            // collectCanvasAtMentionItems 始终为画布素材写入来源节点 ID。
            map.set(item.sourceCanvasNodeId!, {
                id: item.sourceCanvasNodeId!,
                title: item.name,
                thumb: item.thumbnailUrl || item.canvasImageUrl,
            });
        }
        for (const receipt of generationReceipts) {
            if (map.has(receipt.nodeId)) continue;
            map.set(receipt.nodeId, {
                id: receipt.nodeId,
                title: receipt.title && !/^(图片|视频)生成$/.test(receipt.title) ? receipt.title : undefined,
            });
        }
        return map;
    }, [canvasItems, generationReceipts]);
    const showMentionBody = hasMentionTokens(displayBody);
    const hasMediaRow = unreferencedAttachments.length > 0;
    const isFullWidth = hasMediaRow || showMentionBody || generationReceipts.length > 0 || Boolean(taskSnapshot);
    // 流式进行中不做 markdown parse（最贵单点），切回纯文本；结束后再全量 parse 一次
    const renderedTailMarkdown = useMemo(() => {
        if (isLiveStreaming || showMentionBody) return '';
        const html = renderMarkdown(displayBody);
        if (!localSkillWorkspaceRoot || !html) return html;
        const fallbackPath = [...(msg.localSkillEdits || [])].reverse().find((edit) => !edit.undone)?.relPath;
        return linkifyLocalSkillMarkdownHtml(html, fallbackPath);
    }, [displayBody, isLiveStreaming, localSkillWorkspaceRoot, msg.localSkillEdits, showMentionBody]);
    const tailMarkdownHtml = isLiveStreaming
        ? escapeStreamingTextToHtml(displayBody)
        : renderedTailMarkdown;
    const mentionContextPaths = useMemo(
        () => collectLocalSkillMentionContextPaths(msg),
        [msg.content, msg.agentMindTrace, msg.toolSteps],
    );
    const inlineImageHints = useMemo<LocalSkillImageDisplayHint[]>(
        () =>
            (sessionReferenceAssets || msg.agentReferenceAssets || []).map((asset) => ({
                name: asset.name,
                preview: asset.preview,
                url: asset.url,
                assetId: asset.assetId,
            })),
        [sessionReferenceAssets, msg.agentReferenceAssets],
    );
    const agentIsRunning =
        msg.agentStatus === 'thinking' ||
        msg.agentStatus === 'executing' ||
        msg.agentStatus === 'waiting_choice';
    const showSkillSkeleton = Boolean(
        isSkillPanelMode &&
            isLastAssistantMessage &&
            isChatSending &&
            (msg.agentStatus === 'thinking' || msg.agentStatus === 'executing') &&
            !msg.skillArtifact &&
            !msg.skillCreatorQuestions?.length &&
            !msg.toolSteps?.length &&
            !msg.agentPendingStep,
    );
    const showAgentTimeline =
        agentIsRunning ||
        Boolean(msg.agentReasoning?.trim()) ||
        Boolean(msg.agentStatusDetail?.trim()) ||
        Boolean(msg.toolSteps?.length) ||
        Boolean(msg.agentPendingStep) ||
        Boolean(msg.agentMindTrace?.length) ||
        Boolean(msg.agentPendingChoice);
    const showAssistantBubble = Boolean(displayBody.trim()) || isError || hasMediaRow;
    const pendingChoice = msg.agentPendingChoice;
    const showChoiceCards = messageHasOpenAgentChoice(msg) && Boolean(onResolveAgentChoice);

    const quickReplySource = msg.agentPlanContent?.trim() || msg.content;
    const showMarkdownChoiceFallback =
        !showChoiceCards &&
        Boolean(onSendChatMessage) &&
        !msg.agentQuickRepliesDismissed &&
        (msg.agentStatus === 'waiting_choice' || msg.agentStatus === 'done') &&
        Boolean(extractLetterAskChoices(quickReplySource));
    const showQuickReplyBar = !isError && showMarkdownChoiceFallback && !showChoiceCards;

    useLayoutEffect(() => {
        const el = contentRef.current;
        if (!el || !displayBody.trim() || isError) {
            setNeedsFold(false);
            return;
        }
        const lineHeight = parseFloat(getComputedStyle(el).lineHeight) || 20;
        setNeedsFold(el.scrollHeight > lineHeight * CHAT_ASSISTANT_COLLAPSE_LINES + 2);
    }, [displayBody, chatFontSize, isError, isLiveStreaming]);

    useEffect(() => {
        const root = contentRef.current;
        if (!root || !localSkillWorkspaceRoot || isLiveStreaming || isError) return;
        const controller = new AbortController();
        void hydrateLocalSkillChatImageLinks(
            root,
            localSkillWorkspaceRoot,
            mentionContextPaths,
            inlineImageHints,
            controller.signal,
        );
        return () => controller.abort();
    }, [
        tailMarkdownHtml,
        localSkillWorkspaceRoot,
        mentionContextPaths,
        inlineImageHints,
        isLiveStreaming,
        isError,
    ]);

    useEffect(() => {
        setFolded(Boolean(msg.contentFolded));
    }, [msg.id, msg.contentFolded]);

    useEffect(() => {
        if (!needsFold && msg.contentFolded) {
            onPatchChatMessage?.(msg.id, { contentFolded: false });
        }
    }, [needsFold, msg.contentFolded, msg.id, onPatchChatMessage]);

    const handleToggleFold = useCallback(() => {
        setFolded((prev) => {
            const next = !prev;
            onPatchChatMessage?.(msg.id, { contentFolded: next });
            return next;
        });
    }, [msg.id, onPatchChatMessage]);

    const handleMindCollapsedChange = useCallback(
        (collapsed: boolean) => {
            onPatchChatMessage?.(msg.id, { agentMindCollapsed: collapsed });
        },
        [msg.id, onPatchChatMessage],
    );

    const handleSkillChange = useCallback(
        (skillId: string | null, skill?: { id: string; name: string } | null) => {
            if (chatAgentGenPrefs && onSetChatAgentGenPrefs) {
                onSetChatAgentGenPrefs({ ...chatAgentGenPrefs, activeSkillId: skillId });
            }
            onPatchChatMessage?.(msg.id, {
                appliedSkillId: skillId ?? undefined,
                appliedSkillName: skill?.name,
            });
        },
        [chatAgentGenPrefs, msg.id, onPatchChatMessage, onSetChatAgentGenPrefs],
    );

    const handleQuickReply = useCallback(
        (sendText: string) => {
            onPatchChatMessage?.(msg.id, { agentQuickRepliesDismissed: true });
            onSendChatMessage?.(sendText);
        },
        [msg.id, onPatchChatMessage, onSendChatMessage],
    );

    const handleResolveChoiceFromBar = useCallback(
        (choiceId: string, choiceLabel?: string) => {
            onPatchChatMessage?.(msg.id, { agentQuickRepliesDismissed: true });
            onResolveAgentChoice?.(msg.id, choiceId, choiceLabel);
        },
        [msg.id, onPatchChatMessage, onResolveAgentChoice],
    );

    const handleCopy = useCallback(() => {
        void copyTextToClipboard(displayBody || displayContent).catch((err) => {
            console.warn('[ChatPanel] 复制失败:', err);
        });
    }, [displayBody, displayContent]);

    const handleQuote = useCallback(() => {
        onQuoteChatMessage?.(msg);
    }, [msg, onQuoteChatMessage]);

    const copyCodeBlockFromEvent = useCallback((target: EventTarget | null) => {
        return copyMarkdownCodeBlockFromEvent(target);
    }, []);

    const openLocalSkillPath = useCallback(
        (relOrAbs: string, copy?: boolean) => {
            if (!onReviewLocalSkillFile) return;
            const target = localSkillWorkspaceRoot
                ? resolveLocalSkillMentionPath(localSkillWorkspaceRoot, relOrAbs, mentionContextPaths)
                : relOrAbs;
            onReviewLocalSkillFile(target, copy ? { copy: true } : undefined);
        },
        [localSkillWorkspaceRoot, mentionContextPaths, onReviewLocalSkillFile],
    );

    const renderLocalSkillMarkdown = useCallback(
        (content: string) => {
            const html = renderMarkdown(content);
            if (!localSkillWorkspaceRoot) return html;
            const fallbackPath = [...(msg.localSkillEdits || [])].reverse().find((edit) => !edit.undone)?.relPath;
            return linkifyLocalSkillMarkdownHtml(html, fallbackPath);
        },
        [localSkillWorkspaceRoot, msg.localSkillEdits],
    );

    const handleMarkdownPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        if (e.button !== 0) return;
        if (!(e.target as Element | null)?.closest?.('[data-chat-block-copy]')) return;
        // pointerdown 拦截划选；鼠标路径下 preventDefault 会吞掉后续 click，故在此复制
        e.preventDefault();
        e.stopPropagation();
        copyCodeBlockFromEvent(e.target);
    }, [copyCodeBlockFromEvent]);

    // 键盘激活 button 时只有 click，无 pointerdown
    const handleMarkdownClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
        const anchor = (e.target as Element | null)?.closest?.('a');
        const webHref = anchor?.getAttribute('href') || '';
        if (anchor && /^https?:\/\//i.test(webHref) && !/^https?:\/\/(?:127\.0\.0\.1|localhost|asset\.localhost)(?::|\/|$)/i.test(webHref)) {
            e.preventDefault();
            e.stopPropagation();
            void openProviderWebsite(webHref).catch(() => undefined);
            return;
        }
        const pathEl = (e.target as Element | null)?.closest?.('[data-local-skill-path]');
        if (pathEl) {
            const path = pathEl.getAttribute('data-local-skill-path') || '';
            const action = pathEl.getAttribute('data-local-skill-action') || '';
            e.preventDefault();
            e.stopPropagation();
            openLocalSkillPath(path, action === 'open-copy');
            return;
        }
        if (!copyCodeBlockFromEvent(e.target)) return;
        e.preventDefault();
        e.stopPropagation();
    }, [copyCodeBlockFromEvent, openLocalSkillPath]);

    return (
        <div
            className={`sketch-chat-assistant-stack${isFullWidth ? ' is-full' : ''}`}
            style={{ ['--qiaodoumayi-fade-from' as string]: isDark ? '#1a1a1a' : '#f4f4f5' }}
        >
            <OpenRouterReplyDetails info={msg.openRouterReply} />
            {msg.codexUsage ? (
                <div className="px-1 text-[10px] text-zinc-500" title={tUi("服务端返回的本次模型请求用量；缓存命中由服务端决定，会话记忆不代表缓存始终命中。")}>
                    {tUi("输入 ")}{msg.codexUsage.inputTokens.toLocaleString()}{tUi(" · 缓存命中 ")}{msg.codexUsage.cachedInputTokens.toLocaleString()}
                    {msg.codexUsage.inputTokens > 0 ? `（${Math.round(msg.codexUsage.cachedInputTokens / msg.codexUsage.inputTokens * 100)}%）` : ''}
                    {' · '}{tUi("输出 ")}{msg.codexUsage.outputTokens.toLocaleString()}
                </div>
            ) : null}
            {showAgentTimeline && !isError ? (
                <ChatAgentMindPanel
                    agentStatus={msg.agentStatus}
                    agentStatusDetail={msg.agentStatusDetail}
                    agentReasoning={msg.agentReasoning}
                    agentMindTrace={msg.agentMindTrace}
                    agentPendingStep={msg.agentPendingStep}
                    agentStartedAt={msg.agentStartedAt}
                    agentEndedAt={msg.agentEndedAt}
                    agentPendingChoice={pendingChoice}
                    mindCollapsed={msg.agentMindCollapsed}
                    onMindCollapsedChange={onPatchChatMessage ? handleMindCollapsedChange : undefined}
                    appliedSkillName={msg.appliedSkillName}
                    referenceAssets={sessionReferenceAssets || msg.agentReferenceAssets}
                    toolSteps={msg.toolSteps}
                    getCanvasAtMentionItems={getCanvasAtMentionItems}
                    isDark={isDark}
                    isRunning={agentIsRunning}
                    isChatSending={isChatSending}
                    onResolveAgentChoice={showChoiceCards ? handleResolveChoiceFromBar : undefined}
                    renderMarkdown={localSkillWorkspaceRoot ? renderLocalSkillMarkdown : renderMarkdown}
                    workspaceRoot={localSkillWorkspaceRoot}
                    onOpenLocalPath={localSkillWorkspaceRoot ? openLocalSkillPath : undefined}
                />
            ) : null}
            {msg.skillCreatorQuestions?.length && msg.skillCreatorAnswerText ? (
                <ChatSkillCreatorQuestions
                    questions={msg.skillCreatorQuestions}
                    isDark={isDark}
                    disabled
                    submitted
                    answerText={msg.skillCreatorAnswerText}
                    onSubmit={() => undefined}
                />
            ) : null}
            {showAssistantBubble ? (
            <div
                className={`sketch-chat-message ${isDark ? 'sketch-chat-message-dark' : ''} ${
                    selected ? 'sketch-chat-message--selected' : ''
                }`}
                style={{ userSelect: 'text' }}
            >
                {selected && (
                    <div className={`sketch-chat-selected-badge ${isDark ? 'sketch-chat-selected-badge-dark' : ''}`}>
                        {tUi("已选中")}</div>
                )}
                {!isError && hasMediaRow ? (
                    <MessageThumbRow attachments={unreferencedAttachments} />
                ) : null}
                {displayBody.trim() || isError ? (
                    showMentionBody && !isError ? (
                        <div
                            ref={contentRef}
                            className={`chat-markdown prose prose-sm max-w-none dark:prose-invert select-text ${
                                folded && needsFold ? 'sketch-chat-assistant-text--collapsed' : ''
                            }`}
                            style={{ fontSize: '1em' }}
                        >
                            <MentionText
                                text={displayBody}
                                attachmentsById={mentionAttachmentsById}
                                nodeInfoMap={nodeInfoMap}
                            />
                        </div>
                    ) : (
                        <div
                            ref={contentRef}
                            className={`chat-markdown prose prose-sm max-w-none dark:prose-invert select-text ${
                                folded && needsFold ? 'sketch-chat-assistant-text--collapsed' : ''
                            }`}
                            style={{ fontSize: '1em' }}
                            onPointerDown={handleMarkdownPointerDown}
                            onClick={handleMarkdownClick}
                            dangerouslySetInnerHTML={{ __html: tailMarkdownHtml }}
                        />
                    )
                ) : null}
                {isError && onResendChatMessage ? (
                    <button
                        type="button"
                        onClick={() => onResendChatMessage(msg.id)}
                        disabled={isChatSending}
                        className={`mt-2 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                            isChatSending
                                ? isDark
                                    ? 'cursor-not-allowed border-white/10 text-white/35'
                                    : 'cursor-not-allowed border-zinc-200 text-zinc-400'
                                : isDark
                                  ? 'border-white/20 text-white/85 hover:bg-white/8'
                                  : 'border-zinc-300 text-zinc-700 hover:bg-zinc-50'
                        }`}
                        title={tUi("使用上一条用户消息与附件重新发送")}
                    >
                        <RotateCcw size={11} />
                        {tUi("重新发送")}</button>
                ) : null}
            </div>
            ) : null}
            {showSkillSkeleton ? <ChatSkillCardSkeleton isDark={isDark} /> : null}
            {msg.skillArtifact ? (
                <ChatSkillCard
                    artifact={msg.skillArtifact}
                    isDark={isDark}
                    taskId={msg.id}
                    thumbs={sessionReferenceAssets || msg.agentReferenceAssets}
                    onChange={(next) => onPatchChatMessage?.(msg.id, { skillArtifact: next })}
                />
            ) : null}
            {!isError ? (
                <ChatLocalSkillFileCards
                    edits={msg.localSkillEdits}
                    isDark={isDark}
                    disabled={isChatSending && isLastAssistantMessage}
                    onUndo={
                        onUndoLocalSkillEdit
                            ? (edit) => onUndoLocalSkillEdit(msg.id, edit.undoId)
                            : undefined
                    }
                    onReview={
                        onReviewLocalSkillFile
                            ? (edit) => onReviewLocalSkillFile(edit.path)
                            : undefined
                    }
                />
            ) : null}
            {!isError && !isLiveStreaming ? (
                <TaskHistoryCard snapshot={taskSnapshot} isDark={isDark} />
            ) : null}
            {(displayBody.trim() || displayContent.trim() || agentStreamSegments.length > 0) && !isError ? (
                <div className={`sketch-chat-assistant-actions ${isDark ? 'sketch-chat-assistant-actions-dark' : ''}`}>
                    <button
                        type="button"
                        className="sketch-chat-assistant-action-btn"
                        onClick={handleCopy}
                        title={tUi("复制")}
                        aria-label={tUi("复制")}
                    >
                        <Copy size={14} />
                    </button>
                    {onQuoteChatMessage ? (
                        <button
                            type="button"
                            className="sketch-chat-assistant-action-btn"
                            onClick={handleQuote}
                            title={tUi("引用此条")}
                            aria-label={tUi("引用此条")}
                        >
                            <Quote size={14} />
                        </button>
                    ) : null}
                    {needsFold ? (
                        <button
                            type="button"
                            className="sketch-chat-assistant-action-btn"
                            onClick={handleToggleFold}
                            title={folded ? tUi("展开全文") : tUi("折叠为 3 行")}
                            aria-expanded={!folded}
                            aria-label={folded ? tUi("展开全文") : tUi("折叠为 3 行")}
                        >
                            <ChevronDown size={14} className={`transition-transform ${folded ? '' : 'rotate-180'}`} />
                        </button>
                    ) : null}
                    {isAgentPanelMode && chatAgentGenPrefs && onSetChatAgentGenPrefs && !agentIsRunning ? (
                        <ChatAgentSkillPicker
                            variant="compact"
                            isDark={isDark}
                            value={msg.appliedSkillId ?? chatAgentGenPrefs.activeSkillId}
                            onChange={handleSkillChange}
                            disabled={isChatSending}
                        />
                    ) : null}
                </div>
            ) : null}
            {showQuickReplyBar ? (
                <ChatAgentQuickReplyBar
                    content={quickReplySource}
                    isDark={isDark}
                    disabled={isChatSending && msg.agentStatus !== 'waiting_choice'}
                    agentPendingChoice={showChoiceCards ? pendingChoice : undefined}
                    dismissed={msg.agentQuickRepliesDismissed}
                    onQuickReply={onSendChatMessage ? handleQuickReply : undefined}
                    onResolveChoice={showChoiceCards ? handleResolveChoiceFromBar : undefined}
                />
            ) : null}
        </div>
    );
}

function ChatUserMessageContent({
    msg,
    isDark,
    selected,
    chatFontSize,
    onPatchChatMessage,
    onQuoteChatMessage,
    onOpenChatMediaLightbox,
}: {
    msg: ChatMessage;
    isDark: boolean;
    selected: boolean;
    chatFontSize: ChatFontSize;
    onPatchChatMessage?: (messageId: string, patch: Partial<ChatMessage>) => void;
    onQuoteChatMessage?: (msg: ChatMessage) => void;
    onOpenChatMediaLightbox?: (file: ChatFile, displaySrc: string) => void;
}) {
    useUiLanguage();
    const files = msg.files || [];
    const chipFiles = files.filter((file) => isShotBreakdownChatChip(file));
    const mediaFiles = files.filter((file) => !isShotBreakdownChatChip(file));
    const displayContent = displayShotBreakdownUserMessage(msg.content);
    const hasText = Boolean(displayContent.trim());
    const bubbleClass = hasText ? 'sketch-chat-message--user-block' : '';

    return (
        <div className="sketch-chat-user-stack">
            {chipFiles.length > 0 ? (
                <div className="flex max-w-full shrink-0 flex-wrap items-center justify-end gap-1.5 overflow-visible">
                    {chipFiles.map((file, idx) => (
                        <ShotBreakdownInputChip
                            key={`${file._canvasNodeId || file.name || 'chip'}-${idx}`}
                            isDark={isDark}
                        />
                    ))}
                </div>
            ) : null}
            {mediaFiles.length > 0 ? (
                <ChatUserMediaStrip
                    files={mediaFiles}
                    isDark={isDark}
                    onOpenLightbox={onOpenChatMediaLightbox}
                />
            ) : null}
            {hasText ? (
                <div className="sketch-chat-user-message-block">
                    {msg.quotedFrom ? (
                        <div
                            className={`sketch-chat-quote-ref ${isDark ? 'sketch-chat-quote-ref-dark' : ''}`}
                            title={msg.quotedFrom.fullContent}
                        >
                            <Quote size={11} className="shrink-0 opacity-70" aria-hidden />
                            <span className="sketch-chat-quote-ref-text">{msg.quotedFrom.snippet}</span>
                        </div>
                    ) : null}
                    <div
                        className={`sketch-chat-message sketch-chat-message--user ${bubbleClass} ${
                            isCompiledAskFeedback(displayContent) ? 'sketch-chat-message--ask-memory' : ''
                        } ${
                            isDark ? 'sketch-chat-message-dark' : ''
                        } ${selected ? 'sketch-chat-message--selected' : ''}`}
                        style={{ userSelect: 'text' }}
                    >
                        {isCompiledAskFeedback(displayContent) ? (
                            <ChatAskAnswerMemory answerText={displayContent} />
                        ) : (
                            <CollapsibleUserMessageText
                                content={displayContent}
                                remeasureKey={chatFontSize}
                                expanded={msg.userContentExpanded}
                                onExpandedChange={
                                    onPatchChatMessage
                                        ? (expanded) => onPatchChatMessage(msg.id, { userContentExpanded: expanded })
                                        : undefined
                                }
                            />
                        )}
                    </div>
                    {onQuoteChatMessage ? (
                        <div className={`sketch-chat-user-actions ${isDark ? 'sketch-chat-user-actions-dark' : ''}`}>
                            <button
                                type="button"
                                className="sketch-chat-assistant-action-btn"
                                onClick={() => onQuoteChatMessage(msg)}
                                title={tUi("引用此条")}
                                aria-label={tUi("引用此条")}
                            >
                                <Quote size={14} />
                            </button>
                        </div>
                    ) : null}
                </div>
            ) : null}
        </div>
    );
}

const ChatMessageRow = memo(function ChatMessageRow({
    msg,
    isDark,
    selected,
    chatFontSize,
    isChatSending,
    isAgentPanelMode,
    isSkillPanelMode,
    chatAgentGenPrefs,
    onSetChatAgentGenPrefs,
    onPatchChatMessage,
    onSendChatMessage,
    onQuoteChatMessage,
    onOpenChatMediaLightbox,
    isLastAssistantMessage = false,
    onResendChatMessage,
    onResolveAgentChoice,
    onContextMenu,
    onMeasured,
    sessionReferenceAssets,
    onUndoLocalSkillEdit,
    onReviewLocalSkillFile,
    localSkillWorkspaceRoot,
    getCanvasAtMentionItems,
    style,
}: {
    msg: ChatMessage;
    isDark: boolean;
    selected: boolean;
    chatFontSize: ChatFontSize;
    isChatSending: boolean;
    isAgentPanelMode?: boolean;
    isSkillPanelMode?: boolean;
    chatAgentGenPrefs?: ChatAgentGenPrefs;
    onSetChatAgentGenPrefs?: (next: ChatAgentGenPrefs) => void;
    onPatchChatMessage?: (messageId: string, patch: Partial<ChatMessage>) => void;
    onSendChatMessage?: (content: string) => void;
    onQuoteChatMessage?: (msg: ChatMessage) => void;
    onOpenChatMediaLightbox?: (file: ChatFile, displaySrc: string) => void;
    isLastAssistantMessage?: boolean;
    onResendChatMessage?: (errorMessageId: string) => void;
    onResolveAgentChoice?: (messageId: string, choiceId: string, choiceLabel?: string) => void;
    onContextMenu: (e: React.MouseEvent, messageId: string) => void;
    onMeasured?: (messageId: string, height: number) => void;
    sessionReferenceAssets?: ChatAgentReferenceAsset[];
    onUndoLocalSkillEdit?: (messageId: string, undoId: string) => void;
    onReviewLocalSkillFile?: (absPath: string, opts?: { copy?: boolean }) => void;
    localSkillWorkspaceRoot?: string;
    getCanvasAtMentionItems?: () => AtMentionImageAssetItem[];
    style?: React.CSSProperties;
}) {
    useUiLanguage();
    const rowRef = useRef<HTMLDivElement>(null);

    useLayoutEffect(() => {
        const el = rowRef.current;
        if (!el || !onMeasured) return;
        const report = () => {
            if (document.documentElement.dataset.chatResizing === 'true') return;
            const height = el.getBoundingClientRect().height;
            if (height > 0) onMeasured(msg.id, height);
        };
        report();
        const ro = new ResizeObserver(report);
        ro.observe(el);
        return () => ro.disconnect();
    }, [msg.id, msg.content, msg.files, msg.localSkillEdits, msg.agentStatus, msg.agentPendingChoice, msg.agentAskAnswerText, msg.agentTaskSnapshot, chatFontSize, selected, onMeasured]);

    return (
        <div
            ref={rowRef}
            key={msg.id}
            data-chat-message-row
            data-chat-message-id={msg.id}
            data-chat-message-role={msg.role}
            className={`sketch-chat-message-row group ${
                msg.role === 'user' ? 'sketch-chat-message-row--user' : 'sketch-chat-message-row--assistant'
            }`}
            style={style}
            onContextMenu={(e) => onContextMenu(e, msg.id)}
        >
            <div className="sketch-chat-message-wrap">
                {msg.role === 'user' ? (
                    <>
                        {selected && (
                            <div className={`sketch-chat-selected-badge ${isDark ? 'sketch-chat-selected-badge-dark' : ''}`}>
                                {tUi("已选中")}</div>
                        )}
                        <ChatUserMessageContent
                            msg={msg}
                            isDark={isDark}
                            selected={selected}
                            chatFontSize={chatFontSize}
                            onPatchChatMessage={onPatchChatMessage}
                            onQuoteChatMessage={onQuoteChatMessage}
                            onOpenChatMediaLightbox={onOpenChatMediaLightbox}
                        />
                    </>
                ) : (
                    <ChatAssistantMessageContent
                        msg={msg}
                        isDark={isDark}
                        selected={selected}
                        chatFontSize={chatFontSize}
                        isChatSending={isChatSending}
                        isAgentPanelMode={isAgentPanelMode}
                        isSkillPanelMode={isSkillPanelMode}
                        chatAgentGenPrefs={chatAgentGenPrefs}
                        onSetChatAgentGenPrefs={onSetChatAgentGenPrefs}
                        onPatchChatMessage={onPatchChatMessage}
                        onSendChatMessage={onSendChatMessage}
                        onQuoteChatMessage={onQuoteChatMessage}
                        isLastAssistantMessage={isLastAssistantMessage}
                        onResendChatMessage={onResendChatMessage}
                        onResolveAgentChoice={onResolveAgentChoice}
                        sessionReferenceAssets={sessionReferenceAssets}
                        onUndoLocalSkillEdit={onUndoLocalSkillEdit}
                        onReviewLocalSkillFile={onReviewLocalSkillFile}
                        localSkillWorkspaceRoot={localSkillWorkspaceRoot}
                        getCanvasAtMentionItems={getCanvasAtMentionItems}
                    />
                )}
            </div>
        </div>
    );
}, (prev, next) => (
    prev.msg === next.msg &&
    prev.isDark === next.isDark &&
    prev.selected === next.selected &&
    prev.chatFontSize === next.chatFontSize &&
    prev.isChatSending === next.isChatSending &&
    prev.isAgentPanelMode === next.isAgentPanelMode &&
    prev.isSkillPanelMode === next.isSkillPanelMode &&
    prev.chatAgentGenPrefs === next.chatAgentGenPrefs &&
    prev.onSetChatAgentGenPrefs === next.onSetChatAgentGenPrefs &&
    prev.onPatchChatMessage === next.onPatchChatMessage &&
    prev.onSendChatMessage === next.onSendChatMessage &&
    prev.onQuoteChatMessage === next.onQuoteChatMessage &&
    prev.onOpenChatMediaLightbox === next.onOpenChatMediaLightbox &&
    prev.isLastAssistantMessage === next.isLastAssistantMessage &&
    prev.onResendChatMessage === next.onResendChatMessage &&
    prev.onResolveAgentChoice === next.onResolveAgentChoice &&
    prev.onContextMenu === next.onContextMenu &&
    prev.onMeasured === next.onMeasured &&
    prev.sessionReferenceAssets === next.sessionReferenceAssets &&
    prev.onUndoLocalSkillEdit === next.onUndoLocalSkillEdit &&
    prev.onReviewLocalSkillFile === next.onReviewLocalSkillFile &&
    prev.localSkillWorkspaceRoot === next.localSkillWorkspaceRoot &&
    prev.getCanvasAtMentionItems === next.getCanvasAtMentionItems &&
    prev.style?.position === next.style?.position &&
    prev.style?.top === next.style?.top &&
    prev.style?.left === next.style?.left &&
    prev.style?.right === next.style?.right
));

type ChatMessageRowProps = React.ComponentProps<typeof ChatMessageRow>;

/**
 * 流式消息只在最后一条助手消息内订阅，避免每个 token 都让整个 ChatPanel、
 * 历史消息和右侧定位条一起重算。流结束后仍由 chatSessions 的一次性提交接管。
 */
const ChatMessageRowWithLive = memo(function ChatMessageRowWithLive({
    liveSessionId,
    ...props
}: ChatMessageRowProps & { liveSessionId: string }) {
    useUiLanguage();
    const live = useLiveStreamMessage(props.isLastAssistantMessage ? liveSessionId : null);
    const liveMessage =
        live?.sessionId === liveSessionId && live.message.id === props.msg.id
            ? live.message
            : props.msg;

    return (
        <ChatMessageRow
            {...props}
            msg={liveMessage}
            // 流式增长期间不回写父级虚拟列表高度；结束提交时一次测量最终高度。
            onMeasured={liveMessage === props.msg ? props.onMeasured : undefined}
            sessionReferenceAssets={
                props.sessionReferenceAssets ?? liveMessage.agentReferenceAssets
            }
        />
    );
});

const ChatPendingIndicator = memo(function ChatPendingIndicator({
    sessionId,
    baseLastMessage,
    isChatSending,
    isDark,
    tone = 'chat',
}: {
    sessionId: string;
    baseLastMessage?: ChatMessage;
    isChatSending: boolean;
    isDark: boolean;
    tone?: 'chat' | 'agent' | 'local-skill';
}) {
    useUiLanguage();
    const live = useLiveStreamMessage(isChatSending ? sessionId : null);
    if (!isChatSending) return null;

    const lastMessage =
        live?.sessionId === sessionId && live.message.id === baseLastMessage?.id
            ? live.message
            : baseLastMessage;
    const hasAgentShell =
        lastMessage?.role === 'assistant' &&
        Boolean(
            lastMessage.agentStatus ||
                lastMessage.agentReasoning?.trim() ||
                lastMessage.agentStatusDetail?.trim() ||
                lastMessage.toolSteps?.length ||
                lastMessage.agentPendingStep ||
                lastMessage.agentMindTrace?.length,
        );
    const isStreaming = lastMessage?.role === 'assistant' && Boolean(lastMessage.content);
    if (isStreaming || hasAgentShell) return null;

    return (
        <div className="sketch-chat-message-row group sketch-chat-message-row--assistant">
            <div className="sketch-chat-message-wrap">
                <ChatPendingThinking active={isChatSending} isDark={isDark} tone={tone} />
            </div>
        </div>
    );
});

function chatSessionTitleLabel(title?: string): string {
    return isPlaceholderChatSessionTitle(title) ? tUi(title || '新对话') : title!;
}

export const ChatPanel: React.FC<ChatPanelProps> = ({
    isOpen,
    onClose,
    isDark,
    canvasBackdropColor,
    chatWidth,
    chatFontSize = 'medium',
    chatModel,
    chatSessions,
    currentChatId,
    isChatSending,
    sendingChatSessionIds = [],
    historyMessageCount,
    chatWebSearchEnabled = false,
    chatApiProtocol = 'chat',
    chatGeminiApiFormat = 'openai',
    chatReasoningEffort = DEFAULT_REASONING_EFFORT,
    chatUseAliyunOss = false,
    chatOssImageBase64 = false,
    onSetChatModel,
    chatPlatformGroup = '',
    onSetChatPlatformGroup,
    onSetChatWebSearchEnabled,
    onSetChatApiProtocol,
    onSetChatGeminiApiFormat,
    onSetChatReasoningEffort,
    onSetChatUseAliyunOss,
    onSetChatOssImageBase64,
    onSetCurrentChatId,
    onSetHistoryMessageCount,
    onCreateNewChat,
    onDeleteChatSession,
    onDeleteChatMessages,
    onRenameChatSession,
    onSendChatMessage,
    onCreateSkillFromChat,
    onCancelChatSend,
    onResendChatMessage,
    onChatResizeStart,
    isResizingChat = false,
    apiConfigs = [],
    chatPanelMode = 'normal',
    onSetChatPanelMode,
    sessionsForCurrentMode: _sessionsForCurrentMode = [],
    chatSessionsForHistory,
    chatSessionLastTsById,
    onSelectChatSession,
    onOpenSkillToWorkflow,
    chatAgentGenPrefs,
    onSetChatAgentGenPrefs,
    onResolveAgentChoice,
    onPatchChatMessage,
    onBindLocalSkillRoot,
    onSetLocalSkillPermission,
    localSkillPermission = 'ask',
    onUndoLocalSkillEdit,
    onReviewLocalSkillFile,
    onOpenChatMediaLightbox,
    getCanvasAtMentionItems,
    onAddTextNodeToCanvas,
    onSendImageToCanvas,
    onSendLocalSkillImageToCanvas,
    onAddLocalSkillWorkspace,
    onOpenLocalSkillWorkspace,
    onRemoveLocalSkillWorkspace,
    localSkillWorkspaces,
}) => {
    useUiLanguage();
    // Composer 状态下沉到模块 store：按键/挂附件/点引用只重渲染 ChatPanel 这一支子树，App / 画布不随聊天交互重渲染。
    const chatInput = useChatComposerInput();
    const onSetChatInput = setChatComposerInput;
    const chatFiles = useChatComposerFiles();
    const onSetChatFiles = setChatComposerFiles;
    const chatQuotedMessage = useChatComposerQuote();
    const onSetChatQuotedMessage = setChatComposerQuote;
    const [memoryFilesOpen, setMemoryFilesOpen] = useState(false);
    const [localSkillFilesOpen, setLocalSkillFilesOpen] = useState(false);
    const [localSkillPreviewRequest, setLocalSkillPreviewRequest] = useState<LocalSkillPreviewRequest | null>(null);
    const [workspaceSearch, setWorkspaceSearch] = useState('');
    const [expandedWorkspaceKeys, setExpandedWorkspaceKeys] = useState<string[]>([]);
    const [expandedWorkspaceSessionKeys, setExpandedWorkspaceSessionKeys] = useState<string[]>([]);
    const codexCatalog = useCodexChatCatalog(isOpen);
    const codexSelected = isCodexChatModel(chatModel);
    const accountSelected = codexSelected || isAntigravityModel(chatModel);
    const chatModels = useMemo(() => {
        const merged: ChatModelConfig[] = withAntigravityModels([
            ...CODEX_CHAT_MODELS,
            ...apiConfigs.filter((c) => c.type === 'Chat'),
        ], chatModel);
        if (chatModel && !merged.some((model) => model.id === chatModel)) {
            const current = apiConfigs.find((model) => model.id === chatModel);
            merged.push(current ?? { id: chatModel, modelName: chatModel, type: 'Chat' });
        }
        return merged;
    }, [apiConfigs, chatModel, chatPanelMode]);
    const codexModel = codexCatalog.catalog?.models.find((m) => `codex-chat:${m.model}` === chatModel);
    const codexOptions = useMemo(() => codexEffortOptions(codexModel), [codexModel]);
    useEffect(() => {
        if (codexModel && onSetChatReasoningEffort && !codexOptions.some((o) => o.value === chatReasoningEffort)) {
            onSetChatReasoningEffort(codexModel.defaultReasoningEffort);
        }
    }, [codexModel, codexOptions, chatReasoningEffort, onSetChatReasoningEffort]);
    const imageGenConfigs = useMemo(
        () => apiConfigs.filter((c) => c.type === 'Image'),
        [apiConfigs],
    );
    const videoGenConfigs = useMemo(
        () => apiConfigs.filter((c) => c.type === 'Video'),
        [apiConfigs],
    );
    const isAgentPanelMode = chatPanelMode === 'agent';
    const isSkillPanelMode = chatPanelMode === 'skill';
    const isLocalSkillPanelMode = chatPanelMode === 'local-skill';
    const isPrefsPanelMode = isChatPrefsPopoverMode(chatPanelMode);
    const historySessions = useMemo(() => {
        const all = chatSessionsForHistory ?? chatSessions;
        if (isLocalSkillPanelMode) return all.filter(isLocalSkillHistorySession);
        return all.filter((session) => !isLocalSkillHistorySession(session));
    }, [chatSessionsForHistory, chatSessions, isLocalSkillPanelMode]);
    /** 顶部最近 N 条；其余进「更早的对话」。当前会话若不在最近 N 条则置顶进最近区。 */
    const { recentSessions, olderSessions } = useMemo(() => {
        const sorted = historySessions;
        if (sorted.length <= CHAT_SESSION_RECENT_LIMIT) {
            return { recentSessions: sorted, olderSessions: [] as typeof sorted };
        }
        const top = sorted.slice(0, CHAT_SESSION_RECENT_LIMIT);
        if (top.some((s) => s.id === currentChatId)) {
            return { recentSessions: top, olderSessions: sorted.slice(CHAT_SESSION_RECENT_LIMIT) };
        }
        const current = sorted.find((s) => s.id === currentChatId);
        if (!current) {
            return { recentSessions: top, olderSessions: sorted.slice(CHAT_SESSION_RECENT_LIMIT) };
        }
        const recent = [current, ...top.filter((s) => s.id !== current.id)].slice(0, CHAT_SESSION_RECENT_LIMIT);
        const recentIds = new Set(recent.map((s) => s.id));
        return {
            recentSessions: recent,
            olderSessions: sorted.filter((s) => !recentIds.has(s.id)),
        };
    }, [historySessions, currentChatId]);
    const currentChatModelConfig = useMemo(
        () => chatModels.find((c) => c.id === chatModel),
        [chatModels, chatModel],
    );
    const chatModelIsGemini = isGeminiChatModel(chatModel, currentChatModelConfig?.modelName);
    const showGeminiFormat =
        chatModelIsGemini &&
        !isAgentPanelMode &&
        !isSkillPanelMode &&
        !isLocalSkillPanelMode &&
        !accountSelected &&
        !isOpenRouterModel(chatModel) &&
        !getCustomModelConfig(currentChatModelConfig?.id || chatModel)?.nativeChat &&
        Boolean(onSetChatGeminiApiFormat);
    const officialDeepSeekSelected = isDeepSeekOfficialChatModel(chatModel);
    const officialMimoSelected =
        isMimoOfficialChatModel(chatModel) ||
        isMimoOfficialChatModel(currentChatModelConfig?.id) ||
        isMimoOfficialUrl(currentChatModelConfig?.url) ||
        String(currentChatModelConfig?.modelName || '').toLowerCase().includes('mimo-v2.');
    const officialPrefixSelected = officialDeepSeekSelected || officialMimoSelected;
    const [mimoVideoSendMode, setMimoVideoSendMode] = useMimoOfficialVideoSendMode();
    const showMimoVideoSend = shouldShowMimoOfficialVideoSendMode({
        modelId: chatModel,
        url: currentChatModelConfig?.url,
        hasVideo: chatFiles.some((file: ChatPanelAttachmentFile) => Boolean(file.isVideo) || String(file.type || '').startsWith('video/')),
    });
    const canCurrentModelUseWebSearch = codexSelected || !accountSelected && supportsWebSearchForModel(
        chatModel,
        currentChatModelConfig?.modelName,
    );
    const showGatewayKeyPicker = useShowGatewayKeyPicker(
        currentChatModelConfig,
        apiConfigManager.getGlobalBaseUrl(),
    );
    const showChatPlatformGroupPicker = useMemo(() => {
        if (accountSelected) return false;
        if (!currentChatModelConfig) return false;
        if (chatPanelMode === 'local-skill') return true;
        return showGatewayKeyPicker;
    }, [chatPanelMode, currentChatModelConfig, accountSelected, showGatewayKeyPicker]);
    const [chatHeaderDropdownActive, setChatHeaderDropdownActive] = useState<ChatModelDropdownActive>(null);
    const [chatSessionDropdownOpen, setChatSessionDropdownOpen] = useState(false);
    const [chatSessionAllExpanded, setChatSessionAllExpanded] = useState(false);
    const [renamingSessionId, setRenamingSessionId] = useState<string | null>(null);
    const [renameDraft, setRenameDraft] = useState('');
    const renamingSessionIdRef = useRef<string | null>(null);
    const skipRenameCommitRef = useRef(false);
    const chatSessionDropdownRootRef = useRef<HTMLDivElement>(null);
    const chatSessionRenameInputRef = useRef<HTMLInputElement>(null);
    const chatSessionDropdownMenuRef = useDropdownScrollToSelected(chatSessionDropdownOpen, currentChatId);
    const [showChatOssSettings, setShowChatOssSettings] = useState(false);
    renamingSessionIdRef.current = renamingSessionId;

    useEffect(() => {
        if (!chatSessionDropdownOpen) setChatSessionAllExpanded(false);
    }, [chatSessionDropdownOpen]);

    const commitChatSessionRename = useCallback(() => {
        const id = renamingSessionIdRef.current;
        if (!id || !onRenameChatSession) {
            renamingSessionIdRef.current = null;
            setRenamingSessionId(null);
            return;
        }
        const nextTitle = renameDraft.trim();
        const fallback =
            historySessions.find((s) => s.id === id)?.title || '新对话';
        onRenameChatSession(id, nextTitle || fallback);
        renamingSessionIdRef.current = null;
        setRenamingSessionId(null);
    }, [onRenameChatSession, renameDraft, historySessions]);

    const cancelChatSessionRename = useCallback(() => {
        skipRenameCommitRef.current = true;
        renamingSessionIdRef.current = null;
        setRenamingSessionId(null);
    }, []);

    const renderChatSessionItem = useCallback((session: ChatSession) => {
        const sessionMode = isLocalSkillHistorySession(session)
            ? 'local-skill'
            : (session.mode ?? 'normal');
        const isCurrentSession = currentChatId === session.id;
        const isRenaming = renamingSessionId === session.id;
        return (
            <div
                key={session.id}
                {...(isCurrentSession ? { [DROPDOWN_OPTION_SELECTED_ATTR]: 'true' as const } : {})}
                className={`sketch-chat-session-item ${isCurrentSession ? 'sketch-chat-session-item--active' : ''} ${isRenaming ? 'sketch-chat-session-item--renaming' : ''}`}
            >
                {isRenaming ? (
                    <div className="sketch-chat-session-select">
                        <input
                            ref={chatSessionRenameInputRef}
                            type="text"
                            className="sketch-chat-session-rename-input"
                            value={renameDraft}
                            aria-label={tUi("自定义对话名称")}
                            onChange={(event) => setRenameDraft(event.target.value)}
                            onClick={(event) => event.stopPropagation()}
                            onMouseDown={(event) => event.stopPropagation()}
                            onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                    event.preventDefault();
                                    commitChatSessionRename();
                                } else if (event.key === 'Escape') {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    cancelChatSessionRename();
                                }
                            }}
                            onBlur={() => {
                                if (skipRenameCommitRef.current) {
                                    skipRenameCommitRef.current = false;
                                    return;
                                }
                                commitChatSessionRename();
                            }}
                        />
                    </div>
                ) : (
                    <button
                        type="button"
                        className="sketch-chat-session-select"
                        role="menuitem"
                        onClick={() => {
                            // 仅点击时切换并 hydrate 正文（对齐生成历史按需加载）
                            if (onSelectChatSession) {
                                onSelectChatSession(session.id);
                            } else {
                                onSetChatPanelMode?.(sessionMode);
                                onSetCurrentChatId(session.id);
                            }
                            setChatSessionDropdownOpen(false);
                        }}
                    >
                        <span className="sketch-chat-session-name" title={chatSessionTitleLabel(session.title)}>
                            {chatSessionTitleLabel(session.title)}
                        </span>
                        {sendingChatSessionIds.includes(session.id) ? (
                            <span className="sketch-chat-session-age" title={tUi("任务进行中")}>
                                <Loader2 size={11} className="animate-spin" aria-hidden />
                            </span>
                        ) : (
                            <span className="sketch-chat-session-age">
                                {formatChatSessionAge(
                                    session,
                                    chatSessionLastTsById?.[session.id],
                                )}
                            </span>
                        )}
                    </button>
                )}
                {!isRenaming ? (
                    <div className="sketch-chat-session-actions">
                        {onRenameChatSession ? (
                            <button
                                type="button"
                                onMouseDown={(event) => {
                                    event.preventDefault();
                                    event.stopPropagation();
                                }}
                                onClick={(event) => {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    setRenamingSessionId(session.id);
                                    setRenameDraft(session.title);
                                }}
                                className="sketch-chat-session-action"
                                title={tUi("重命名")}
                                aria-label={tUi("重命名 {0}", chatSessionTitleLabel(session.title))}
                            >
                                <Pencil size={12} strokeWidth={1.8} />
                            </button>
                        ) : null}
                        <button
                            type="button"
                            onMouseDown={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                setRenamingSessionId(null);
                                onDeleteChatSession(event, session.id);
                            }}
                            onClick={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                            }}
                            className="sketch-chat-session-action sketch-chat-session-action--delete"
                            title={tUi("删除")}
                            aria-label={tUi("删除 {0}", chatSessionTitleLabel(session.title))}
                        >
                            <X size={12} strokeWidth={1.8} />
                        </button>
                    </div>
                ) : null}
            </div>
        );
    }, [
        cancelChatSessionRename,
        chatSessionLastTsById,
        commitChatSessionRename,
        currentChatId,
        onDeleteChatSession,
        onRenameChatSession,
        onSelectChatSession,
        onSetChatPanelMode,
        onSetCurrentChatId,
        renameDraft,
        renamingSessionId,
        sendingChatSessionIds,
    ]);

    useEffect(() => {
        if (!renamingSessionId) return;
        const input = chatSessionRenameInputRef.current;
        if (!input) return;
        input.focus();
        input.select();
    }, [renamingSessionId]);

    useEffect(() => {
        if (!chatSessionDropdownOpen) {
            // 收起菜单时若仍在编辑，提交名称（Esc 取消会先清 ref）
            if (renamingSessionIdRef.current) commitChatSessionRename();
            return;
        }

        const handlePointerDown = (event: PointerEvent) => {
            if (!chatSessionDropdownRootRef.current?.contains(event.target as Node)) {
                if (renamingSessionIdRef.current) commitChatSessionRename();
                setChatSessionDropdownOpen(false);
            }
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            if (renamingSessionIdRef.current) {
                event.preventDefault();
                cancelChatSessionRename();
                return;
            }
            setChatSessionDropdownOpen(false);
        };

        document.addEventListener('pointerdown', handlePointerDown);
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('pointerdown', handlePointerDown);
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [chatSessionDropdownOpen, commitChatSessionRename, cancelChatSessionRename]);
    // 首帧只画壳（标题栏），消息列表让出主线程后再挂，避免与开合同帧堵死
    const [bodyReady, setBodyReady] = useState(false);
    useEffect(() => {
        if (!isOpen) {
            setBodyReady(false);
            return;
        }
        let cancelled = false;
        void yieldToMain().then(() => {
            if (!cancelled) setBodyReady(true);
        });
        return () => {
            cancelled = true;
        };
    }, [isOpen]);
    const [globalOssUploadEnabled, setGlobalOssUploadEnabled] = useState(() => isGlobalOssUploadEnabled());
    const [ossConfigured, setOssConfigured] = useState(() => isMediaHostingOssConfigured());
    const [mediaHostingProvider, setMediaHostingProvider] = useState<MediaHostingProvider>(() =>
        getMediaHostingProvider(),
    );
    const showChatOssToggle = !globalOssUploadEnabled && ossConfigured;
    useEffect(() => {
        const sync = () => {
            setGlobalOssUploadEnabled(isGlobalOssUploadEnabled());
            setOssConfigured(isMediaHostingOssConfigured());
            setMediaHostingProvider(getMediaHostingProvider());
        };
        sync();
        window.addEventListener(MEDIA_HOSTING_OSS_CONFIG_CHANGED_EVENT, sync);
        return () => window.removeEventListener(MEDIA_HOSTING_OSS_CONFIG_CHANGED_EVENT, sync);
    }, []);
    useEffect(() => {
        if (ossConfigured || globalOssUploadEnabled || !chatUseAliyunOss || !onSetChatUseAliyunOss) return;
        onSetChatUseAliyunOss(false);
    }, [ossConfigured, globalOssUploadEnabled, chatUseAliyunOss, onSetChatUseAliyunOss]);
    const {
        settings: chatOssSettings,
        updateSettings: updateChatOssSettings,
        ossBusy: chatOssBusy,
        ossMessage: chatOssMessage,
        ossProgress: chatOssProgress,
        ossAvailable: chatOssAvailable,
        uploadToCloud: uploadChatToCloud,
        downloadFromCloud: downloadFromCloud,
    } = useChatOssBackup();
    const { getEnableLabel: getBackupEnableLabel, configHint: backupConfigHint } = useMediaHostingBackupUi();
    const [inputHeight, setInputHeight] = useState(CHAT_TEXTAREA_DEFAULT_HEIGHT);
    const chatScrollRef = useRef<HTMLDivElement>(null);
    const [scrollState, setScrollState] = useState({ atTop: true, atBottom: true, canScroll: false });
    const [virtualViewport, setVirtualViewport] = useState({ scrollTop: 0, viewportHeight: 0 });
    const messageHeightsRef = useRef<Map<string, number>>(new Map());
    const [messageHeightsVersion, setMessageHeightsVersion] = useState(0);
    const [selectedMessageIds, setSelectedMessageIds] = useState<string[]>([]);
    const [messageContextMenu, setMessageContextMenu] = useState<ChatMessageContextMenu>({
        open: false,
        x: 0,
        y: 0,
        targetMessageId: null,
    });
    const [messageMenuDisplayPos, setMessageMenuDisplayPos] = useState({ x: 0, y: 0 });
    const messageContextMenuRef = useRef<HTMLDivElement>(null);
    const [selectionQuoteUi, setSelectionQuoteUi] = useState<ChatSelectionQuoteUi | null>(null);
    const [skillSavePrompt, setSkillSavePrompt] = useState<SkillSavePromptState | null>(null);
    const [skillSaveNameDraft, setSkillSaveNameDraft] = useState('');
    const skillSaveInputRef = useRef<HTMLInputElement>(null);
    const [isResizingInput, setIsResizingInput] = useState(false);
    const resizeStartY = useRef(0);
    const resizeStartHeight = useRef(0);
    /** 粘贴合并文本时用最新输入内容，避免闭包陈旧 */
    const chatInputForPasteRef = useRef(chatInput);
    const chatInputTextareaRef = useRef<HTMLTextAreaElement>(null);
    useEffect(() => {
        chatInputForPasteRef.current = chatInput;
    }, [chatInput]);

    const handleSelectChatAtMentionAsset = useCallback(
        (item: AtMentionImageAssetItem) => {
            void appendChatAtMentionAsset(item, chatFiles.length, onSetChatFiles);
        },
        [chatFiles.length, onSetChatFiles],
    );

    const {
        showAssetAtDropdown,
        assetDropdownPos,
        atMentionSearchQuery,
        setAtMentionSearchQuery,
        atMentionFolderCategories,
        assetAtMentionItems,
        assetCategoryView,
        setAssetCategoryView,
        assetAtActiveIndex,
        dropdownRef: assetAtDropdownRef,
        handleChatInputChange,
        handleChatInputKeyDown,
        handleCompositionStart,
        handleCompositionEnd,
        handleSelectAssetFromDropdown,
    } = useChatAssetAtMention({
        chatInput,
        onSetChatInput,
        textareaRef: chatInputTextareaRef,
        getCanvasAtMentionItems,
        onSelectAsset: handleSelectChatAtMentionAsset,
    });
    const skillSlash = useChatSkillSlash({
        enabled: isAgentPanelMode,
        chatInput,
        onSetChatInput,
        textareaRef: chatInputTextareaRef,
        onSelectSkill: (skill) => {
            if (!chatAgentGenPrefs || !onSetChatAgentGenPrefs) return;
            onSetChatAgentGenPrefs({ ...chatAgentGenPrefs, activeSkillId: skill.id });
        },
    });
    const [savedSkillRevision, setSavedSkillRevision] = useState(0);
    useEffect(() => {
        const refresh = () => setSavedSkillRevision((prev) => prev + 1);
        window.addEventListener(SAVED_SKILLS_CHANGED_EVENT, refresh);
        window.addEventListener(LOCAL_FILE_SKILLS_CHANGED_EVENT, refresh);
        return () => {
            window.removeEventListener(SAVED_SKILLS_CHANGED_EVENT, refresh);
            window.removeEventListener(LOCAL_FILE_SKILLS_CHANGED_EVENT, refresh);
        };
    }, []);
    const boundComposerSkill = useMemo(() => {
        const skillId = chatAgentGenPrefs?.activeSkillId;
        if (!isAgentPanelMode || !skillId) return null;
        return resolveSkillLibraryItem(skillId);
    }, [chatAgentGenPrefs?.activeSkillId, isAgentPanelMode, savedSkillRevision]);
    useEffect(() => {
        if (showAssetAtDropdown) skillSlash.close();
    }, [showAssetAtDropdown, skillSlash.close]);

    const handleQuoteChatMessage = useCallback(
        (msg: ChatMessage) => {
            const quote = buildChatMessageQuoteFromMessage(msg);
            if (!quote || !onSetChatQuotedMessage) return;
            onSetChatQuotedMessage(quote);
            setSelectionQuoteUi(null);
            window.requestAnimationFrame(() => {
                chatInputTextareaRef.current?.focus();
            });
        },
        [onSetChatQuotedMessage],
    );

    const handleQuoteSelectionText = useCallback(() => {
        if (!selectionQuoteUi || !onSetChatQuotedMessage) return;
        const quote = buildChatMessageQuoteFromText(selectionQuoteUi.text, {
            messageId: selectionQuoteUi.messageId,
            role: selectionQuoteUi.role,
        });
        if (!quote) return;
        onSetChatQuotedMessage(quote);
        setSelectionQuoteUi(null);
        window.getSelection()?.removeAllRanges();
        window.requestAnimationFrame(() => {
            chatInputTextareaRef.current?.focus();
        });
    }, [selectionQuoteUi, onSetChatQuotedMessage]);

    const handleQuoteMemoryFile = useCallback((file: { name: string; markdown: string }) => {
        const quote = buildChatMessageQuoteFromText(file.markdown, {
            messageId: `memory-file:${file.name}`,
            role: 'assistant',
        });
        if (!quote || !onSetChatQuotedMessage) return;
        onSetChatQuotedMessage(quote);
        window.requestAnimationFrame(() => {
            chatInputTextareaRef.current?.focus();
        });
    }, [onSetChatQuotedMessage]);

    const syncSelectionQuoteUi = useCallback(() => {
        if (!onSetChatQuotedMessage || !isOpen) {
            setSelectionQuoteUi(null);
            return;
        }
        const selection = window.getSelection();
        if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
            setSelectionQuoteUi(null);
            return;
        }
        const text = selection.toString();
        if (!text.trim()) {
            setSelectionQuoteUi(null);
            return;
        }
        const root = chatScrollRef.current;
        if (
            !isNodeInChatCopyZone(selection.anchorNode, root) &&
            !isNodeInChatCopyZone(selection.focusNode, root)
        ) {
            setSelectionQuoteUi(null);
            return;
        }
        const anchorNode = selection.anchorNode;
        const anchorEl =
            anchorNode?.nodeType === Node.TEXT_NODE
                ? anchorNode.parentElement
                : (anchorNode as HTMLElement | null);
        const row = anchorEl?.closest?.('[data-chat-message-row]') as HTMLElement | null;
        const messageId = row?.getAttribute('data-chat-message-id') || '';
        const roleAttr = row?.getAttribute('data-chat-message-role');
        if (!messageId || (roleAttr !== 'user' && roleAttr !== 'assistant')) {
            setSelectionQuoteUi(null);
            return;
        }
        const range = selection.getRangeAt(0);
        const rect = range.getBoundingClientRect();
        if (!rect || (rect.width <= 0 && rect.height <= 0)) {
            setSelectionQuoteUi(null);
            return;
        }
        setSelectionQuoteUi({
            text,
            messageId,
            role: roleAttr,
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
        });
    }, [onSetChatQuotedMessage, isOpen]);

    /** 侧栏根节点（用于点击外部判定） */
    const chatPanelRootRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!isOpen || !onSetChatQuotedMessage) {
            setSelectionQuoteUi(null);
            return;
        }

        let mouseSelecting = false;
        let rafId = 0;

        const scheduleSync = () => {
            if (rafId) cancelAnimationFrame(rafId);
            rafId = requestAnimationFrame(() => {
                rafId = 0;
                if (mouseSelecting) return;
                syncSelectionQuoteUi();
            });
        };

        const onMouseDown = (e: MouseEvent) => {
            const target = e.target as Element | null;
            if (target?.closest?.('[data-chat-selection-quote-bar]')) return;
            if (target?.closest?.('[data-chat-copy-zone]')) {
                mouseSelecting = true;
            }
        };

        const onMouseUp = () => {
            if (!mouseSelecting) {
                scheduleSync();
                return;
            }
            mouseSelecting = false;
            scheduleSync();
        };

        const onSelectionChange = () => {
            if (mouseSelecting) return;
            scheduleSync();
        };

        const onScroll = () => {
            setSelectionQuoteUi(null);
        };

        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setSelectionQuoteUi(null);
        };

        document.addEventListener('mousedown', onMouseDown, true);
        document.addEventListener('mouseup', onMouseUp, true);
        document.addEventListener('selectionchange', onSelectionChange);
        window.addEventListener('keydown', onKeyDown);
        const scrollEl = chatScrollRef.current;
        scrollEl?.addEventListener('scroll', onScroll, { passive: true });

        return () => {
            if (rafId) cancelAnimationFrame(rafId);
            document.removeEventListener('mousedown', onMouseDown, true);
            document.removeEventListener('mouseup', onMouseUp, true);
            document.removeEventListener('selectionchange', onSelectionChange);
            window.removeEventListener('keydown', onKeyDown);
            scrollEl?.removeEventListener('scroll', onScroll);
        };
    }, [isOpen, onSetChatQuotedMessage, syncSelectionQuoteUi]);

    // 输入区域高度调节
    const handleInputResizeStart = useCallback((e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsResizingInput(true);
        resizeStartY.current = e.clientY;
        resizeStartHeight.current = inputHeight;
    }, [inputHeight]);

    useEffect(() => {
        if (!isResizingInput) return;

        const handleMouseMove = (e: MouseEvent) => {
            const deltaY = resizeStartY.current - e.clientY;
            const newHeight = Math.max(
                CHAT_TEXTAREA_MIN_HEIGHT,
                Math.min(CHAT_TEXTAREA_MAX_HEIGHT, resizeStartHeight.current + deltaY),
            );
            setInputHeight(newHeight);
        };

        const handleMouseUp = () => {
            setIsResizingInput(false);
        };

        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);

        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isResizingInput]);

    /** 输入框内 Ctrl+V：粘贴截图、图片、视频或文本类文件，逻辑与下方上传按钮一致 */
    const handleChatInputPaste = useCallback(
        async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
            const cd = e.clipboardData;
            const files = collectClipboardFiles(cd);
            if (files.length === 0) return;

            e.preventDefault();

            const textPlain = cd?.getData('text/plain') ?? '';
            if (textPlain.trim()) {
                const cur = chatInputForPasteRef.current;
                const next = cur ? `${cur}${/\n$/.test(cur) ? '' : '\n'}${textPlain}` : textPlain;
                onSetChatInput(next);
            }

            await appendChatAttachmentFiles(files, chatFiles.length, onSetChatFiles, {
                warnUnsupported: true,
                sourceLabel: '剪贴板',
            });
        },
        [chatFiles.length, onSetChatFiles, onSetChatInput]
    );

    const [isChatInputDragOver, setIsChatInputDragOver] = useState(false);
    const chatInputDragDepthRef = useRef(0);

    const hasDraggedFiles = useCallback((dt: DataTransfer | null) => {
        if (!dt) return false;
        return Array.from(dt.types || []).includes('Files');
    }, []);

    const handleChatInputDragEnter = useCallback(
        (e: React.DragEvent<HTMLDivElement>) => {
            if (!hasDraggedFiles(e.dataTransfer)) return;
            e.preventDefault();
            e.stopPropagation();
            chatInputDragDepthRef.current += 1;
            setIsChatInputDragOver(true);
        },
        [hasDraggedFiles],
    );

    const handleChatInputDragOver = useCallback(
        (e: React.DragEvent<HTMLDivElement>) => {
            if (!hasDraggedFiles(e.dataTransfer)) return;
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = 'copy';
        },
        [hasDraggedFiles],
    );

    const handleChatInputDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        chatInputDragDepthRef.current = Math.max(0, chatInputDragDepthRef.current - 1);
        if (chatInputDragDepthRef.current === 0) {
            setIsChatInputDragOver(false);
        }
    }, []);

    const handleChatInputDrop = useCallback(
        async (e: React.DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            e.stopPropagation();
            chatInputDragDepthRef.current = 0;
            setIsChatInputDragOver(false);

            const files = collectClipboardFiles(e.dataTransfer);
            if (files.length === 0) return;

            const remainingSlots = CHAT_MAX_ATTACHMENTS - chatFiles.length;
            if (files.length > remainingSlots) {
                alert(
                    tUi("最多只能上传{0}个文件，当前已有{1}个，还可以上传{2}个", CHAT_MAX_ATTACHMENTS, chatFiles.length, remainingSlots),
                );
                return;
            }

            await appendChatAttachmentFiles(files, chatFiles.length, onSetChatFiles, {
                warnUnsupported: true,
                sourceLabel: '拖入',
            });
        },
        [chatFiles.length, onSetChatFiles],
    );

    // 滚动快捷按钮：检测是否可滚动及当前位置
    const updateScrollState = useCallback(() => {
        if (document.documentElement.dataset.chatResizing === 'true') return;
        const el = chatScrollRef.current;
        if (!el) return;
        const { scrollTop, scrollHeight, clientHeight } = el;
        const canScroll = scrollHeight > clientHeight + 2;
        const atTop = scrollTop < 10;
        const atBottom = scrollTop + clientHeight >= scrollHeight - 10;
        setScrollState((prev) => {
            if (prev.atTop === atTop && prev.atBottom === atBottom && prev.canScroll === canScroll) return prev;
            return { atTop, atBottom, canScroll };
        });
        setVirtualViewport((prev) => {
            if (Math.abs(prev.scrollTop - scrollTop) < 1 && Math.abs(prev.viewportHeight - clientHeight) < 1) return prev;
            return { scrollTop, viewportHeight: clientHeight };
        });
    }, []);
    useEffect(() => {
        const el = chatScrollRef.current;
        if (!el) return;
        updateScrollState();
        el.addEventListener('scroll', updateScrollState);
        const ro = new ResizeObserver(updateScrollState);
        ro.observe(el);
        return () => {
            el.removeEventListener('scroll', updateScrollState);
            ro.disconnect();
        };
    }, [updateScrollState, currentChatId, chatSessions]);

    const scrollToTop = useCallback((e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        const el = chatScrollRef.current;
        if (!el) return;
        el.scrollTop = 0;
    }, []);
    const scrollToBottom = useCallback((e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        const el = chatScrollRef.current;
        if (!el) return;
        el.scrollTop = el.scrollHeight - el.clientHeight;
    }, []);

    const currentSession = useMemo(() => {
        return chatSessions.find(s => s.id === currentChatId);
    }, [chatSessions, currentChatId]);
    /** Skill 模式可绑定本机文件夹：读素材并把技能包写进去 */
    const skillFolderRoot = isSkillPanelMode ? currentSession?.localSkillRootPath : undefined;
    const rowWorkspaceRoot = isLocalSkillPanelMode ? currentSession?.localSkillRootPath : skillFolderRoot;
    const officialPrefixModelLocked = officialPrefixSelected && sessionUsesBoundChatModel(currentSession)
        && resolveSessionUsedChatModelId(currentSession) === chatModel;
    const createSkillDisabledReason = useMemo(() => {
        if (isChatSending) return '正在生成 Skill，请稍候';
        const hasHistory = Boolean(
            currentSession?.messages.some(
                (m) => String(m.content || '').trim() && !isSkillCreatePrompt(m.content),
            ),
        );
        return hasHistory ? undefined : '请先开始对话';
    }, [currentSession?.messages, isChatSending]);
    const localSkillWorkspaceList = useMemo(() => {
        const fromSessions = historySessions
            .filter((session) => session.mode === 'local-skill' || session.localSkillRootPath)
            .map((session) => session.localSkillRootPath);
        return loadKnownLocalSkillWorkspaces([
            ...(localSkillWorkspaces || []),
            ...fromSessions,
            currentSession?.localSkillRootPath,
        ]);
    }, [historySessions, localSkillWorkspaces, currentSession?.localSkillRootPath]);
    const localSkillSessionGroups = useMemo(() => {
        const q = workspaceSearch.trim().toLowerCase();
        const lastTs = (session: ChatSession) => {
            const hint = chatSessionLastTsById?.[session.id];
            if (typeof hint === 'number' && hint > 0) return hint;
            for (let index = session.messages.length - 1; index >= 0; index -= 1) {
                const timestamp = session.messages[index]?.timestamp;
                if (typeof timestamp === 'number' && timestamp > 0) return timestamp;
            }
            return 0;
        };
        const grouped = new Map<string, { path: string; sessions: ChatSession[] }>();
        const take = (path: string) => {
            if (isHiddenLocalSkillWorkspace(path)) return null;
            const key = path.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
            let group = grouped.get(key);
            if (!group) {
                group = { path, sessions: [] };
                grouped.set(key, group);
            }
            return group;
        };
        for (const path of localSkillWorkspaceList) take(path);
        for (const session of historySessions) {
            if (!(session.mode === 'local-skill' || (session.mode !== 'skill' && session.localSkillRootPath))) continue;
            const path = String(session.localSkillRootPath || '').trim();
            if (!path) continue;
            if (q) {
                const title = (session.title || '').toLowerCase();
                const folder = localSkillWorkspaceName(path).toLowerCase();
                if (!title.includes(q) && !folder.includes(q) && !path.toLowerCase().includes(q)) continue;
            }
            take(path)?.sessions.push(session);
        }
        return [...grouped.values()]
            .filter((group) => !isHiddenLocalSkillWorkspace(group.path))
            .map((group) => ({
                ...group,
                sessions: [...group.sessions].sort((a, b) => lastTs(b) - lastTs(a)),
            }));
    }, [historySessions, localSkillWorkspaceList, workspaceSearch, chatSessionLastTsById, localSkillWorkspaces]);
    useEffect(() => {
        const path = currentSession?.localSkillRootPath;
        if (!path) return;
        const key = localSkillWorkspaceKey(path);
        setExpandedWorkspaceKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
    }, [currentSession?.localSkillRootPath]);
    useEffect(() => {
        if (!isOpen) return;
        const path = currentSession?.localSkillRootPath;
        if (!path) return;
        void ensureLocalSkillAssetProtocolScope(path, { force: true }).catch((err) => {
            console.warn('[localSkill] asset scope on open:', err);
        });
        return () => {
            invalidateLocalSkillAssetProtocolScopeCache();
        };
    }, [isOpen, currentSession?.localSkillRootPath]);
    const currentCreativeProject = useMemo(() => {
        if (currentSession?.agentCreativeProject) return currentSession.agentCreativeProject;
        const messages = currentSession?.messages ?? [];
        for (let index = messages.length - 1; index >= 0; index -= 1) {
            if (messages[index]?.agentCreativeProject) return messages[index].agentCreativeProject;
        }
        return undefined;
    }, [currentSession]);
    const hasReadyMemoryFiles = useMemo(
        () => Boolean(currentSession?.agentReferencePool?.length)
            || buildChatAgentMemoryFiles({
                project: currentCreativeProject,
                contextLog: currentSession?.agentContextLog,
            }).some((file) => file.ready),
        [currentCreativeProject, currentSession?.agentContextLog, currentSession?.agentReferencePool],
    );
    useEffect(() => {
        if (!isAgentPanelMode && !hasReadyMemoryFiles) setMemoryFilesOpen(false);
    }, [hasReadyMemoryFiles, isAgentPanelMode]);
    useEffect(() => {
        if (!isLocalSkillPanelMode) {
            setLocalSkillFilesOpen(false);
            setLocalSkillPreviewRequest(null);
        }
    }, [isLocalSkillPanelMode]);
    const localSkillSessionFiles = useMemo(
        () => collectLocalSkillSessionRelPaths(currentSession?.messages),
        [currentSession?.messages],
    );
    const openLocalSkillPreview = useCallback(
        (relOrAbs: string, opts?: { copy?: boolean }) => {
            const root = currentSession?.localSkillRootPath;
            if (!root) {
                onReviewLocalSkillFile?.(relOrAbs);
                return;
            }
            const trimmed = String(relOrAbs || '').trim();
            let rel = '';
            if (trimmed) {
                const abs = resolveLocalSkillClickTarget(root, trimmed);
                rel = toLocalSkillRelPath(root, abs);
            }
            if (!rel || rel === '.') {
                rel = localSkillSessionFiles[0] || '';
            }
            setLocalSkillFilesOpen(true);
            if (!rel) return;
            setLocalSkillPreviewRequest({
                relPath: rel,
                copy: opts?.copy,
                token: Date.now(),
            });
        },
        [currentSession?.localSkillRootPath, localSkillSessionFiles, onReviewLocalSkillFile],
    );
    const selectedCount = selectedMessageIds.length;
    const selectedMessageIdSet = useMemo(() => new Set(selectedMessageIds), [selectedMessageIds]);

    // 点选后的 Q/A 作为普通用户气泡靠右显示；若会话里还没插入这条，从助手消息补一条。
    const displayMessages = useMemo(() => {
        const messages = currentSession?.messages ?? [];
        const out = [...messages];
        for (let i = 0; i < out.length; i += 1) {
            const msg = out[i];
            if (msg.role !== 'assistant') continue;
            const memory = String(msg.agentAskAnswerText || '').trim();
            if (!memory || !isCompiledAskFeedback(memory)) continue;
            const prev = out[i - 1];
            if (prev?.role === 'user' && isCompiledAskFeedback(prev.content)) continue;
            out.splice(i, 0, {
                id: `${msg.id}-ask-memory`,
                role: 'user',
                content: memory,
                timestamp: Math.max(0, (msg.timestamp || Date.now()) - 1),
            });
            i += 1;
        }
        return out;
    }, [currentSession?.messages]);

    const lastAssistantMessageId = useMemo(() => {
        const messages = displayMessages;
        for (let i = messages.length - 1; i >= 0; i -= 1) {
            if (messages[i]?.role === 'assistant') return messages[i].id;
        }
        return null;
    }, [displayMessages]);

    const liveStream = useLiveStreamMessage(
        (isAgentPanelMode || isLocalSkillPanelMode) &&
            (isChatSending ||
                displayMessages.some((msg) => msg.agentStatus === 'waiting_choice'))
            ? currentChatId
            : null,
    );
    const composerAskMessage = useMemo(() => {
        const liveMsg =
            liveStream?.sessionId === currentChatId ? liveStream.message : undefined;
        const list = liveMsg
            ? displayMessages.some((msg) => msg.id === liveMsg.id)
                ? displayMessages.map((msg) => (msg.id === liveMsg.id ? liveMsg : msg))
                : [...displayMessages, liveMsg]
            : displayMessages;
        for (let i = list.length - 1; i >= 0; i -= 1) {
            const msg = list[i];
            if (msg.role !== 'assistant') continue;
            if (messageHasOpenAgentChoice(msg)) {
                return msg;
            }
            if (
                msg.skillCreatorQuestions?.length &&
                !String(msg.skillCreatorAnswerText || '').trim()
            ) {
                return msg;
            }
        }
        return undefined;
    }, [currentChatId, displayMessages, liveStream]);

    const handleComposerResolveChoice = useCallback(
        (choiceId: string, choiceLabel?: string) => {
            if (!composerAskMessage) return;
            onPatchChatMessage?.(composerAskMessage.id, { agentQuickRepliesDismissed: true });
            onResolveAgentChoice?.(composerAskMessage.id, choiceId, choiceLabel);
        },
        [composerAskMessage, onPatchChatMessage, onResolveAgentChoice],
    );

    const handleComposerSkillAskSubmit = useCallback(
        (answerText: string) => {
            if (!composerAskMessage) return;
            onPatchChatMessage?.(composerAskMessage.id, {
                skillCreatorAnswerText: answerText,
                agentStatus: 'done',
            });
            onSendChatMessage?.(answerText);
        },
        [composerAskMessage, onPatchChatMessage, onSendChatMessage],
    );
    const taskCapsuleView = useMemo(() => {
        if (!isAgentPanelMode || !lastAssistantMessageId) return null;
        const last = displayMessages.find((msg) => msg.id === lastAssistantMessageId);
        const liveMsg =
            liveStream?.sessionId === currentChatId && liveStream.message.id === lastAssistantMessageId
                ? liveStream.message
                : last;
        if (!liveMsg) return null;
        return capsuleFromSnapshot(liveMsg.agentTaskSnapshot ?? deriveAgentTaskSnapshot(liveMsg));
    }, [currentChatId, displayMessages, isAgentPanelMode, lastAssistantMessageId, liveStream]);

    const referenceAssetsByAssistantId = useMemo(() => {
        const byId = collectChatAgentReferenceAssetsByMessageId(displayMessages);
        const pool = currentSession?.agentReferencePool;
        if (!pool?.length) return byId;
        const next = new Map<string, ChatAgentReferenceAsset[]>();
        for (const [id, assets] of byId) {
            next.set(id, applyReferencePoolToAssets(assets, pool));
        }
        return next;
    }, [currentSession?.agentReferencePool, displayMessages]);

    const handleMessageMeasured = useCallback((messageId: string, height: number) => {
        if (document.documentElement.dataset.chatResizing === 'true') return;
        const prev = messageHeightsRef.current.get(messageId);
        if (prev != null && Math.abs(prev - height) < 1) return;
        messageHeightsRef.current.set(messageId, height);
        setMessageHeightsVersion((v) => v + 1);
    }, []);

    useEffect(() => {
        const validIds = new Set(displayMessages.map((m) => m.id));
        let changed = false;
        for (const id of Array.from(messageHeightsRef.current.keys())) {
            if (!validIds.has(id)) {
                messageHeightsRef.current.delete(id);
                changed = true;
            }
        }
        if (changed) setMessageHeightsVersion((v) => v + 1);
    }, [displayMessages]);

    const virtualMessageWindow = useMemo(() => {
        const count = displayMessages.length;
        const shouldVirtualize = count > CHAT_VIRTUALIZE_THRESHOLD;
        const viewportHeight = virtualViewport.viewportHeight || CHAT_MESSAGE_DEFAULT_VIEWPORT_HEIGHT;
        const heights = messageHeightsRef.current;
        const itemHeights = displayMessages.map((m) => heights.get(m.id) ?? CHAT_MESSAGE_ESTIMATED_HEIGHT);
        const starts: number[] = new Array(count);
        let offset = 0;
        for (let i = 0; i < count; i += 1) {
            starts[i] = offset;
            offset += itemHeights[i] + (i < count - 1 ? CHAT_MESSAGE_ROW_GAP_PX : 0);
        }
        const totalHeight = Math.max(0, offset);
        if (!shouldVirtualize) {
            return {
                shouldVirtualize,
                visibleMessages: displayMessages.map((msg, index) => ({ msg, index, top: starts[index] || 0 })),
                totalHeight,
                starts,
            };
        }

        const minTop = Math.max(0, virtualViewport.scrollTop - CHAT_MESSAGE_OVERSCAN_PX);
        const maxBottom = virtualViewport.scrollTop + viewportHeight + CHAT_MESSAGE_OVERSCAN_PX;
        let startIndex = 0;
        while (
            startIndex < count &&
            starts[startIndex] + itemHeights[startIndex] < minTop
        ) {
            startIndex += 1;
        }
        let endIndex = startIndex;
        while (endIndex < count && starts[endIndex] <= maxBottom) {
            endIndex += 1;
        }
        startIndex = Math.max(0, startIndex - 2);
        endIndex = Math.min(count, endIndex + 2);

        return {
            shouldVirtualize,
            visibleMessages: displayMessages.slice(startIndex, endIndex).map((msg, localIndex) => {
                const index = startIndex + localIndex;
                return { msg, index, top: starts[index] || 0 };
            }),
            totalHeight,
            starts,
        };
    }, [displayMessages, messageHeightsVersion, virtualViewport.scrollTop, virtualViewport.viewportHeight]);

    /** 右侧问题定位横条：按当前已展示消息（含 hydrate 后的历史会话）重建 */
    const queryLocatorItems = useMemo(() => buildChatQueryLocatorItems(displayMessages, isChatSending), [displayMessages, isChatSending]);

    const handleLocatorJump = useCallback((item: ChatQueryLocatorItem) => {
        const el = chatScrollRef.current;
        if (!el) return;
        const top = virtualMessageWindow.starts[item.messageIndex] ?? 0;
        const y = Math.max(0, Math.min(top - 16, virtualMessageWindow.totalHeight - el.clientHeight));
        el.scrollTo({ top: y, behavior: 'smooth' });
    }, [virtualMessageWindow.starts, virtualMessageWindow.totalHeight]);

    useEffect(() => {
        updateScrollState();
    }, [displayMessages.length, messageHeightsVersion, virtualMessageWindow.totalHeight, updateScrollState]);

    const closeMessageContextMenu = useCallback(() => {
        setMessageContextMenu({ open: false, x: 0, y: 0, targetMessageId: null });
        setMessageMenuDisplayPos({ x: 0, y: 0 });
    }, []);

    const clearMessageSelection = useCallback(() => {
        setSelectedMessageIds([]);
        closeMessageContextMenu();
    }, [closeMessageContextMenu]);

    const handleMessageContextMenu = useCallback((e: React.MouseEvent, messageId: string) => {
        if (isLocalSkillPanelMode) return;
        e.preventDefault();
        e.stopPropagation();
        setSelectionQuoteUi(null);
        setSelectedMessageIds((prev) => (prev.includes(messageId) ? prev : [...prev, messageId]));
        setMessageContextMenu({
            open: true,
            x: e.clientX,
            y: e.clientY,
            targetMessageId: messageId,
        });
    }, [isLocalSkillPanelMode]);

    useLayoutEffect(() => {
        if (!messageContextMenu.open) return;

        const menuEl = messageContextMenuRef.current;
        const panelEl = chatPanelRootRef.current;
        const fallbackBounds = {
            left: 0,
            top: 0,
            right: typeof window !== 'undefined' ? window.innerWidth : 0,
            bottom: typeof window !== 'undefined' ? window.innerHeight : 0,
        };
        const bounds = panelEl?.getBoundingClientRect() ?? fallbackBounds;
        const menuWidth = menuEl?.offsetWidth || 220;
        const menuHeight = menuEl?.offsetHeight || 160;

        setMessageMenuDisplayPos(
            clampChatMessageMenuPosition(
                messageContextMenu.x,
                messageContextMenu.y,
                menuWidth,
                menuHeight,
                bounds,
            ),
        );
    }, [messageContextMenu.open, messageContextMenu.x, messageContextMenu.y]);

    const toggleTargetSelection = useCallback(() => {
        const targetId = messageContextMenu.targetMessageId;
        if (!targetId) return;
        setSelectedMessageIds((prev) =>
            prev.includes(targetId) ? prev.filter((id) => id !== targetId) : [...prev, targetId]
        );
        closeMessageContextMenu();
    }, [messageContextMenu.targetMessageId, closeMessageContextMenu]);

    const quoteTargetMessage = useCallback(() => {
        const targetId = messageContextMenu.targetMessageId;
        if (!targetId) return;
        const targetMsg = displayMessages.find((m) => m.id === targetId);
        if (targetMsg) handleQuoteChatMessage(targetMsg);
        closeMessageContextMenu();
    }, [messageContextMenu.targetMessageId, displayMessages, handleQuoteChatMessage, closeMessageContextMenu]);

    const clearSelectedMessages = useCallback(() => {
        setSelectedMessageIds([]);
        closeMessageContextMenu();
    }, [closeMessageContextMenu]);

    const deleteSelectedMessages = useCallback((roleFilter?: 'user' | 'assistant') => {
        if (!currentSession || selectedMessageIds.length === 0) return;
        if (!onDeleteChatMessages) return;

        const selectedSet = new Set(selectedMessageIds);
        const messageIdsToDelete = currentSession.messages
            .filter((m) => selectedSet.has(m.id))
            .filter((m) => (roleFilter ? m.role === roleFilter : true))
            .map((m) => m.id);

        if (messageIdsToDelete.length === 0) return;
        onDeleteChatMessages(currentChatId, messageIdsToDelete);

        // 删除后清空选择与菜单
        setSelectedMessageIds([]);
        closeMessageContextMenu();
    }, [currentSession, selectedMessageIds, onDeleteChatMessages, currentChatId, closeMessageContextMenu]);

    const saveSelectedMessagesAsSkill = useCallback(() => {
        if (!currentSession || selectedMessageIds.length === 0) return;
        const selectedSet = new Set(selectedMessageIds);
        const selectedMessages = currentSession.messages.filter((m) => selectedSet.has(m.id));
        if (selectedMessages.length === 0) {
            closeMessageContextMenu();
            return;
        }
        const content = selectedMessages
            .map((m) => `[${m.role === 'user' ? '用户' : '助手'}]\n${m.content || ''}`)
            .join('\n\n');
        closeMessageContextMenu();
        setSkillSavePrompt({
            defaultName: `${currentSession.title}-片段`,
            content,
            title: '保存为 Skill 的名称：',
            onAfterSave: () => {
                setSelectedMessageIds([]);
                if (typeof window !== 'undefined' && (window as any).__toastSuccess) {
                    (window as any).__toastSuccess(`已保存 ${selectedMessages.length} 条消息到 Skill 库`);
                }
            },
        });
    }, [currentSession, selectedMessageIds, closeMessageContextMenu]);

    const confirmSkillSavePrompt = useCallback(() => {
        if (!skillSavePrompt) return;
        const name = skillSaveNameDraft.trim() || skillSavePrompt.defaultName || `Skill ${Date.now()}`;
        addSavedSkill({ name, content: skillSavePrompt.content });
        const afterSave = skillSavePrompt.onAfterSave;
        setSkillSavePrompt(null);
        if (afterSave) {
            afterSave();
        } else if (typeof window !== 'undefined' && (window as any).__toastSuccess) {
            (window as any).__toastSuccess('已保存到 Skill 库，可在 Agent 节点中选用');
        }
    }, [skillSavePrompt, skillSaveNameDraft]);

    useEffect(() => {
        if (!skillSavePrompt) return;
        setSkillSaveNameDraft(skillSavePrompt.defaultName);
        const timer = window.setTimeout(() => {
            skillSaveInputRef.current?.focus();
            skillSaveInputRef.current?.select();
        }, 0);
        return () => window.clearTimeout(timer);
    }, [skillSavePrompt]);

    useEffect(() => {
        if (!isOpen) return;
        const handleChatCopy = (e: KeyboardEvent) => {
            if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'c') return;
            if (e.altKey || e.repeat) return;

            const selection = window.getSelection();
            const text = selection?.toString() ?? '';
            if (!text.trim()) return;

            const root = chatScrollRef.current;
            if (!root) return;
            if (!isNodeInChatCopyZone(selection?.anchorNode, root) && !isNodeInChatCopyZone(selection?.focusNode, root)) {
                return;
            }

            e.preventDefault();
            e.stopPropagation();
            void copyTextToClipboard(text).catch((err) => {
                console.warn('[ChatPanel] 复制失败:', err);
            });
        };

        window.addEventListener('keydown', handleChatCopy, true);
        return () => window.removeEventListener('keydown', handleChatCopy, true);
    }, [isOpen]);

    useEffect(() => {
        if (!messageContextMenu.open) return;
        let disposed = false;
        let removePointerDown: (() => void) | undefined;
        const timer = window.setTimeout(() => {
            if (disposed) return;
            const onPointerDown = (evt: PointerEvent) => {
                if (evt.button === 2) return;
                const target = evt.target as Node | null;
                if (target && (target as Element).closest?.('[data-chat-message-menu]')) return;
                if (target && (target as Element).closest?.('[data-chat-message-row]')) return;
                clearMessageSelection();
            };
            window.addEventListener('pointerdown', onPointerDown, true);
            removePointerDown = () => window.removeEventListener('pointerdown', onPointerDown, true);
        }, 0);
        const onEsc = (e: KeyboardEvent) => {
            if (e.key === 'Escape') closeMessageContextMenu();
        };
        window.addEventListener('keydown', onEsc);
        return () => {
            disposed = true;
            window.clearTimeout(timer);
            removePointerDown?.();
            window.removeEventListener('keydown', onEsc);
        };
    }, [messageContextMenu.open, clearMessageSelection]);

    const handleChatMessagesBlankPointerDown = useCallback(
        (e: React.PointerEvent<HTMLDivElement>) => {
            if (e.button === 2) return;
            const target = e.target as Element;
            if (target.closest('[data-chat-message-row]')) return;
            if (target.closest('[data-chat-message-menu]')) return;
            if (selectedMessageIds.length > 0 || messageContextMenu.open) {
                clearMessageSelection();
            }
        },
        [selectedMessageIds.length, messageContextMenu.open, clearMessageSelection],
    );

    useEffect(() => {
        // 切换会话后清空上一个会话的多选状态
        setSelectedMessageIds([]);
        closeMessageContextMenu();
        setSelectionQuoteUi(null);
    }, [currentChatId, closeMessageContextMenu]);

    const [chatViewportWidth, setChatViewportWidth] = useState(() =>
        typeof window !== 'undefined' ? window.innerWidth : 1920,
    );
    useEffect(() => {
        if (typeof window === 'undefined') return;
        const onResize = () => setChatViewportWidth(window.innerWidth);
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);

    const chatPanelPositionStyle = useMemo(() => {
        const vwCap = chatViewportWidth * 0.9;
        const effectiveMinWidth = resolveEffectiveChatSidebarWidth(CHAT_SIDEBAR_MIN_WIDTH, chatViewportWidth);
        const targetWidth = resolveEffectiveChatSidebarWidth(chatWidth, chatViewportWidth);
        const width = Math.max(effectiveMinWidth, Math.min(vwCap, targetWidth));
        return {
            width,
            minWidth: effectiveMinWidth,
            top: 0,
            right: 0,
            bottom: 0,
            left: 'auto',
            height: '100dvh',
        };
    }, [chatWidth, chatViewportWidth]);

    if (!isOpen) return null;

    const outerClassName = `sketch-chat-panel sketch-chat-enter flex flex-col overflow-visible transition-[box-shadow,border-color] duration-200 ease-out ${isDark ? 'sketch-chat-panel-dark' : ''} sketch-chat-panel--sidebar z-[48] max-w-[90vw]`;
    const outerStyle = {
        ...chatPanelPositionStyle,
        '--sketch-chat-sidebar-backdrop': canvasBackdropColor || (isDark ? '#09090b' : '#dfdfdf'),
    } as React.CSSProperties;

    return (
        <div
            ref={chatPanelRootRef}
            className={outerClassName}
            style={outerStyle}
            data-files-drawer-open={(memoryFilesOpen && hasReadyMemoryFiles) || (isLocalSkillPanelMode && localSkillFilesOpen && !!currentSession?.localSkillRootPath) || undefined}
        >
            <div
                className={`sketch-chat-resize-wrap ${isResizingChat ? 'sketch-chat-resize-wrap--active' : ''}`}
                onPointerDown={onChatResizeStart}
                role="separator"
                aria-orientation="vertical"
                aria-label={tUi("拖动调整对话宽度")}
                title={tUi("拖动调整宽度")}
            >
                <div className={`sketch-chat-resize-handle ${isDark ? 'sketch-chat-resize-handle-dark' : ''}`} />
            </div>

            {memoryFilesOpen && hasReadyMemoryFiles ? (
                <ChatAgentMemoryFilesDrawer
                    project={currentCreativeProject}
                    contextLog={currentSession?.agentContextLog}
                    referencePool={currentSession?.agentReferencePool}
                    isDark={isDark}
                    rightOffset={Number(chatPanelPositionStyle.width)}
                    onClose={() => setMemoryFilesOpen(false)}
                    onAddToCanvas={onAddTextNodeToCanvas}
                    onSendImageToCanvas={onSendImageToCanvas}
                    onQuoteToChat={handleQuoteMemoryFile}
                    getCanvasAtMentionItems={getCanvasAtMentionItems}
                />
            ) : null}
            {isLocalSkillPanelMode && localSkillFilesOpen && currentSession?.localSkillRootPath ? (
                <ChatLocalSkillFilesDrawer
                    rootPath={currentSession.localSkillRootPath}
                    isDark={isDark}
                    rightOffset={Number(chatPanelPositionStyle.width)}
                    sessionRelPaths={localSkillSessionFiles}
                    request={localSkillPreviewRequest}
                    renderMarkdown={renderMarkdown}
                    onClose={() => setLocalSkillFilesOpen(false)}
                    onAddToCanvas={onAddTextNodeToCanvas}
                    onSendImageToCanvas={onSendImageToCanvas}
                    onSendLocalSkillImageToCanvas={onSendLocalSkillImageToCanvas}
                    onRevealInExplorer={(rel) => {
                        if (!currentSession?.localSkillRootPath || !onReviewLocalSkillFile) return;
                        onReviewLocalSkillFile(
                            resolveLocalSkillClickTarget(currentSession.localSkillRootPath, rel),
                        );
                    }}
                />
            ) : null}

            <div className="sketch-chat-panel-body">
            {/* Chat 头部 */}
            <div
                className={`sketch-chat-header ${isDark ? 'sketch-chat-header-dark' : ''}`}
            >
                <div className="sketch-chat-header-main">
                    {isLocalSkillPanelMode && currentSession?.localSkillRootPath ? (
                        <button
                            type="button"
                            className={`sketch-chat-header-mark transition-colors ${localSkillFilesOpen ? (isDark ? 'bg-white/10 text-white' : 'bg-zinc-200 text-zinc-900') : ''}`}
                            onClick={() => setLocalSkillFilesOpen((open) => !open)}
                            title={localSkillFilesOpen ? tUi("关闭工作区文件") : tUi("打开工作区文件")}
                            aria-label={localSkillFilesOpen ? tUi("关闭工作区文件") : tUi("打开工作区文件")}
                            aria-pressed={localSkillFilesOpen}
                        >
                            <FileText size={14} strokeWidth={1.7} />
                        </button>
                    ) : null}
                    {isAgentPanelMode && hasReadyMemoryFiles ? (
                        <button
                            type="button"
                            className={`sketch-chat-header-mark transition-colors ${memoryFilesOpen ? (isDark ? 'bg-white/10 text-white' : 'bg-zinc-200 text-zinc-900') : ''}`}
                            onClick={() => setMemoryFilesOpen((open) => !open)}
                            title={memoryFilesOpen ? tUi("关闭参考") : tUi("打开参考")}
                            aria-label={memoryFilesOpen ? tUi("关闭参考") : tUi("打开参考")}
                            aria-pressed={memoryFilesOpen}
                        >
                            <FileText size={14} strokeWidth={1.7} />
                        </button>
                    ) : null}
                    <div ref={chatSessionDropdownRootRef} className="sketch-chat-session-switcher">
                        <button
                            type="button"
                            className={`sketch-chat-session-trigger ${chatSessionDropdownOpen ? 'sketch-chat-session-trigger--open' : ''}`}
                            title={chatSessionTitleLabel(currentSession?.title)}
                            aria-haspopup="menu"
                            aria-expanded={chatSessionDropdownOpen}
                            onClick={() => setChatSessionDropdownOpen((open) => !open)}
                        >
                            <span className={`sketch-chat-title ${isDark ? 'sketch-chat-title-dark' : ''}`}>
                                {chatSessionTitleLabel(currentSession?.title)}
                            </span>
                            <ChevronDown
                                size={12}
                                strokeWidth={1.8}
                                className={`sketch-chat-session-trigger-chevron ${chatSessionDropdownOpen ? 'sketch-chat-session-trigger-chevron--open' : ''}`}
                                aria-hidden="true"
                            />
                        </button>
                        {chatSessionDropdownOpen && (
                            <div
                                ref={chatSessionDropdownMenuRef}
                                className="sketch-chat-session-menu rh-scroll-minimal"
                                role="menu"
                                aria-label={tUi("切换对话")}
                            >
                                <button
                                    type="button"
                                    className="sketch-chat-session-new"
                                    role="menuitem"
                                    onClick={(event) => {
                                        event.preventDefault();
                                        event.stopPropagation();
                                        setRenamingSessionId(null);
                                        setChatSessionDropdownOpen(false);
                                        onCreateNewChat();
                                    }}
                                >
                                    <Plus size={15} strokeWidth={1.8} aria-hidden="true" />
                                    <span>{tUi("新建对话")}</span>
                                </button>

                                {isLocalSkillPanelMode ? (
                                    <div className="sketch-chat-workspace-block">
                                        <div className="sketch-chat-workspace-head">
                                            <span className="sketch-chat-workspace-label">{tUi("工作区")}</span>
                                            <div className="sketch-chat-workspace-search">
                                                <Search size={12} strokeWidth={1.8} />
                                                <input
                                                    type="search"
                                                    value={workspaceSearch}
                                                    placeholder={tUi("搜索会话")}
                                                    onClick={(event) => event.stopPropagation()}
                                                    onChange={(event) => setWorkspaceSearch(event.target.value)}
                                                />
                                            </div>
                                            <button
                                                type="button"
                                                className="sketch-chat-workspace-add"
                                                title={tUi("添加工作区")}
                                                onClick={(event) => {
                                                    event.preventDefault();
                                                    event.stopPropagation();
                                                    setChatSessionDropdownOpen(false);
                                                    if (onAddLocalSkillWorkspace) onAddLocalSkillWorkspace();
                                                    else onBindLocalSkillRoot?.();
                                                }}
                                            >
                                                <FolderPlus size={13} strokeWidth={1.8} />
                                            </button>
                                        </div>
                                        <div className="sketch-chat-workspace-folders">
                                            {localSkillSessionGroups.length === 0 ? (
                                                <button
                                                    type="button"
                                                    className="sketch-chat-workspace-folder-main"
                                                    onClick={(event) => {
                                                        event.preventDefault();
                                                        event.stopPropagation();
                                                        onBindLocalSkillRoot?.();
                                                    }}
                                                >
                                                    <Folder size={13} />
                                                    <span>{tUi("选择本机工作区目录")}</span>
                                                </button>
                                            ) : (
                                                localSkillSessionGroups.map((group) => {
                                                    const key = localSkillWorkspaceKey(group.path);
                                                    const searching = Boolean(workspaceSearch.trim());
                                                    const expanded = searching || expandedWorkspaceKeys.includes(key);
                                                    const active = sameLocalSkillRoot(
                                                        group.path,
                                                        currentSession?.localSkillRootPath,
                                                    );
                                                    const overflowOpen = expandedWorkspaceSessionKeys.includes(key);
                                                    const visibleSessions =
                                                        searching || overflowOpen
                                                            ? group.sessions
                                                            : group.sessions.slice(0, LOCAL_SKILL_WORKSPACE_SESSION_PREVIEW);
                                                    const hiddenCount = Math.max(
                                                        0,
                                                        group.sessions.length - LOCAL_SKILL_WORKSPACE_SESSION_PREVIEW,
                                                    );
                                                    return (
                                                        <div
                                                            key={group.path}
                                                            className={`sketch-chat-workspace-group ${active ? 'is-current' : ''}`}
                                                        >
                                                            <div
                                                                className={`sketch-chat-workspace-folder ${active ? 'is-current' : ''}`}
                                                            >
                                                                <button
                                                                    type="button"
                                                                    title={group.path}
                                                                    className="sketch-chat-workspace-folder-main"
                                                                    onClick={(event) => {
                                                                        event.preventDefault();
                                                                        event.stopPropagation();
                                                                        if (!active) {
                                                                            onOpenLocalSkillWorkspace?.(group.path);
                                                                            setExpandedWorkspaceKeys((prev) =>
                                                                                prev.includes(key) ? prev : [...prev, key],
                                                                            );
                                                                            return;
                                                                        }
                                                                        setExpandedWorkspaceKeys((prev) =>
                                                                            prev.includes(key)
                                                                                ? prev.filter((item) => item !== key)
                                                                                : [...prev, key],
                                                                        );
                                                                    }}
                                                                >
                                                                    <ChevronRight
                                                                        size={12}
                                                                        className={`sketch-chat-workspace-chevron ${expanded ? 'is-open' : ''}`}
                                                                    />
                                                                    <Folder size={13} />
                                                                    <span className="truncate">
                                                                        {localSkillWorkspaceName(group.path)}
                                                                    </span>
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    className="sketch-chat-workspace-add"
                                                                    title={tUi("在此工作区新建会话")}
                                                                    onClick={(event) => {
                                                                        event.preventDefault();
                                                                        event.stopPropagation();
                                                                        setChatSessionDropdownOpen(false);
                                                                        onCreateNewChat({ localSkillRootPath: group.path });
                                                                    }}
                                                                >
                                                                    <Plus size={13} strokeWidth={1.8} />
                                                                </button>
                                                                {onRemoveLocalSkillWorkspace ? (
                                                                    <button
                                                                        type="button"
                                                                        className="sketch-chat-workspace-folder-del"
                                                                        title={tUi("从列表移除工作区（不删除电脑上的文件夹）")}
                                                                        onClick={(event) => {
                                                                            event.preventDefault();
                                                                            event.stopPropagation();
                                                                            const name = localSkillWorkspaceName(group.path);
                                                                            const ok = window.confirm(
                                                                                tUi("从列表移除工作区「{0}」？\n不会删除电脑上的文件夹。", name),
                                                                            );
                                                                            if (!ok) return;
                                                                            onRemoveLocalSkillWorkspace(group.path);
                                                                        }}
                                                                    >
                                                                        <Trash2 size={12} />
                                                                    </button>
                                                                ) : null}
                                                            </div>
                                                            {expanded ? (
                                                                <div className="sketch-chat-workspace-sessions">
                                                                    {visibleSessions.map((session) =>
                                                                        renderChatSessionItem(session),
                                                                    )}
                                                                    {group.sessions.length === 0 ? (
                                                                        <div className="sketch-chat-session-empty">
                                                                            {tUi("这个工作区还没有会话")}</div>
                                                                    ) : null}
                                                                    {!searching && hiddenCount > 0 ? (
                                                                        <button
                                                                            type="button"
                                                                            className="sketch-chat-workspace-more"
                                                                            onClick={(event) => {
                                                                                event.preventDefault();
                                                                                event.stopPropagation();
                                                                                setExpandedWorkspaceSessionKeys((prev) =>
                                                                                    prev.includes(key)
                                                                                        ? prev.filter((item) => item !== key)
                                                                                        : [...prev, key],
                                                                                );
                                                                            }}
                                                                        >
                                                                            {overflowOpen
                                                                                ? tUi("收起会话")
                                                                                : tUi("展开其余 {0} 个会话", hiddenCount)}
                                                                        </button>
                                                                    ) : null}
                                                                </div>
                                                            ) : null}
                                                        </div>
                                                    );
                                                })
                                            )}
                                        </div>
                                    </div>
                                ) : null}

                                {!isLocalSkillPanelMode ? (
                                <div className="sketch-chat-session-list">
                                    {recentSessions.map((session) => renderChatSessionItem(session))}
                                    {historySessions.length === 0 ? (
                                        <div className="sketch-chat-session-empty">{tUi("还没有历史对话")}</div>
                                    ) : null}
                                </div>
                                ) : null}
                                {!isLocalSkillPanelMode && olderSessions.length > 0 ? (
                                    <>
                                        <button
                                            type="button"
                                            className={`sketch-chat-session-summary sketch-chat-session-summary--toggle ${chatSessionAllExpanded ? 'sketch-chat-session-summary--open' : ''}`}
                                            aria-expanded={chatSessionAllExpanded}
                                            onClick={(event) => {
                                                event.preventDefault();
                                                event.stopPropagation();
                                                setChatSessionAllExpanded((open) => !open);
                                            }}
                                        >
                                            <ChevronRight
                                                size={12}
                                                strokeWidth={1.8}
                                                className={`sketch-chat-session-summary-chevron ${chatSessionAllExpanded ? 'sketch-chat-session-summary-chevron--open' : ''}`}
                                                aria-hidden="true"
                                            />
                                            <span>{tUi("更早的对话 · ")}{olderSessions.length}</span>
                                        </button>
                                        {chatSessionAllExpanded ? (
                                            <div className="sketch-chat-session-list sketch-chat-session-list--all">
                                                {olderSessions.map((session) => renderChatSessionItem(session))}
                                            </div>
                                        ) : null}
                                    </>
                                ) : !isLocalSkillPanelMode && historySessions.length > 0 ? (
                                    <div className="sketch-chat-session-summary">
                                        <span>{tUi("对话 · ")}{historySessions.length}</span>
                                    </div>
                                ) : null}
                            </div>
                        )}
                    </div>
                </div>
                <div className="sketch-chat-header-actions">
                    <button
                        onClick={() => setShowChatOssSettings(!showChatOssSettings)}
                        className={`sketch-chat-header-btn ${showChatOssSettings ? 'sketch-chat-header-btn--active' : ''}`}
                        title={tUi("聊天记录云端备份设置")}
                    >
                        <Settings size={14} />
                    </button>
                    <button
                        onClick={onClose}
                        title={tUi("关闭")}
                        className="sketch-chat-header-btn"
                    >
                        <ChevronRight size={14} />
                    </button>
                </div>
            </div>

            {/* Chat OSS 备份设置面板 */}
            {showChatOssSettings && (
                <div className={`sketch-chat-oss-panel px-3.5 py-3 border-b text-xs space-y-3 shrink-0 ${
                    isDark ? 'sketch-chat-oss-panel-dark border-zinc-800 text-zinc-300' : 'border-zinc-200 text-zinc-700'
                }`}>
                    <div className="flex items-center justify-between">
                        <label className="flex items-center gap-2 cursor-pointer font-medium">
                            <input
                                type="checkbox"
                                checked={chatOssSettings.enabled}
                                onChange={(e) => updateChatOssSettings({ enabled: e.target.checked })}
                                className="rounded accent-blue-600"
                            />
                            <Cloud size={14} className="text-blue-500" />
                            {getBackupEnableLabel(' Chat ')}
                        </label>
                    </div>

                    {!chatOssAvailable && chatOssSettings.enabled && (
                        <div className={`flex items-start gap-1.5 p-2 rounded text-[10px] ${
                            isDark ? 'bg-amber-950/20 text-amber-400' : 'bg-amber-50 text-amber-800'
                        }`}>
                            <AlertCircle size={12} className="shrink-0 mt-0.5" />
                            <p>{backupConfigHint}</p>
                        </div>
                    )}

                    {chatOssSettings.enabled && chatOssAvailable && (
                        <div className="pt-1 flex gap-2">
                            <button
                                type="button"
                                disabled={chatOssBusy}
                                onClick={async () => {
                                    try {
                                        await uploadChatToCloud();
                                    } catch (err) {
                                        alert(tUi("备份失败：{0}", (err instanceof Error ? err.message : String(err))));
                                    }
                                }}
                                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded text-xs font-medium transition-colors ${
                                    isDark 
                                        ? 'bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-50' 
                                        : 'bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50'
                                }`}
                            >
                                <Upload size={13} />
                                {tUi("备份到云端")}</button>
                            <button
                                type="button"
                                disabled={chatOssBusy}
                                onClick={async () => {
                                    try {
                                        await downloadFromCloud();
                                    } catch (err) {
                                        alert(tUi("恢复失败：{0}", (err instanceof Error ? err.message : String(err))));
                                    }
                                }}
                                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded text-xs font-medium transition-colors border ${
                                    isDark 
                                        ? 'bg-zinc-800 border-zinc-700 text-zinc-200 hover:bg-zinc-700 disabled:opacity-50' 
                                        : 'bg-white border-zinc-300 text-zinc-700 hover:bg-zinc-50 disabled:opacity-50'
                                }`}
                            >
                                <Download size={13} />
                                {tUi("从云端恢复")}</button>
                        </div>
                    )}

                    {chatOssBusy && chatOssProgress.percent > 0 && (
                        <div className="space-y-1">
                            <div className="flex justify-between items-center">
                                <span className={`text-[10px] ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
                                    {chatOssProgress.message || (chatOssProgress.kind === 'upload' ? tUi("正在备份") : tUi("正在恢复"))}...
                                </span>
                                <span className={`text-[10px] font-mono ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
                                    {chatOssProgress.percent}%
                                </span>
                            </div>
                            <div className={`h-1 rounded-full overflow-hidden ${isDark ? 'bg-zinc-800' : 'bg-zinc-200'}`}>
                                <div
                                    className="h-full rounded-full bg-blue-500 transition-all duration-300"
                                    style={{ width: `${chatOssProgress.percent}%` }}
                                />
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* 消息列表 */}
            <div className={`sketch-chat-messages-wrap flex-1 min-h-0 relative flex flex-col ${queryLocatorItems.length > 1 ? 'sketch-chat-messages-wrap--with-locator' : ''} ${isDark ? 'sketch-chat-messages-dark' : ''}`}>
                {!bodyReady ? (
                    <div className="flex-1 min-h-0" aria-hidden />
                ) : (
                <>
                <div
                    ref={chatScrollRef}
                    data-chat-copy-zone
                    className={`sketch-chat-messages chat-scroll-minimal select-text ${isDark ? 'sketch-chat-messages-dark' : ''}`}
                    style={{ fontSize: CHAT_FONT_SIZE_MAP[chatFontSize] }}
                    onPointerDown={handleChatMessagesBlankPointerDown}
                >
                {displayMessages.length > 0 ? (
                    virtualMessageWindow.shouldVirtualize ? (
                        <div
                            style={{
                                height: virtualMessageWindow.totalHeight,
                                position: 'relative',
                                width: '100%',
                            }}
                        >
                            {virtualMessageWindow.visibleMessages.map(({ msg, top }) => (
                                <ChatMessageRowWithLive
                                    key={msg.id}
                                    liveSessionId={currentChatId}
                                    msg={msg}
                                    isDark={isDark}
                                    selected={isLocalSkillPanelMode ? false : selectedMessageIdSet.has(msg.id)}
                                    chatFontSize={chatFontSize}
                                    isChatSending={isChatSending}
                                    isAgentPanelMode={isAgentPanelMode}
                                    isSkillPanelMode={isSkillPanelMode}
                                    chatAgentGenPrefs={chatAgentGenPrefs}
                                    onSetChatAgentGenPrefs={onSetChatAgentGenPrefs}
                                    onPatchChatMessage={onPatchChatMessage}
                                    onSendChatMessage={onSendChatMessage}
                                    onQuoteChatMessage={handleQuoteChatMessage}
                                    onOpenChatMediaLightbox={onOpenChatMediaLightbox}
                                    isLastAssistantMessage={msg.id === lastAssistantMessageId}
                                    onResendChatMessage={onResendChatMessage}
                                    onResolveAgentChoice={onResolveAgentChoice}
                                    onContextMenu={handleMessageContextMenu}
                                    onMeasured={handleMessageMeasured}
                                    onUndoLocalSkillEdit={onUndoLocalSkillEdit}
                                    onReviewLocalSkillFile={
                                        isLocalSkillPanelMode ? openLocalSkillPreview : onReviewLocalSkillFile
                                    }
                                    localSkillWorkspaceRoot={rowWorkspaceRoot}
                                    getCanvasAtMentionItems={getCanvasAtMentionItems}
                                    sessionReferenceAssets={
                                        msg.role === 'assistant'
                                            ? referenceAssetsByAssistantId.get(msg.id)
                                            : undefined
                                    }
                                    style={{
                                        position: 'absolute',
                                        top,
                                        left: 0,
                                        right: 0,
                                    }}
                                />
                            ))}
                        </div>
                    ) : (
                        virtualMessageWindow.visibleMessages.map(({ msg }) => (
                            <ChatMessageRowWithLive
                                key={msg.id}
                                liveSessionId={currentChatId}
                                msg={msg}
                                isDark={isDark}
                                selected={isLocalSkillPanelMode ? false : selectedMessageIdSet.has(msg.id)}
                                chatFontSize={chatFontSize}
                                isChatSending={isChatSending}
                                isAgentPanelMode={isAgentPanelMode}
                                isSkillPanelMode={isSkillPanelMode}
                                chatAgentGenPrefs={chatAgentGenPrefs}
                                onSetChatAgentGenPrefs={onSetChatAgentGenPrefs}
                                onPatchChatMessage={onPatchChatMessage}
                                onSendChatMessage={onSendChatMessage}
                                onQuoteChatMessage={handleQuoteChatMessage}
                                onOpenChatMediaLightbox={onOpenChatMediaLightbox}
                                isLastAssistantMessage={msg.id === lastAssistantMessageId}
                                onResendChatMessage={onResendChatMessage}
                                onResolveAgentChoice={onResolveAgentChoice}
                                onContextMenu={handleMessageContextMenu}
                                onMeasured={handleMessageMeasured}
                                onUndoLocalSkillEdit={onUndoLocalSkillEdit}
                                onReviewLocalSkillFile={
                                    isLocalSkillPanelMode ? openLocalSkillPreview : onReviewLocalSkillFile
                                }
                                localSkillWorkspaceRoot={rowWorkspaceRoot}
                                getCanvasAtMentionItems={getCanvasAtMentionItems}
                                sessionReferenceAssets={
                                    msg.role === 'assistant'
                                        ? referenceAssetsByAssistantId.get(msg.id)
                                        : undefined
                                }
                            />
                        ))
                    )
                ) : (
                    <ChatEmptyGreeting
                        isDark={isDark}
                        resetKey={`${currentChatId}:${chatPanelMode}`}
                        mode={chatPanelMode}
                    />
                )}
                
                {/* 正在联想动画 - 仅在等待首个 token 时显示（流式响应开始后，消息内容会实时更新，不再需要此动画） */}
                <ChatPendingIndicator
                    sessionId={currentChatId}
                    baseLastMessage={currentSession?.messages[currentSession.messages.length - 1]}
                    isChatSending={isChatSending}
                    isDark={isDark}
                    tone={
                        isLocalSkillPanelMode ? 'local-skill' : isAgentPanelMode ? 'agent' : 'chat'
                    }
                />
                </div>
                <ChatConversationLocator
                    items={queryLocatorItems}
                    isDark={isDark}
                    onJump={handleLocatorJump}
                />
                {/* 快速滚动按钮：消息区底边水平居中（输入框上方） */}
                {scrollState.canScroll && (
                    <div className="sketch-chat-scroll-nav absolute z-10 pointer-events-none flex">
                        {!scrollState.atTop && (
                            <button
                                type="button"
                                onClick={scrollToTop}
                                title={tUi("快速到顶部")}
                                className={`sketch-chat-scroll-btn pointer-events-auto p-1.5 rounded-lg transition-colors ${
                                    isDark
                                        ? 'bg-zinc-800/90 text-zinc-300 hover:bg-zinc-700 hover:text-white border border-zinc-700'
                                        : 'bg-white/95 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 border border-zinc-200'
                                }`}
                            >
                                <ChevronUp size={14} />
                            </button>
                        )}
                        {!scrollState.atBottom && (
                            <button
                                type="button"
                                onClick={scrollToBottom}
                                title={tUi("快速到底部")}
                                className={`sketch-chat-scroll-btn pointer-events-auto p-1.5 rounded-lg transition-colors ${
                                    isDark
                                        ? 'bg-zinc-800/90 text-zinc-300 hover:bg-zinc-700 hover:text-white border border-zinc-700'
                                        : 'bg-white/95 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 border border-zinc-200'
                                }`}
                            >
                                <ChevronDown size={14} />
                            </button>
                        )}
                    </div>
                )}
                </>
                )}
            </div>

            {/* 输入区域 */}
            <div
                className={`sketch-chat-input-area shrink-0 ${isDark ? 'sketch-chat-input-area-dark' : ''}`}
            >
                <TodoQueueSheet
                    visible={Boolean(taskCapsuleView)}
                    activeTodo={taskCapsuleView}
                    isDark={isDark}
                />
                {composerAskMessage && messageHasOpenAgentChoice(composerAskMessage) ? (
                    <div className={`sketch-chat-ask-card ${isDark ? 'sketch-chat-ask-card-dark' : ''}`}>
                        <ChatAgentQuickReplyBar
                            content={composerAskMessage.agentPlanContent?.trim() || composerAskMessage.content}
                            isDark={isDark}
                            disabled={isChatSending && !messageHasOpenAgentChoice(composerAskMessage)}
                            placement="composer"
                            agentPendingChoice={composerAskMessage.agentPendingChoice}
                            dismissed={composerAskMessage.agentQuickRepliesDismissed}
                            onQuickReply={onSendChatMessage}
                            onResolveChoice={handleComposerResolveChoice}
                        />
                    </div>
                ) : null}
                {composerAskMessage?.skillCreatorQuestions?.length &&
                !String(composerAskMessage.skillCreatorAnswerText || '').trim() ? (
                    <div className={`sketch-chat-ask-card ${isDark ? 'sketch-chat-ask-card-dark' : ''}`}>
                        <ChatSkillCreatorQuestions
                            questions={composerAskMessage.skillCreatorQuestions}
                            isDark={isDark}
                            compact
                            disabled={isChatSending}
                            onSubmit={handleComposerSkillAskSubmit}
                        />
                    </div>
                ) : null}
                {displayMessages.length === 0 &&
                !taskCapsuleView &&
                !(composerAskMessage && messageHasOpenAgentChoice(composerAskMessage)) &&
                !(composerAskMessage?.skillCreatorQuestions?.length && !String(composerAskMessage.skillCreatorAnswerText || '').trim()) ? (
                    <div className="sketch-chat-empty-chips rh-scroll-minimal" aria-label={tUi("快捷起手")}>
                        {(CHAT_EMPTY_QUICK_CHIPS[chatPanelMode || 'normal'] || CHAT_EMPTY_QUICK_CHIPS.normal).map((chip) => (
                            <button
                                key={chip.label}
                                type="button"
                                className={`sketch-chat-empty-chip ${isDark ? 'sketch-chat-empty-chip-dark' : ''}`}
                                onClick={() => {
                                    const next = tUi(chip.prompt);
                                    handleChatInputChange(next, next.length);
                                    window.requestAnimationFrame(() => {
                                        const el = chatInputTextareaRef.current;
                                        if (!el) return;
                                        el.focus();
                                        el.setSelectionRange(next.length, next.length);
                                    });
                                }}
                            >
                                {tUi(chip.label)}
                            </button>
                        ))}
                    </div>
                ) : null}
                <div
                    className={`sketch-chat-input ${isDark ? 'sketch-chat-input-dark' : ''} ${isChatInputDragOver ? 'sketch-chat-input--drag-over' : ''}`}
                    data-chat-file-drop-zone
                    onDragEnter={handleChatInputDragEnter}
                    onDragOver={handleChatInputDragOver}
                    onDragLeave={handleChatInputDragLeave}
                    onDrop={handleChatInputDrop}
                >
                <div
                    className={`sketch-chat-input-resize-wrap ${isResizingInput ? 'sketch-chat-input-resize-wrap--active' : ''}`}
                    onMouseDown={handleInputResizeStart}
                >
                    <div className={`sketch-chat-input-resize-handle ${isDark ? 'sketch-chat-input-resize-handle-dark' : ''}`} />
                </div>
                {onSetChatPanelMode ? (
                    <div className={`sketch-chat-composer-mode-bar ${isDark ? 'sketch-chat-composer-mode-bar-dark' : ''}`}>
                        <div className="sketch-chat-mode-segment" role="tablist" aria-label={tUi("对话模式")}>
                            {CHAT_PANEL_MODE_OPTIONS.map((opt) => {
                                const active = (chatPanelMode || 'normal') === opt.value;
                                return (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        role="tab"
                                        aria-selected={active}
                                        className={`sketch-chat-mode-seg-btn ${active ? 'is-active' : ''}`}
                                        onClick={() => {
                                            setChatHeaderDropdownActive(null);
                                            onSetChatPanelMode(opt.value);
                                        }}
                                    >
                                        {active ? <span className="sketch-chat-mode-seg-dot" aria-hidden /> : null}
                                        <span>{tUi(opt.label)}</span>
                                    </button>
                                );
                            })}
                            {isLocalSkillPanelMode ? (
                                <span className="sketch-chat-mode-seg-btn is-active" aria-current="true">
                                    <span className="sketch-chat-mode-seg-dot" aria-hidden />
                                    <span>Local Skill</span>
                                </span>
                            ) : null}
                        </div>
                        {isLocalSkillPanelMode || isSkillPanelMode ? (
                            <div className="sketch-chat-composer-mode-actions">
                                {currentSession?.localSkillRootPath ? (
                                    <div className="sketch-chat-workspace-inline-pill">
                                        <span
                                            className="sketch-chat-workspace-inline-name"
                                            title={tUi("写入工作区：{0}", currentSession.localSkillRootPath)}
                                        >
                                            {localSkillWorkspaceName(currentSession.localSkillRootPath)}
                                        </span>
                                        <button
                                            type="button"
                                            className="sketch-chat-workspace-inline-btn"
                                            title={tUi("选择要读取的文件夹，路径会插入输入框；不会更换工作区")}
                                            onClick={() => {
                                                void pickLocalSkillReadPath().then((path) => {
                                                    if (!path) return;
                                                    const current = chatInput || '';
                                                    const next = current.trim()
                                                        ? `${current.replace(/\s+$/, '')}\n${path}`
                                                        : path;
                                                    handleChatInputChange(next, next.length);
                                                    window.requestAnimationFrame(() => {
                                                        chatInputTextareaRef.current?.focus();
                                                    });
                                                });
                                            }}
                                        >
                                            {tUi("读取")}
                                        </button>
                                        {isSkillPanelMode && onBindLocalSkillRoot ? (
                                            <button
                                                type="button"
                                                className="sketch-chat-workspace-inline-btn"
                                                title={tUi("更换写入文件夹")}
                                                onClick={() => onBindLocalSkillRoot()}
                                            >
                                                {tUi("更换")}
                                            </button>
                                        ) : null}
                                    </div>
                                ) : onBindLocalSkillRoot ? (
                                    <button
                                        type="button"
                                        className="sketch-chat-workspace-inline-trigger"
                                        title={
                                            isSkillPanelMode
                                                ? tUi("未绑定文件夹，技能只生成在对话里；点击选择本机文件夹写入技能包")
                                                : tUi("尚未绑定写入工作区；点击选择工作区")
                                        }
                                        onClick={() => onBindLocalSkillRoot()}
                                    >
                                        {isSkillPanelMode ? tUi("选择文件夹") : tUi("选择工作区")}
                                    </button>
                                ) : null}
                            </div>
                        ) : null}
                    </div>
                ) : null}
                {/* 引用芯片 + 附件预览 */}
                <ChatInputAttachStrip
                    files={chatFiles as ChatInputFile[]}
                    isDark={isDark}
                    quotedMessage={chatQuotedMessage}
                    onClearQuote={
                        onSetChatQuotedMessage ? () => onSetChatQuotedMessage(null) : undefined
                    }
                    onRemove={(idx) =>
                        onSetChatFiles((prev) => {
                            revokeChatComposerEphemeralPreview(prev[idx] as ChatPanelAttachmentFile);
                            return prev.filter((_, i) => i !== idx);
                        })
                    }
                    onClearAll={() => {
                        onSetChatFiles((prev) => {
                            revokeChatComposerEphemeralPreviews(prev as ChatPanelAttachmentFile[]);
                            return [];
                        });
                    }}
                />
                <div className="sketch-chat-composer-line">
                {boundComposerSkill ? (
                    <ChatComposerSkillChip
                        name={boundComposerSkill.name}
                        isDark={isDark}
                        onClear={() => {
                            if (!chatAgentGenPrefs || !onSetChatAgentGenPrefs) return;
                            onSetChatAgentGenPrefs({ ...chatAgentGenPrefs, activeSkillId: null });
                        }}
                    />
                ) : null}
                <textarea
                    ref={chatInputTextareaRef}
                    data-chat-composer=""
                    value={chatInput}
                    onChange={(e) => {
                        const next = e.target.value;
                        const cursor = e.target.selectionStart ?? next.length;
                        handleChatInputChange(next, cursor);
                        skillSlash.syncFromInput(next, cursor);
                    }}
                    onKeyDown={(e) => {
                        if (skillSlash.handleKeyDown(e)) return;
                        handleChatInputKeyDown(e);
                    }}
                    onClick={(e) => {
                        skillSlash.syncFromInput(e.currentTarget.value, e.currentTarget.selectionStart ?? e.currentTarget.value.length);
                    }}
                    onKeyUp={(e) => {
                        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') {
                            skillSlash.syncFromInput(e.currentTarget.value, e.currentTarget.selectionStart ?? e.currentTarget.value.length);
                        }
                    }}
                    onCompositionStart={handleCompositionStart}
                    onCompositionEnd={handleCompositionEnd}
                    onPaste={handleChatInputPaste}
                    placeholder={
                        chatQuotedMessage
                            ? tUi("针对引用内容提问…")
                            : chatPanelMode === 'agent'
                              ? tUi("描述创意或需求，/ 使用技能，@ 引用参考")
                              : chatPanelMode === 'local-skill'
                                ? currentSession?.localSkillRootPath
                                    ? tUi("说要做什么，或粘贴本机路径。")
                                    : tUi("请先在上方工作区列表选择写入目录")
                                : tUi("描述创意或需求，@ 引用参考")
                    }
                    className="chat-scroll-minimal"
                    style={{ height: Math.max(CHAT_TEXTAREA_MIN_HEIGHT, inputHeight) }}
                />
                </div>
                {codexSelected ? (
                    <div className="px-3 pb-1 text-[10px] text-zinc-500" title={tUi("对话自动保存上下文；编辑或删除历史后按当前记录重新建立上下文。缓存命中数显示在回复中。")}>
                        {codexCatalog.error || (codexCatalog.catalog
                            ? (!codexCatalog.catalog.connected ? tUi("请先在 Codex 客户端登录账号")
                                : !codexModel ? tUi("当前 Codex 版本未提供此模型，请更新 Codex")
                                : tUi("{0} 已连接 · 上下文自动延续", codexCatalog.catalog.authMode === 'chatgpt' ? 'ChatGPT' : 'Codex'))
                            : tUi("正在连接 Codex…"))}
                        {isTauriEnvironment() && <button type="button" className="ml-2 hover:text-zinc-300"
                            title={tUi("打开本对话的上下文目录：会话记录、附件引用与续聊标识。服务端缓存命中由 Codex 决定。")}
                            onClick={() => { void openChatContextDirectory(currentChatId).catch((error) => alert(tUi(String(error.message || error)))); }}>
                            {tUi("本地上下文 ↗")}</button>}
                    </div>
                ) : null}
                <div className={`sketch-chat-toolbar ${isDark ? 'sketch-chat-toolbar-dark' : ''}`}>
                    <div className="sketch-chat-toolbar-left rh-scroll-minimal">
                    <label
                        className="sketch-chat-toolbar-icon-btn sketch-chat-toolbar-plus cursor-pointer"
                        title={tUi("添加附件（图片/视频/文本/表格文档，最多{0}个）", CHAT_MAX_ATTACHMENTS)}
                    >
                        <Plus size={14} />
                        <input
                            type="file"
                            accept={CHAT_FILE_ACCEPT}
                            multiple
                            className="hidden"
                            onChange={(e) => {
                                const input = e.target;
                                const files = Array.from(input.files || []);
                                const remainingSlots = CHAT_MAX_ATTACHMENTS - chatFiles.length;

                                if (files.length > remainingSlots) {
                                    alert(
                                        tUi("最多只能上传{0}个文件，当前已有{1}个，还可以上传{2}个", CHAT_MAX_ATTACHMENTS, chatFiles.length, remainingSlots),
                                    );
                                    input.value = '';
                                    return;
                                }

                                void appendChatAttachmentFiles(files, chatFiles.length, onSetChatFiles).finally(() => {
                                    input.value = '';
                                });
                            }}
                        />
                    </label>
                    {isPrefsPanelMode && chatAgentGenPrefs && onSetChatAgentGenPrefs ? (
                        <ChatAgentGenPrefsPopover
                            prefs={chatAgentGenPrefs}
                            onChange={onSetChatAgentGenPrefs}
                            imageConfigs={imageGenConfigs as import('../../config/api.types').ApiConfig[]}
                            videoConfigs={videoGenConfigs as import('../../config/api.types').ApiConfig[]}
                            isDark={isDark}
                            chatPanelMode={chatPanelMode}
                            localSkillRootPath={currentSession?.localSkillRootPath}
                            onPickLocalSkillRoot={onBindLocalSkillRoot}
                            onCreateSkillFromChat={onCreateSkillFromChat}
                            createSkillDisabledReason={createSkillDisabledReason}
                            onOpenChange={(open) => {
                                if (open) setChatHeaderDropdownActive(null);
                            }}
                            className="shrink-0"
                            iconOnly
                        />
                    ) : null}
                    <ChatComposerMorePopover
                        isDark={isDark}
                        onOpenChange={(open) => {
                            if (open) setChatHeaderDropdownActive(null);
                        }}
                        showWebSearch={!officialMimoSelected && !getCustomModelConfig(currentChatModelConfig?.id || chatModel)?.nativeChat && canCurrentModelUseWebSearch && Boolean(onSetChatWebSearchEnabled)}
                        webSearchEnabled={chatWebSearchEnabled}
                        onSetWebSearch={onSetChatWebSearchEnabled}
                        webSearchTitle={
                            isOpenRouterModel(chatModel) ? 'OpenRouter 平台联网搜索；按平台计费' : codexSelected ? '开启后允许当前 Codex 模型实时检索网页；关闭后禁用联网搜索' : chatApiProtocol === 'responses'
                                ? '勾选后在 Responses 请求中附加联网工具（web_search）'
                                : '勾选后文本对话自动走 Responses API 联网搜索'
                        }
                        showOss={!accountSelected && showChatOssToggle && Boolean(onSetChatUseAliyunOss)}
                        ossEnabled={chatUseAliyunOss}
                        onSetOss={onSetChatUseAliyunOss}
                        ossLabel={getMediaHostingNodeToggleLabel(mediaHostingProvider)}
                        ossTitle={getMediaHostingNodeToggleTitle(mediaHostingProvider)}
                        showOssImageBase64={!accountSelected && Boolean(onSetChatOssImageBase64)}
                        ossImageBase64={chatOssImageBase64}
                        onSetOssImageBase64={onSetChatOssImageBase64}
                        apiProtocol={chatApiProtocol}
                        onSetApiProtocol={accountSelected || isOpenRouterModel(chatModel) || getCustomModelConfig(currentChatModelConfig?.id || chatModel)?.nativeChat ? undefined : onSetChatApiProtocol}
                        protocolOptions={CHAT_API_PROTOCOL_OPTIONS}
                        showHistory={!isLocalSkillPanelMode && !codexSelected && !officialPrefixSelected}
                        historyCount={historyMessageCount}
                        onSetHistory={onSetHistoryMessageCount}
                        historyOptions={CHAT_HISTORY_MESSAGE_OPTIONS}
                        showPlatformGroup={showChatPlatformGroupPicker && Boolean(onSetChatPlatformGroup)}
                        platformGroup={chatPlatformGroup}
                        onSetPlatformGroup={onSetChatPlatformGroup}
                        platformNodeId={isLocalSkillPanelMode ? 'chat-panel-local-skill' : 'chat-panel'}
                        platformModelName={currentChatModelConfig?.modelName || chatModel}
                        platformModelId={chatModel}
                        persistPlatformSettings={!isLocalSkillPanelMode}
                        showPermission={isLocalSkillPanelMode && Boolean(onSetLocalSkillPermission)}
                        permission={localSkillPermission}
                        onSetPermission={onSetLocalSkillPermission}
                        permissionWorkspaceLabel={
                            currentSession?.localSkillRootPath
                                ? localSkillWorkspaceName(currentSession.localSkillRootPath)
                                : undefined
                        }
                        permissionSkillId={agentWorkspaceSourceId(currentSession?.localSkillRootPath)}
                    />
                    </div>
                    <div className="sketch-chat-toolbar-right">
                    {officialPrefixSelected ? (
                        <DeepSeekContextRing
                            usage={currentSession?.officialContextUsage}
                            isDark={isDark}
                            emptyTitle={officialMimoSelected ? '官方 MiMo 全量回读 · 上下文 1M' : undefined}
                        />
                    ) : null}
                    <ChatModelDropdown
                        scopeId="chat-panel"
                        dropdownType="chat-panel-model"
                        value={chatModel}
                        models={chatModels}
                        scrollToSelected={false}
                        isDark={isDark}
                        activeDropdown={chatHeaderDropdownActive}
                        setActiveDropdown={setChatHeaderDropdownActive}
                        onSelect={onSetChatModel}
                        disabled={officialPrefixModelLocked}
                        buttonTitle={
                            officialPrefixModelLocked
                                ? officialMimoSelected
                                    ? '官方 MiMo 已开始对话，不能中途换模型，以免打断上下文缓存'
                                    : '官方 DeepSeek 已开始对话，不能中途换模型，以免打断上下文缓存'
                                : undefined
                        }
                        menuPlacement="above"
                        menuAlign="end"
                        showChannelBar
                        menuMaxHeight={360}
                        buttonVariant="transparent"
                        menuClassName="sketch-chat-popover"
                        className="sketch-chat-model-picker !flex-none shrink-0 min-w-0 max-w-[11rem]"
                        effort={onSetChatReasoningEffort && (codexSelected || supportsReasoningEffortForModel(chatModel, currentChatModelConfig?.modelName)) ? {
                            value: codexSelected ? chatReasoningEffort : normalizeReasoningEffortForModel(chatModel, chatReasoningEffort, currentChatModelConfig?.modelName),
                            options: codexSelected ? codexOptions : getReasoningEffortOptionsForModel(chatModel, currentChatModelConfig?.modelName),
                            onSelect: onSetChatReasoningEffort,
                            unavailableMessage: codexSelected ? (codexCatalog.loading ? '正在读取 Codex 思考档位…' : codexCatalog.error || '当前 Codex 未提供此模型的思考档位，请检测 Chat 连接') : undefined,
                            onRetry: codexSelected ? codexCatalog.refresh : undefined,
                        } : undefined}
                    />
                    {showGeminiFormat ? (
                        <GeminiApiFormatDropdown
                            nodeId="chat-panel"
                            dropdownType="chat-panel-gemini-format"
                            value={chatGeminiApiFormat}
                            isDark={isDark}
                            activeDropdown={chatHeaderDropdownActive}
                            setActiveDropdown={setChatHeaderDropdownActive}
                            onSelect={onSetChatGeminiApiFormat!}
                            menuPlacement="above"
                            buttonVariant="bare"
                            buttonClassName="shrink-0 text-xs"
                            menuClassName="sketch-chat-popover w-44"
                        />
                    ) : null}
                    {showMimoVideoSend ? (
                        <MimoOfficialVideoSendDropdown
                            nodeId="chat-panel"
                            dropdownType="chat-panel-mimo-video-send"
                            value={mimoVideoSendMode}
                            isDark={isDark}
                            activeDropdown={chatHeaderDropdownActive}
                            setActiveDropdown={setChatHeaderDropdownActive}
                            onSelect={setMimoVideoSendMode}
                            menuPlacement="above"
                            menuAlign="end"
                            buttonVariant="bare"
                            buttonClassName="shrink-0 text-xs"
                            menuClassName="sketch-chat-popover"
                        />
                    ) : null}
                    <PromptEnhanceControl
                        kind="chat"
                        value={chatInput}
                        onChange={(next) => handleChatInputChange(next, next.length)}
                        isDark={isDark}
                        scopeId="chat-panel"
                        mediaCount={chatFiles.length}
                        disabled={isChatSending}
                        variant="icon"
                        fallbackModelId={accountSelected ? undefined : chatModel}
                        reasoningEffort={chatReasoningEffort}
                    />
                    <button
                        onClick={() => {
                            if (isChatSending && onCancelChatSend) {
                                onCancelChatSend();
                                return;
                            }
                            const messageToSend = chatInput;
                            if (isLocalSkillPanelMode && !currentSession?.localSkillRootPath) {
                                if (onBindLocalSkillRoot) onBindLocalSkillRoot();
                                else alert(tUi("请先选择本地 Skill 目录"));
                                return;
                            }
                            if (messageToSend.trim() || chatFiles.length > 0) {
                                onSendChatMessage(messageToSend);
                            }
                        }}
                        className={`sketch-chat-send ${isDark ? 'sketch-chat-send-dark' : ''} ${
                            (chatInput.trim() || chatFiles.length > 0) && !isChatSending
                                ? 'sketch-chat-send--active'
                                : isChatSending && onCancelChatSend
                                  ? 'sketch-chat-send--active'
                                  : ''
                        }`}
                        disabled={
                            isChatSending
                                ? !onCancelChatSend
                                : !chatInput.trim() && chatFiles.length === 0
                        }
                        title={isChatSending ? tUi("停止发送") : tUi("发送")}
                    >
                        {isChatSending ? (
                            <Square size={14} strokeWidth={0} fill="currentColor" />
                        ) : (
                            <ArrowUp size={16} strokeWidth={2} />
                        )}
                    </button>
                    </div>
                </div>
                </div>
            </div>
            </div>
            {skillSlash.open && typeof document !== 'undefined'
                ? createPortal(
                    <ChatComposerSkillSlashMenu
                        skills={skillSlash.matched}
                        query={skillSlash.query}
                        activeIndex={skillSlash.activeIndex}
                        isDark={isDark}
                        position={skillSlash.position}
                        menuRef={skillSlash.menuRef}
                        onHover={skillSlash.setActiveIndex}
                        onSelect={skillSlash.selectSkill}
                    />,
                    document.body,
                )
                : null}
            {showAssetAtDropdown && typeof document !== 'undefined'
                ? createPortal(
                    <GenPromptAtMentionDropdown
                        isDark={isDark}
                        position={assetDropdownPos}
                        searchQuery={atMentionSearchQuery}
                        onSearchQueryChange={setAtMentionSearchQuery}
                        connectedNodes={[]}
                        onSelectConnectedSlot={() => undefined}
                        folderCategories={atMentionFolderCategories}
                        assetItems={assetAtMentionItems}
                        categoryView={assetCategoryView}
                        onCategoryViewChange={setAssetCategoryView}
                        onSelectAsset={handleSelectAssetFromDropdown}
                        activeNavIndex={assetAtActiveIndex}
                        dropdownRef={assetAtDropdownRef}
                        onPointerDownCapture={(e) => {
                            e.stopPropagation();
                            const target = e.target as HTMLElement | null;
                            if (!target?.closest('input')) e.preventDefault();
                        }}
                        onMouseDown={(e) => {
                            e.stopPropagation();
                            const target = e.target as HTMLElement | null;
                            if (!target?.closest('input')) e.preventDefault();
                        }}
                    />,
                    document.body,
                )
                : null}
            {selectionQuoteUi ? (
                <ChatSelectionQuoteBar
                    ui={selectionQuoteUi}
                    isDark={isDark}
                    onQuote={handleQuoteSelectionText}
                />
            ) : null}
            {typeof document !== 'undefined' && messageContextMenu.open && !isLocalSkillPanelMode
                ? createPortal(
                    <div
                        ref={messageContextMenuRef}
                        data-chat-message-menu
                        className={`sketch-menu sketch-menu--portal-fixed min-w-[190px] sketch-menu-enter ${isDark ? 'sketch-menu-dark' : ''}`}
                        style={{
                            left: messageMenuDisplayPos.x,
                            top: messageMenuDisplayPos.y,
                            visibility:
                                messageMenuDisplayPos.x === 0 && messageMenuDisplayPos.y === 0
                                    ? 'hidden'
                                    : 'visible',
                        }}
                        onClick={(e) => e.stopPropagation()}
                        onMouseDown={(e) => e.stopPropagation()}
                        onContextMenu={(e) => e.preventDefault()}
                    >
                        <button
                            type="button"
                            onClick={quoteTargetMessage}
                            className="sketch-menu-item"
                        >
                            {tUi("引用此条")}</button>
                        <button
                            type="button"
                            onClick={toggleTargetSelection}
                            className="sketch-menu-item"
                        >
                            {messageContextMenu.targetMessageId && selectedMessageIds.includes(messageContextMenu.targetMessageId) ? tUi("取消选中此条") : tUi("选中此条")}
                        </button>
                        <button
                            type="button"
                            onClick={saveSelectedMessagesAsSkill}
                            disabled={selectedCount === 0}
                            className={`sketch-menu-item ${selectedCount === 0 ? 'opacity-40 cursor-not-allowed' : ''}`}
                        >
                            {tUi("保存已选消息为 Skill（")}{selectedCount}）
                        </button>
                        <button
                            type="button"
                            onClick={() => deleteSelectedMessages()}
                            disabled={selectedCount === 0}
                            className={`sketch-menu-item ${selectedCount === 0 ? 'opacity-40 cursor-not-allowed' : ''}`}
                            title={tUi("删除选中的消息（仅影响当前会话）")}
                        >
                            {tUi("删除选中消息（")}{selectedCount}）
                        </button>
                        <button
                            type="button"
                            onClick={clearSelectedMessages}
                            disabled={selectedCount === 0}
                            className={`sketch-menu-item ${selectedCount === 0 ? 'opacity-40 cursor-not-allowed' : ''}`}
                        >
                            {tUi("清空选择")}</button>
                    </div>,
                    document.body,
                ) : null}
            {skillSavePrompt && (
                <div
                    className="fixed inset-0 z-[300] flex items-center justify-center bg-black/50 p-4"
                    onClick={() => setSkillSavePrompt(null)}
                >
                    <div
                        className={`w-full max-w-md rounded-xl border shadow-2xl p-5 ${
                            isDark ? 'bg-[#18181b] border-zinc-700' : 'bg-white border-zinc-200'
                        }`}
                        onClick={(e) => e.stopPropagation()}
                        onMouseDown={(e) => e.stopPropagation()}
                    >
                        <h3 className={`text-sm font-semibold mb-3 ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}>
                            {skillSavePrompt.title}
                        </h3>
                        <input
                            ref={skillSaveInputRef}
                            type="text"
                            value={skillSaveNameDraft}
                            onChange={(e) => setSkillSaveNameDraft(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    confirmSkillSavePrompt();
                                } else if (e.key === 'Escape') {
                                    e.preventDefault();
                                    setSkillSavePrompt(null);
                                }
                            }}
                            className={`w-full px-3 py-2 rounded-lg border text-sm outline-none ${
                                isDark
                                    ? 'bg-zinc-900 border-zinc-700 text-zinc-100 focus:border-amber-500'
                                    : 'bg-zinc-50 border-zinc-300 text-zinc-900 focus:border-amber-500'
                            }`}
                            placeholder={tUi("Skill 名称")}
                        />
                        <div className="mt-4 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setSkillSavePrompt(null)}
                                className={`px-3 py-1.5 text-xs rounded-lg border transition-colors ${
                                    isDark
                                        ? 'border-zinc-600 text-zinc-300 hover:bg-zinc-800'
                                        : 'border-zinc-300 text-zinc-600 hover:bg-zinc-100'
                                }`}
                            >
                                {tUi("取消")}</button>
                            <button
                                type="button"
                                onClick={confirmSkillSavePrompt}
                                className="px-3 py-1.5 text-xs rounded-lg bg-amber-600 text-white hover:bg-amber-500 transition-colors"
                            >
                                {tUi("保存")}</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default memo(ChatPanel);
