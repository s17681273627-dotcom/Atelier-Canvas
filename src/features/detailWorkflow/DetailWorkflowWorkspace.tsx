import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { createPortal } from 'react-dom';
import {
    ArrowDown,
    ArrowLeft,
    ArrowRight,
    ArrowUp,
    Check,
    ChevronDown,
    Copy,
    Download,
    FileSpreadsheet,
    FolderOpen,
    ImagePlus,
    Layers,
    Loader2,
    Maximize2,
    Pause,
    Pencil,
    Play,
    Plus,
    RefreshCw,
    Save,
    Send,
    ShieldAlert,
    Sparkles,
    Trash2,
    Upload,
    Wand2,
    X,
} from 'lucide-react';
import type { ApiConfig } from '../../config/api.types';
import type { CanvasNode, HistoryItem } from '../../types';
import type { EditImageRunner } from '../../app/generation/editImage/editImageExecution';
import type { InteriorMedia } from '../interiorDesign/interiorDesign';
import { apiConfigManager } from '../../config';
import { ChatModelDropdown, type ChatModelDropdownActive } from '../../components/UI/ChatModelDropdown';
import { PlatformGroupPicker } from '../../components/UI/PlatformGroupPicker';
import { StudioGenerationMedia, studioHistoryImageEntry, studioMediaPreview } from '../../app/studioShell/StudioGenerationMedia';
import { studioGenerationOptions } from '../../app/studioShell/studioGeneration';
import { motionCanvasAssets, motionHistoryAsset, readMotionAssetFile, type MotionAsset } from '../../app/studioShell/studioMotionAssets';
import { setStudioBusy } from '../../app/studioShell/studioActivity';
import { useStudioContentTheme } from '../../app/studioShell/studioContentTheme';
import { LightboxHost, preloadLightbox } from '../../app/LightboxHost';
import { buildEditImageConfigList } from '../../utils/paintToolModelIds';
import { withToolVisionChatModels } from '../../utils/toolVisionModels';
import { useOpenRouterSendPlatform } from '../../hooks/usePlatformGroupTokens';
import { PLATFORM_GROUP_AUTO, shouldShowGatewayKeyPicker } from '../../utils/platformGroupTokens';
import { CACHE_DIRECTORY_READY_EVENT } from '../../utils/nodeCustomization';
import { isStorageTransactionActive } from '../../utils/cacheStorageGuard';
import { registerCacheDirectorySaver } from '../../utils/cacheDirectorySwitch';
import { filterDeletedHistoryItems, loadAllHistoryPages } from '../../utils/historyPersistence';
import { filterHistoryByCurrentStorageMode } from '../../utils/globalOssMaterial';
import { sanitizeGenerationApiErrorMessage } from '../../utils/apiGenerationErrorMessage';
import { removeToast, toastError, toastLoading, toastSuccess } from '../../utils/toastStore';
import { isTauriEnvironment } from '../../utils/tauriProxy';
import { importInteriorImage, interiorMediaUrl } from '../interiorDesign/interiorDesignRuntime';
import { buildDeterministicFallbackPrompt, suggestHeuristicCardIds } from './detailWorkflowPrompts';
import {
    analyzeRefCardsWithAi,
    buildCanvasSendHistoryItems,
    downloadDetailProjectZip,
    generateBatchInitialPromptsWithAi,
    resolveDetailWorkflowConfigUrl,
    resolveEffectiveScreenChannel,
    resolveHistoryItemImageUrl,
    rewriteScreenPromptWithAi,
    runDetailWorkflowQueue,
    runStage1AuditWithAi,
} from './detailWorkflowRuntime';
import {
    DETAIL_CONCURRENCY_OPTIONS,
    DETAIL_SCREEN_RATIOS,
    DETAIL_SOURCE_LABEL,
    STYLE_PRESET_META,
    activateProjectStage,
    addPromptVersion,
    buildPromptsMarkdownExport,
    createDetailWorkflowProject,
    createScreenItem,
    duplicateDetailWorkflowProject,
    getActivePromptVersion,
    loadDetailWorkflowState,
    moveScreenCardStep,
    moveScreenOrder,
    parseDetailWorkflowState,
    reorderScreenCard,
    resolveCardIndicesToIds,
    resolveScreenCards,
    sanitizeCardTitle,
    saveDetailWorkflowState,
    switchPromptVersion,
    toggleScreenCard,
    updateActivePromptText,
} from './detailWorkflowStore';
import { parseDetailWorkbookFile } from './detailWorkflowXlsx';
import type {
    DetailConcurrency,
    DetailScreenItem,
    DetailScreenKind,
    DetailScreenRatio,
    DetailStylePreset,
    DetailWorkflowProject,
} from './detailWorkflowTypes';
import './detailWorkflow.css';

type Props = {
    active: boolean;
    host: HTMLElement | null;
    apiConfigs: ApiConfig[];
    runEditImage: EditImageRunner;
    history: HistoryItem[];
    setHistory: Dispatch<SetStateAction<HistoryItem[]>>;
    getCanvasNodes: () => CanvasNode[];
    onSendToCanvas?: (items: HistoryItem[]) => Promise<unknown>;
};

function MediaThumb({ media, alt }: { media: InteriorMedia; alt: string }) {
    const [url, setUrl] = useState('');
    useEffect(() => {
        let mounted = true;
        setUrl('');
        void interiorMediaUrl(media).then((next) => { if (mounted) setUrl(next); }).catch(() => {});
        return () => { mounted = false; };
    }, [media]);
    return url ? <img src={url} alt={alt} loading="lazy" /> : <span className="dw-muted">图片</span>;
}

export default function DetailWorkflowWorkspace({
    active,
    host,
    apiConfigs,
    runEditImage,
    history,
    setHistory,
    getCanvasNodes,
    onSendToCanvas,
}: Props) {
    useOpenRouterSendPlatform();
    const { isDark } = useStudioContentTheme();

    const [storeState, setStoreState] = useState(loadDetailWorkflowState);
    const stateRef = useRef(storeState);
    stateRef.current = storeState;

    const activeProject = useMemo(
        () => storeState.projects.find((p) => p.id === storeState.activeProjectId) ?? storeState.projects[0],
        [storeState],
    );
    const [activeStage, setActiveStage] = useState<DetailScreenKind>('detail');
    const [selectedScreenId, setSelectedScreenId] = useState<string>(() => activeProject.screens[0]?.id ?? '');
    const [projectMenuOpen, setProjectMenuOpen] = useState(false);
    const [renamingProject, setRenamingProject] = useState(false);
    const [renameDraft, setRenameDraft] = useState('');
    const [justSaved, setJustSaved] = useState(false);
    const [confirmAction, setConfirmAction] = useState<null | 'batch-prompts' | 'batch-render'>(null);
    const [cardsDrawerOpen, setCardsDrawerOpen] = useState(false);
    const [showCompRefs, setShowCompRefs] = useState(false);
    const [activeDropdown, setActiveDropdown] = useState<ChatModelDropdownActive>(null);
    const [rewriteNote, setRewriteNote] = useState('');
    const [busyLabel, setBusyLabel] = useState('');
    const [queueRunning, setQueueRunning] = useState(false);
    const [notice, setNotice] = useState('');
    const [noticeKind, setNoticeKind] = useState<'info' | 'warn'>('info');
    const [olderHistory, setOlderHistory] = useState<HistoryItem[]>([]);
    const [revision, setRevision] = useState(0);
    const [selectedHistoryIdByScreen, setSelectedHistoryIdByScreen] = useState<Record<string, string>>({});
    const [preview, setPreview] = useState<ReturnType<typeof studioMediaPreview> | null>(null);
    const [pickerTarget, setPickerTarget] = useState<null | 'card' | 'extra'>(null);
    const [pickerTab, setPickerTab] = useState<'canvas' | 'history'>('canvas');
    const [draggingCardId, setDraggingCardId] = useState<string | null>(null);

    const cardInputRef = useRef<HTMLInputElement>(null);
    const extraInputRef = useRef<HTMLInputElement>(null);
    const xlsxInputRef = useRef<HTMLInputElement>(null);
    const jsonInputRef = useRef<HTMLInputElement>(null);
    const pickerDialogRef = useRef<HTMLDialogElement>(null);
    const stageImageBtnRef = useRef<HTMLButtonElement>(null);
    const renameInputRef = useRef<HTMLInputElement>(null);
    const savedTimerRef = useRef<number | null>(null);
    const stopQueueRef = useRef(false);
    const ownerRef = useRef(`detail-workflow-${crypto.randomUUID()}`);

    const tauriEnv = isTauriEnvironment();

    // 100% 保留用户所有已启用的生图/改图渠道（不做白名单裁剪）。
    const imageModels = useMemo(
        () => buildEditImageConfigList(apiConfigs.filter((item) => item.enabled !== false)),
        [apiConfigs, revision],
    );
    const chatModels = useMemo(
        () => withToolVisionChatModels(
            apiConfigManager.getConfigsByType('Chat').filter((item) => item.enabled !== false),
            [activeProject.chatModelId],
        ),
        [revision, activeProject.chatModelId],
    );

    const globalModel = imageModels.find((item) => item.id === activeProject.globalModelId)
        || (!activeProject.globalModelId ? imageModels.find((item) => item.id === 'nano-banana-2') || imageModels[0] : undefined);
    const globalResOptions = globalModel ? studioGenerationOptions(globalModel).resolutions : ['1K', '2K', '4K'];
    const globalChatModel = chatModels.find((item) => item.id === activeProject.chatModelId)
        || (!activeProject.chatModelId ? chatModels.find((item) => item.chatCapabilities?.images === true) || chatModels[0] : undefined);

    const allHistory = useMemo(
        () => filterHistoryByCurrentStorageMode(
            filterDeletedHistoryItems([...new Map([...olderHistory, ...history].map((item) => [item.id, item])).values()]),
        ).filter((item) => item.type === 'image'),
        [olderHistory, history],
    );
    const historyById = useMemo(() => new Map(allHistory.map((item) => [item.id, item])), [allHistory]);

    const mainEnabled = Boolean(activeProject.enabledStages?.main || activeProject.screens.some((s) => s.kind === 'main'));
    const skuEnabled = Boolean(activeProject.enabledStages?.sku || activeProject.screens.some((s) => s.kind === 'sku'));

    const stageScreens = useMemo(
        () => activeProject.screens.filter((s) => s.kind === activeStage),
        [activeProject.screens, activeStage],
    );
    const detailCount = useMemo(() => activeProject.screens.filter((s) => s.kind === 'detail').length, [activeProject.screens]);
    const mainCount = useMemo(() => activeProject.screens.filter((s) => s.kind === 'main').length, [activeProject.screens]);
    const skuCount = useMemo(() => activeProject.screens.filter((s) => s.kind === 'sku').length, [activeProject.screens]);

    const activeScreen = useMemo(
        () => stageScreens.find((s) => s.id === selectedScreenId) ?? stageScreens[0] ?? activeProject.screens[0],
        [stageScreens, selectedScreenId, activeProject.screens],
    );
    const activeVersion = activeScreen ? getActivePromptVersion(activeScreen) : undefined;
    const screenCards = activeScreen ? resolveScreenCards(activeProject, activeScreen) : [];
    const screenChannel = activeScreen
        ? resolveEffectiveScreenChannel(activeProject, activeScreen, imageModels)
        : { model: globalModel, platformGroup: activeProject.globalPlatformGroup, resolution: activeProject.globalResolution, overridden: false };

    const screenHistoryItems = useMemo(() => {
        if (!activeScreen) return [];
        const ids = new Set(activeScreen.historyIds);
        return allHistory
            .filter((item) => ids.has(item.id) || (item.detailWorkflow?.projectId === activeProject.id && item.detailWorkflow.screenId === activeScreen.id))
            .sort((a, b) => (b.timestamp || b.startTime || 0) - (a.timestamp || a.startTime || 0));
    }, [allHistory, activeProject.id, activeScreen]);

    const focusedHistoryItem = useMemo(() => {
        if (!activeScreen) return undefined;
        const explicitId = selectedHistoryIdByScreen[activeScreen.id];
        if (explicitId && historyById.has(explicitId)) return historyById.get(explicitId);
        if (activeScreen.approvedHistoryId && historyById.has(activeScreen.approvedHistoryId)) {
            return historyById.get(activeScreen.approvedHistoryId);
        }
        return screenHistoryItems.find((item) => item.status === 'completed') ?? screenHistoryItems[0];
    }, [activeScreen, selectedHistoryIdByScreen, historyById, screenHistoryItems]);

    const notify = (msg: string, kind: 'info' | 'warn' = 'info') => {
        setNotice(msg);
        setNoticeKind(kind);
    };

    const persistNow = () => {
        try {
            saveDetailWorkflowState(stateRef.current);
            return true;
        } catch {
            notify('详情页大师草稿保存失败，请检查本地存储空间。', 'warn');
            return false;
        }
    };

    const handleManualSave = () => {
        if (!persistNow()) return;
        toastSuccess(`项目「${activeProject.name}」已保存`);
        setJustSaved(true);
        if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
        savedTimerRef.current = window.setTimeout(() => {
            setJustSaved(false);
            savedTimerRef.current = null;
        }, 1800);
    };

    const startInlineRename = () => {
        setRenameDraft(activeProject.name);
        setRenamingProject(true);
        setProjectMenuOpen(false);
    };

    const commitInlineRename = () => {
        const trimmed = renameDraft.trim();
        setRenamingProject(false);
        if (trimmed && trimmed !== activeProject.name) {
            patchProject(activeProject.id, (p) => ({ ...p, name: trimmed }));
            toastSuccess(`已重命名为「${trimmed}」`);
        }
    };

    useEffect(() => () => {
        if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    }, []);

    useEffect(() => {
        if (renamingProject) {
            renameInputRef.current?.focus();
            renameInputRef.current?.select();
        }
    }, [renamingProject]);

    useEffect(() => {
        if (!confirmAction) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setConfirmAction(null);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [confirmAction]);

    useEffect(() => {
        persistNow();
    }, [storeState]);

    useEffect(() => registerCacheDirectorySaver(async () => {
        if (queueRunning) throw new Error('详情页大师正在批量出图，请先暂停再切换存储位置。');
        persistNow();
    }), [queueRunning]);

    useEffect(() => {
        const refresh = () => setRevision((v) => v + 1);
        const unsubscribe = apiConfigManager.subscribe(refresh);
        const onCacheReady = () => {
            setStoreState(loadDetailWorkflowState());
            setOlderHistory([]);
            refresh();
        };
        window.addEventListener(CACHE_DIRECTORY_READY_EVENT, onCacheReady);
        return () => {
            unsubscribe();
            window.removeEventListener(CACHE_DIRECTORY_READY_EVENT, onCacheReady);
        };
    }, []);

    useEffect(() => {
        if (!active || !host) {
            setActiveDropdown(null);
            setPreview(null);
            setPickerTarget(null);
            setProjectMenuOpen(false);
            return;
        }
        let mounted = true;
        void loadAllHistoryPages({ mediaType: 'image' })
            .then((page) => { if (mounted) setOlderHistory(page.items); })
            .catch(() => {});
        return () => { mounted = false; };
    }, [active, host, revision]);

    useEffect(() => {
        if (stageScreens.length > 0 && !stageScreens.some((s) => s.id === selectedScreenId)) {
            setSelectedScreenId(stageScreens[0].id);
        }
    }, [stageScreens, selectedScreenId]);

    useEffect(() => {
        if (pickerTarget && active) pickerDialogRef.current?.showModal();
        else pickerDialogRef.current?.close();
    }, [pickerTarget, active]);

    const patchProject = (projectId: string, updater: (prev: DetailWorkflowProject) => DetailWorkflowProject) => {
        setStoreState((prev) => ({
            ...prev,
            projects: prev.projects.map((p) => (p.id === projectId ? { ...updater(p), updatedAt: Date.now() } : p)),
        }));
    };

    const patchScreen = (projectId: string, screenId: string, updater: (prev: DetailScreenItem) => DetailScreenItem) => {
        patchProject(projectId, (project) => ({
            ...project,
            screens: project.screens.map((s) => (s.id === screenId ? updater(s) : s)),
        }));
    };

    const publishHistoryRows = (rows: HistoryItem[]) => {
        setHistory((previous) => {
            const byId = new Map(previous.map((item) => [item.id, item]));
            for (const row of rows) byId.set(row.id, { ...byId.get(row.id), ...row });
            return [...byId.values()].sort((a, b) => (b.timestamp || b.startTime || 0) - (a.timestamp || a.startTime || 0));
        });
    };

    const canvasPickerAssets = useMemo(() => (pickerTarget && pickerTab === 'canvas' ? motionCanvasAssets(getCanvasNodes(), 'image') : []), [pickerTarget, pickerTab, getCanvasNodes]);
    const historyPickerAssets = useMemo(() => (pickerTarget && pickerTab === 'history' ? allHistory.slice(0, 60).map(motionHistoryAsset) : []), [pickerTarget, pickerTab, allHistory]);

    const handleStageTabClick = (stage: DetailScreenKind) => {
        if (stage === 'detail') {
            setActiveStage('detail');
            return;
        }
        const alreadyEnabled = stage === 'main' ? mainEnabled : skuEnabled;
        if (alreadyEnabled) {
            setActiveStage(stage);
            return;
        }
        const nextProject = activateProjectStage(activeProject, stage);
        patchProject(activeProject.id, () => nextProject);
        const firstAdded = nextProject.screens.find((s) => s.kind === stage);
        setActiveStage(stage);
        if (firstAdded) setSelectedScreenId(firstAdded.id);
        notify(
            stage === 'main'
                ? `已按需扩展 ${nextProject.screens.filter((s) => s.kind === 'main').length} 张主图，继承当前设定卡与视觉风格。`
                : `已按需扩展 ${nextProject.screens.filter((s) => s.kind === 'sku').length} 张 SKU 规格图，继承当前设定卡与视觉风格。`,
        );
    };

    const handleNewProject = () => {
        const next = createDetailWorkflowProject({
            name: `详情页项目 ${storeState.projects.length + 1}`,
            template: 'home-appliance',
            globalModelId: globalModel?.id || '',
            globalPlatformGroup: activeProject.globalPlatformGroup,
            globalResolution: activeProject.globalResolution,
            chatModelId: globalChatModel?.id || '',
            chatPlatformGroup: activeProject.chatPlatformGroup,
        });
        setStoreState((prev) => ({ activeProjectId: next.id, projects: [next, ...prev.projects] }));
        setActiveStage('detail');
        setSelectedScreenId(next.screens[0]?.id ?? '');
        setProjectMenuOpen(false);
        notify(`已新建项目「${next.name}」（首轮仅包含详情页正文屏）`);
    };

    const handleDuplicateProject = () => {
        const dup = duplicateDetailWorkflowProject(activeProject);
        setStoreState((prev) => ({ activeProjectId: dup.id, projects: [dup, ...prev.projects] }));
        setActiveStage('detail');
        setSelectedScreenId(dup.screens[0]?.id ?? '');
        setProjectMenuOpen(false);
        notify(`已复制为「${dup.name}」`);
    };

    const handleDeleteProject = () => {
        if (storeState.projects.length <= 1) {
            notify('至少保留 1 个详情页项目。', 'warn');
            return;
        }
        const rest = storeState.projects.filter((p) => p.id !== activeProject.id);
        setStoreState({ activeProjectId: rest[0].id, projects: rest });
        setActiveStage('detail');
        setSelectedScreenId(rest[0].screens[0]?.id ?? '');
        setProjectMenuOpen(false);
    };

    const handleExportJson = () => {
        const blob = new Blob([JSON.stringify(activeProject, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${activeProject.name.replace(/[<>:"/\\|?*]/g, '-')}.detail-workflow.json`;
        link.click();
        URL.revokeObjectURL(url);
        setProjectMenuOpen(false);
    };

    const handleImportJson = async (file: File) => {
        try {
            const raw = JSON.parse(await file.text());
            const parsed = parseDetailWorkflowState({ activeProjectId: raw.id, projects: [raw] });
            const imported = parsed.projects[0];
            setStoreState((prev) => ({ activeProjectId: imported.id, projects: [imported, ...prev.projects] }));
            setActiveStage('detail');
            setSelectedScreenId(imported.screens[0]?.id ?? '');
            setProjectMenuOpen(false);
            notify(`已导入项目「${imported.name}」`);
        } catch {
            notify('导入 JSON 失败，请确认文件为详情页大师导出的项目文件。', 'warn');
        }
    };

    const handleExportPromptsMd = () => {
        const md = buildPromptsMarkdownExport(activeProject);
        const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${activeProject.name.replace(/[<>:"/\\|?*]/g, '-')}-提示词总案.md`;
        link.click();
        URL.revokeObjectURL(url);
        setProjectMenuOpen(false);
        toastSuccess('已导出全套提示词总案 (.md)');
    };

    const appendCardMedia = (media: InteriorMedia) => {
        const cardId = crypto.randomUUID();
        patchProject(activeProject.id, (p) => {
            const nextCard = {
                id: cardId,
                title: sanitizeCardTitle(media.name, p.cards.length + 1),
                anchorNote: '',
                media,
            };
            const nextCards = [...p.cards, nextCard];
            return {
                ...p,
                cards: nextCards,
                // 若是首张设定卡，默认先绑给空屏，多张卡之后交给 AI 一键写词按屏智能配卡。
                screens: p.screens.map((s) => (s.cardIds.length === 0 ? { ...s, cardIds: [cardId] } : s)),
            };
        });
    };

    const handleUploadCards = async (files: FileList | null) => {
        if (!files?.length) return;
        setBusyLabel('正在导入设定卡…');
        try {
            for (const file of Array.from(files)) {
                const media = await importInteriorImage(file);
                appendCardMedia(media);
            }
            setCardsDrawerOpen(true);
            notify(`已添加 ${files.length} 张设定卡（可点「AI 识别设定卡」自动命名与提取锁机锚点）`);
        } catch (error) {
            notify(sanitizeGenerationApiErrorMessage(error instanceof Error ? error.message : String(error)), 'warn');
        } finally {
            setBusyLabel('');
        }
    };

    const handleAnalyzeRefCards = async () => {
        if (!globalChatModel) {
            notify('请先在顶部选择一个支持看图的分析模型。', 'warn');
            return;
        }
        if (!activeProject.cards.length) {
            notify('请先上传至少 1 张设定卡。', 'warn');
            return;
        }
        setBusyLabel('正在调用视觉模型识别设定卡…');
        try {
            const res = await analyzeRefCardsWithAi(activeProject, globalChatModel);
            patchProject(activeProject.id, (p) => ({
                ...p,
                productAnchor: res.productAnchor || p.productAnchor,
                cards: p.cards.map((card, idx) => {
                    const hit = res.cards.find((c) => c.index === idx + 1);
                    return hit ? { ...card, title: hit.title, anchorNote: hit.anchorNote } : card;
                }),
            }));
            toastSuccess('已自动识别设定卡名称与真机锚点');
            notify('设定卡识别完成，点击「一键写全套词」时 AI 将按每屏内容自动分配多张设定卡。');
        } catch (error) {
            notify(sanitizeGenerationApiErrorMessage(error instanceof Error ? error.message : String(error)), 'warn');
        } finally {
            setBusyLabel('');
        }
    };

    const handleUploadExtraRefs = async (files: FileList | null) => {
        if (!files?.length || !activeScreen) return;
        setBusyLabel('正在挂载本屏补图…');
        try {
            const added: InteriorMedia[] = [];
            for (const file of Array.from(files)) added.push(await importInteriorImage(file));
            patchScreen(activeProject.id, activeScreen.id, (s) => ({ ...s, extraRefs: [...s.extraRefs, ...added] }));
            notify(`已为 ${activeScreen.code} 屏补挂 ${added.length} 张实拍图`);
        } catch (error) {
            notify(sanitizeGenerationApiErrorMessage(error instanceof Error ? error.message : String(error)), 'warn');
        } finally {
            setBusyLabel('');
        }
    };

    const handleSelectPickerAsset = async (asset: MotionAsset) => {
        setBusyLabel('正在读取素材原图…');
        try {
            const media = await importInteriorImage(await readMotionAssetFile(asset));
            if (pickerTarget === 'card') {
                appendCardMedia(media);
                setCardsDrawerOpen(true);
            } else if (pickerTarget === 'extra' && activeScreen) {
                patchScreen(activeProject.id, activeScreen.id, (s) => ({ ...s, extraRefs: [...s.extraRefs, media] }));
            }
            setPickerTarget(null);
        } catch (error) {
            notify(sanitizeGenerationApiErrorMessage(error instanceof Error ? error.message : String(error)), 'warn');
        } finally {
            setBusyLabel('');
        }
    };

    const handleImportXlsx = async (file: File | null) => {
        if (!file) return;
        setBusyLabel('正在解包 Excel 需求表…');
        try {
            const parsed = await parseDetailWorkbookFile(file, importInteriorImage);
            const allCardIds = activeProject.cards.map((c) => c.id);
            let candidateScreens = parsed.suggestedScreens;
            let auditSummary = `已从「${parsed.fileName}」提取 ${parsed.rows.length} 行文案与 ${parsed.extractedRefs.length} 张内嵌图（已隔离在参考区）。`;
            let productAnchor = activeProject.productAnchor;
            let physicsRedlines = activeProject.physicsRedlines;
            let recommendedStylePreset: DetailStylePreset | undefined;
            let styleSuggestion: string | undefined;

            if (globalChatModel && parsed.rawSheetDigest.trim()) {
                setBusyLabel('正在调用分析模型执行 5 项排雷与拆屏…');
                try {
                    const audit = await runStage1AuditWithAi(activeProject, parsed.rawSheetDigest, globalChatModel);
                    auditSummary = audit.auditSummary;
                    if (audit.productAnchor) productAnchor = audit.productAnchor;
                    if (audit.physicsRedlines) physicsRedlines = audit.physicsRedlines;
                    recommendedStylePreset = audit.recommendedStylePreset;
                    styleSuggestion = audit.styleSuggestion;
                    if (audit.screens.length) {
                        candidateScreens = audit.screens.map((draft) => createScreenItem(draft));
                    }
                } catch (error) {
                    parsed.warnings.push(`AI 排雷跳过（已保留本地拆屏）：${sanitizeGenerationApiErrorMessage(error instanceof Error ? error.message : String(error))}`);
                }
            }

            // 首轮规划严格只放入详情页正文屏；主图与 SKU 暂存，后续需要再点顶部按钮按需扩展。
            const detailScreens = candidateScreens
                .filter((s) => s.kind === 'detail')
                .map((s) => ({ ...s, cardIds: allCardIds.length ? suggestHeuristicCardIds({ ...activeProject, cards: activeProject.cards }, s) : [] }));
            const mainStaged = candidateScreens.filter((s) => s.kind === 'main');
            const skuStaged = candidateScreens.filter((s) => s.kind === 'sku');
            const shouldApplyStyle = Boolean(
                recommendedStylePreset
                && !(activeProject.stylePreset === 'custom' && activeProject.customStyleNote.trim()),
            );
            const styleNote = shouldApplyStyle && recommendedStylePreset
                ? `已自动匹配风格「${STYLE_PRESET_META[recommendedStylePreset].label}」。`
                : '';
            const stageNote = (mainStaged.length || skuStaged.length)
                ? `已将 ${mainStaged.length} 张主图、${skuStaged.length} 张 SKU 暂存，首轮仅规划详情页（后续可点顶部「+ 主图」「+ SKU」启用）。`
                : '';

            patchProject(activeProject.id, (p) => ({
                ...p,
                productAnchor,
                physicsRedlines,
                ...(shouldApplyStyle && recommendedStylePreset
                    ? {
                        stylePreset: recommendedStylePreset,
                        customStyleNote: recommendedStylePreset === 'custom' && styleSuggestion
                            ? styleSuggestion
                            : p.customStyleNote,
                    }
                    : {}),
                auditSummary,
                competitorRefs: [...p.competitorRefs, ...parsed.extractedRefs],
                screens: detailScreens.length ? detailScreens : p.screens,
                enabledStages: { main: false, sku: false },
                stagedMainScreens: mainStaged,
                stagedSkuScreens: skuStaged,
            }));
            setActiveStage('detail');
            if (detailScreens[0]) setSelectedScreenId(detailScreens[0].id);
            if (parsed.extractedRefs.length) {
                setCardsDrawerOpen(true);
                setShowCompRefs(true);
            }
            notify([auditSummary, styleNote, stageNote, ...parsed.warnings].filter(Boolean).join(' '), parsed.warnings.length ? 'warn' : 'info');
        } catch (error) {
            notify(sanitizeGenerationApiErrorMessage(error instanceof Error ? error.message : String(error)), 'warn');
        } finally {
            setBusyLabel('');
        }
    };

    const handlePromoteCompRefToCard = (compId: string) => {
        patchProject(activeProject.id, (p) => {
            const target = p.competitorRefs.find((r) => r.id === compId);
            if (!target) return p;
            const newCard = {
                id: crypto.randomUUID(),
                title: `设定卡${p.cards.length + 1}`,
                anchorNote: target.note,
                media: target.media,
            };
            return {
                ...p,
                competitorRefs: p.competitorRefs.filter((r) => r.id !== compId),
                cards: [...p.cards, newCard],
            };
        });
        notify('已将参考图移入设定卡垫图坞，建议点击「AI 识别设定卡」自动命名与提取锚点。');
    };

    const handleGenerateAllInitialPrompts = async () => {
        const missing = stageScreens.filter((s) => !getActivePromptVersion(s)?.prompt.trim());
        const targets = missing.length ? missing : stageScreens;
        if (!targets.length) return;

        if (!globalChatModel) {
            patchProject(activeProject.id, (p) => ({
                ...p,
                screens: p.screens.map((s) => {
                    if (!targets.some((t) => t.id === s.id)) return s;
                    const smartCardIds = suggestHeuristicCardIds(p, s);
                    const updated = { ...s, cardIds: smartCardIds };
                    return addPromptVersion(updated, {
                        prompt: buildDeterministicFallbackPrompt(p, updated),
                        source: 'initial',
                        changeSummary: '本地 7 段式初版模板',
                        mode: 'full',
                    });
                }),
            }));
            notify(`未配置分析模型，已用本地 7 段式模板生成 ${targets.length} 屏初版提示词并智能匹配设定卡。`);
            return;
        }

        setBusyLabel(`正在看设定卡并编写 ${targets.length} 屏初版提示词…`);
        setStudioBusy('canvas', ownerRef.current, true);
        try {
            const { succeeded, failedIds } = await generateBatchInitialPromptsWithAi({
                project: activeProject,
                screens: targets,
                chatConfig: globalChatModel,
                onProgress: (_done, _total, label) => setBusyLabel(label),
                onBatchResult: (map) => {
                    patchProject(activeProject.id, (p) => ({
                        ...p,
                        screens: p.screens.map((s) => {
                            const entry = map.get(s.id);
                            if (!entry) return s;
                            const nextCardIds = p.cards.length
                                ? resolveCardIndicesToIds(p.cards, entry.cardIndices, suggestHeuristicCardIds(p, s))
                                : s.cardIds;
                            return addPromptVersion({ ...s, cardIds: nextCardIds }, {
                                prompt: entry.prompt,
                                source: 'initial',
                                changeSummary: `AI 初版 · ${nextCardIds.length ? `绑 ${nextCardIds.length} 张卡` : '无卡'}`,
                                mode: 'full',
                            });
                        }),
                    }));
                },
            });
            if (failedIds.length > 0) {
                patchProject(activeProject.id, (p) => ({
                    ...p,
                    screens: p.screens.map((s) => {
                        if (!failedIds.includes(s.id)) return s;
                        const updated = { ...s, cardIds: suggestHeuristicCardIds(p, s) };
                        return addPromptVersion(updated, {
                            prompt: buildDeterministicFallbackPrompt(p, updated),
                            source: 'initial',
                            changeSummary: '兜底 7 段式模板（AI 失败）',
                            mode: 'full',
                        });
                    }),
                }));
            }
            notify(`已生成 ${succeeded} 屏 AI 提示词并自动按屏配卡${failedIds.length ? `，${failedIds.length} 屏已用本地模板兜底` : ''}。`);
        } catch (error) {
            notify(sanitizeGenerationApiErrorMessage(error instanceof Error ? error.message : String(error)), 'warn');
        } finally {
            setBusyLabel('');
            setStudioBusy('canvas', ownerRef.current, false);
        }
    };

    const handleRewriteScreen = async (mode: 'rewrite-full' | 'diagnose-rewrite' | 'single-point-edit') => {
        if (!activeScreen) return;
        if (!globalChatModel) {
            notify('请先在顶部选择一个可用的分析模型（推荐支持看图的视觉模型）。', 'warn');
            return;
        }
        const baseItem = focusedHistoryItem?.status === 'completed' ? focusedHistoryItem : undefined;
        if (mode === 'diagnose-rewrite' && !baseItem) {
            notify('请先生成或选择一张待诊断的成图，再点「带图诊断重写」。', 'warn');
            return;
        }
        if (mode === 'single-point-edit' && !baseItem) {
            notify('请先生成并选中一张满意的底图，再生成单点精修提示词。', 'warn');
            return;
        }
        const label = mode === 'diagnose-rewrite'
            ? '正在看图诊断并重写…'
            : mode === 'single-point-edit'
                ? '正在生成单点精修提示词…'
                : '正在整屏重写提示词…';
        setBusyLabel(label);
        setStudioBusy('canvas', ownerRef.current, true);
        try {
            const baseImageUrl = baseItem && mode === 'diagnose-rewrite'
                ? await resolveHistoryItemImageUrl(baseItem)
                : undefined;
            const res = await rewriteScreenPromptWithAi({
                mode,
                project: activeProject,
                screen: activeScreen,
                currentPrompt: activeVersion?.prompt ?? '',
                userInstruction: rewriteNote,
                chatConfig: globalChatModel,
                baseImageUrl,
            });
            patchScreen(activeProject.id, activeScreen.id, (s) => addPromptVersion(s, {
                prompt: res.prompt,
                source: mode,
                changeSummary: res.changeSummary,
                diagnosis: res.diagnosis,
                mode: mode === 'single-point-edit' ? 'single-point-edit' : 'full',
                baseHistoryId: mode === 'single-point-edit' ? baseItem?.id : undefined,
            }));
            setRewriteNote('');
            notify(
                mode === 'single-point-edit'
                    ? '已生成单点局部精修新版本，并自动锁定当前成图为底图。'
                    : `已生成新版本提示词：${res.changeSummary}`,
            );
        } catch (error) {
            notify(sanitizeGenerationApiErrorMessage(error instanceof Error ? error.message : String(error)), 'warn');
        } finally {
            setBusyLabel('');
            setStudioBusy('canvas', ownerRef.current, false);
        }
    };

    const runQueueForScreens = async (targets: DetailScreenItem[]) => {
        if (queueRunning || !targets.length) return;
        if (isStorageTransactionActive()) {
            notify('存储位置正在切换，请稍后再试。', 'warn');
            return;
        }
        if (!activeProject.cards.length) {
            notify('请先点顶部「设定卡 & 规则」上传至少 1 张产品设定卡（图1）。', 'warn');
            setCardsDrawerOpen(true);
            return;
        }
        const needPrompt = targets.filter((s) => !getActivePromptVersion(s)?.prompt.trim());
        const snapshotProject = needPrompt.length
            ? {
                ...activeProject,
                screens: activeProject.screens.map((s) => {
                    if (!needPrompt.some((m) => m.id === s.id)) return s;
                    const updated = { ...s, cardIds: s.cardIds.length ? s.cardIds : suggestHeuristicCardIds(activeProject, s) };
                    return addPromptVersion(updated, {
                        prompt: buildDeterministicFallbackPrompt(activeProject, updated),
                        source: 'initial',
                        changeSummary: '出图前自动填充 7 段式模板',
                        mode: 'full',
                    });
                }),
            }
            : activeProject;
        if (needPrompt.length) {
            setStoreState((prev) => ({
                ...prev,
                projects: prev.projects.map((p) => (p.id === activeProject.id ? snapshotProject : p)),
            }));
        }
        const runnableScreens = snapshotProject.screens.filter((s) => targets.some((t) => t.id === s.id));
        stopQueueRef.current = false;
        setQueueRunning(true);
        setStudioBusy('canvas', ownerRef.current, true);
        notify(`开始出图（共 ${runnableScreens.length} 屏，并发 ${snapshotProject.concurrency} 路）…`);
        try {
            const summary = await runDetailWorkflowQueue({
                project: snapshotProject,
                screens: runnableScreens,
                models: imageModels,
                historyById,
                selectedBaseHistoryIds: selectedHistoryIdByScreen,
                owner: ownerRef.current,
                runEditImage,
                stopped: () => stopQueueRef.current,
                onPublishHistory: publishHistoryRows,
                onScreenUpdate: (screenId, patch) => {
                    patchScreen(snapshotProject.id, screenId, (prev) => ({ ...prev, ...patch }));
                },
                onNotice: (msg) => notify(msg, 'warn'),
            });
            notify(
                `${summary.paused ? '队列已暂停' : '本批出图结束'}：成功 ${summary.completed} 屏，失败/跳过 ${summary.failed} 屏。`,
                summary.failed > 0 ? 'warn' : 'info',
            );
        } finally {
            setQueueRunning(false);
            setStudioBusy('canvas', ownerRef.current, false);
        }
    };

    const requestConfirmBatchPrompts = () => {
        if (busyLabel || queueRunning || !stageScreens.length) return;
        setConfirmAction('batch-prompts');
    };

    const requestConfirmBatchRender = () => {
        if (busyLabel || queueRunning) return;
        if (!activeProject.cards.length) {
            notify('请先点击顶部「设定卡」上传至少 1 张产品设定卡（图1）。', 'warn');
            setCardsDrawerOpen(true);
            return;
        }
        const pending = stageScreens.filter((s) => s.status !== 'completed' && !s.retryBlocked);
        if (!pending.length) {
            notify('当前阶段全部屏已完成，或存在待核对渠道任务（可在中栏单独重跑）。', 'warn');
            return;
        }
        setConfirmAction('batch-render');
    };

    const handleRunBatchStage = () => {
        const pending = stageScreens.filter((s) => s.status !== 'completed' && !s.retryBlocked);
        if (!pending.length) {
            notify('当前阶段全部屏已完成，或存在待核对渠道任务（可在中栏单独重跑）。', 'warn');
            return;
        }
        void runQueueForScreens(pending);
    };

    const handleRunSingleScreen = () => {
        if (!activeScreen) return;
        void runQueueForScreens([activeScreen]);
    };

    const handleSendToCanvas = async (screens: DetailScreenItem[]) => {
        if (!onSendToCanvas) {
            notify('当前上下文不支持直接投递到画布。', 'warn');
            return;
        }
        const items = buildCanvasSendHistoryItems(activeProject, screens, historyById);
        if (!items.length) {
            notify('暂无已完成的定稿成图可投递到画布。', 'warn');
            return;
        }
        try {
            await onSendToCanvas(items);
            toastSuccess(`已按屏序投递 ${items.length} 张成图到画布（提示词已写入节点备注）`);
        } catch (error) {
            toastError(sanitizeGenerationApiErrorMessage(error instanceof Error ? error.message : String(error)));
        }
    };

    const handleDownloadZip = async () => {
        setBusyLabel('正在打包定稿图与提示词总案…');
        try {
            await downloadDetailProjectZip(activeProject, historyById);
            toastSuccess('已导出详情页定稿 ZIP 包');
        } catch (error) {
            notify(sanitizeGenerationApiErrorMessage(error instanceof Error ? error.message : String(error)), 'warn');
        } finally {
            setBusyLabel('');
        }
    };

    const handleCopyPrompt = async () => {
        const text = activeVersion?.prompt?.trim();
        if (!text) return;
        try {
            await navigator.clipboard.writeText(text);
            toastSuccess('已复制本屏提示词');
        } catch {
            notify('复制失败，请手动选中复制。', 'warn');
        }
    };

    const handleAddScreen = () => {
        const existingOfKind = activeProject.screens.filter((s) => s.kind === activeStage).length;
        const code = activeStage === 'detail'
            ? String(existingOfKind + 1).padStart(2, '0')
            : activeStage === 'main'
                ? `M${existingOfKind + 1}`
                : `S${existingOfKind + 1}`;
        const screen = createScreenItem({
            code,
            kind: activeStage,
            title: activeStage === 'detail' ? `新增详情屏 ${code}` : activeStage === 'main' ? `新增主图 ${code}` : `新增 SKU ${code}`,
            ratio: activeStage === 'detail' ? '9:16' : '1:1',
            cardIds: activeProject.cards[0] ? [activeProject.cards[0].id] : [],
        });
        patchProject(activeProject.id, (p) => ({ ...p, screens: [...p.screens, screen] }));
        setSelectedScreenId(screen.id);
    };

    const handleDeleteScreen = (screenId: string) => {
        if (stageScreens.length <= 1) {
            notify('当前阶段至少保留 1 屏。', 'warn');
            return;
        }
        patchProject(activeProject.id, (p) => ({
            ...p,
            screens: p.screens.filter((s) => s.id !== screenId),
        }));
    };

    if (!host) return null;

    const stageCompletedCount = stageScreens.filter((s) => s.status === 'completed').length;
    const focusedCompleted = focusedHistoryItem && focusedHistoryItem.status === 'completed';
    const pendingRenderScreens = stageScreens.filter((s) => s.status !== 'completed' && !s.retryBlocked);
    const missingPromptCount = stageScreens.filter((s) => !getActivePromptVersion(s)?.prompt.trim()).length;
    const promptTargetCount = missingPromptCount || stageScreens.length;
    const overriddenRenderCount = pendingRenderScreens.filter((s) => Boolean(s.overrideModelId || s.overridePlatformGroup || s.overrideResolution)).length;
    const currentResDisplay = globalResOptions.includes(activeProject.globalResolution) ? activeProject.globalResolution : globalResOptions[0];

    return createPortal(
        <div className={`dw-root${isDark ? '' : ' is-light'}`}>
            <input ref={cardInputRef} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => { void handleUploadCards(e.target.files); e.target.value = ''; }} />
            <input ref={extraInputRef} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => { void handleUploadExtraRefs(e.target.files); e.target.value = ''; }} />
            <input ref={xlsxInputRef} type="file" accept=".xlsx,.xls" hidden onChange={(e) => { void handleImportXlsx(e.target.files?.[0] ?? null); e.target.value = ''; }} />
            <input ref={jsonInputRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleImportJson(f); e.target.value = ''; }} />

            {/* ====== 极简单行顶栏（~48px） ====== */}
            <header className="dw-topbar">
                <div className="dw-brand">
                    <Layers size={15} />
                    <span>详情页大师</span>
                </div>

                <div className="dw-project-group">
                    {renamingProject ? (
                        <input
                            ref={renameInputRef}
                            className="dw-input dw-project-rename-input"
                            aria-label="编辑项目名称"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onBlur={commitInlineRename}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') commitInlineRename();
                                if (e.key === 'Escape') setRenamingProject(false);
                            }}
                        />
                    ) : (
                        <button
                            type="button"
                            className="dw-project-trigger"
                            title="单击管理项目 / 双击直接改名"
                            onClick={() => setProjectMenuOpen((v) => !v)}
                            onDoubleClick={(e) => {
                                e.stopPropagation();
                                startInlineRename();
                            }}
                        >
                            <span className="dw-project-trigger-name">{activeProject.name}</span>
                            <ChevronDown size={13} />
                        </button>
                    )}
                    <button
                        type="button"
                        className="dw-btn is-icon is-sm"
                        title="重命名当前项目"
                        aria-label="重命名当前项目"
                        onClick={startInlineRename}
                    >
                        <Pencil size={12} />
                    </button>
                    <button
                        type="button"
                        className={`dw-btn is-sm dw-save-btn${justSaved ? ' is-saved' : ''}`}
                        title="立即保存当前项目到本地"
                        onClick={handleManualSave}
                    >
                        {justSaved ? <Check size={12} /> : <Save size={12} />}
                        <span>{justSaved ? '已保存' : '保存'}</span>
                    </button>
                </div>

                <div className="dw-divider" />

                {/* 作业顺序 ① 设定卡 → ② 导入表格 → ③ 阶段 */}
                <button
                    type="button"
                    className={`dw-cards-pill${cardsDrawerOpen ? ' is-open' : ''}`}
                    title="① 先上传产品设定卡与全局规则"
                    onClick={() => setCardsDrawerOpen((v) => !v)}
                >
                    <span className="dw-mini-stack">
                        {activeProject.cards.length === 0 ? (
                            <ImagePlus size={13} />
                        ) : (
                            activeProject.cards.slice(0, 3).map((c) => (
                                <span key={c.id} className="dw-mini-stack-item">
                                    <MediaThumb media={c.media} alt={c.title} />
                                </span>
                            ))
                        )}
                    </span>
                    <span>设定卡 {activeProject.cards.length}</span>
                    {activeProject.competitorRefs.length > 0 && (
                        <span className="dw-badge is-warn">隔离{activeProject.competitorRefs.length}</span>
                    )}
                </button>

                <button
                    type="button"
                    className="dw-btn is-sm"
                    title="② 上传需求 Excel 并自动排雷拆屏"
                    disabled={Boolean(busyLabel)}
                    onClick={() => xlsxInputRef.current?.click()}
                >
                    <FileSpreadsheet size={13} /> 导入表格
                </button>

                <div className="dw-divider" />

                {/* ③ 阶段分段器：首轮仅详情页，主图/SKU 按需扩展 */}
                <div className="dw-stage-tabs" role="tablist" aria-label="创作阶段">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeStage === 'detail'}
                        className={`dw-stage-tab${activeStage === 'detail' ? ' is-active' : ''}`}
                        onClick={() => handleStageTabClick('detail')}
                    >
                        详情页 {detailCount}
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeStage === 'main'}
                        className={`dw-stage-tab${activeStage === 'main' ? ' is-active' : ''}${!mainEnabled ? ' is-add' : ''}`}
                        title={mainEnabled ? '切换到主图阶段' : '详情定稿后按需扩展 1:1 主图'}
                        onClick={() => handleStageTabClick('main')}
                    >
                        {mainEnabled ? `主图 ${mainCount}` : '+ 主图'}
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeStage === 'sku'}
                        className={`dw-stage-tab${activeStage === 'sku' ? ' is-active' : ''}${!skuEnabled ? ' is-add' : ''}`}
                        title={skuEnabled ? '切换到 SKU 阶段' : '按需扩展 SKU 规格图'}
                        onClick={() => handleStageTabClick('sku')}
                    >
                        {skuEnabled ? `SKU ${skuCount}` : '+ SKU'}
                    </button>
                </div>

                <div className="dw-top-spacer" />

                {/* 原生模型与生图渠道（100% 保留全部渠道） */}
                <div className="dw-top-controls">
                    <div className="dw-dropdown-wrap" title="分析 / 视觉模型">
                        <ChatModelDropdown
                            scopeId="dw-chat-model"
                            value={globalChatModel?.id || ''}
                            models={chatModels}
                            activeDropdown={activeDropdown}
                            setActiveDropdown={setActiveDropdown}
                            onSelect={(id) => patchProject(activeProject.id, (p) => ({ ...p, chatModelId: id }))}
                            isDark={isDark}
                            logoKind="chat"
                            showChannelBar
                            channelKind="chat"
                            menuPlacement="below"
                        />
                    </div>
                    {globalChatModel && shouldShowGatewayKeyPicker(resolveDetailWorkflowConfigUrl(globalChatModel), apiConfigManager.getGlobalBaseUrl()) && (
                        <PlatformGroupPicker
                            modelId={globalChatModel.id}
                            modelConfigId={globalChatModel.id}
                            modelName={globalChatModel.modelName || globalChatModel.id}
                            platformGroup={activeProject.chatPlatformGroup || PLATFORM_GROUP_AUTO}
                            onGroupChange={(value) => patchProject(activeProject.id, (p) => ({ ...p, chatPlatformGroup: value === PLATFORM_GROUP_AUTO ? '' : value }))}
                            isDark={isDark}
                            compact
                            plainTextButtonLabel
                            buttonVariant="bare"
                            persistModelSettings={false}
                            showModelKeyOption
                        />
                    )}
                    <div className="dw-dropdown-wrap" title="默认生图渠道">
                        <ChatModelDropdown
                            scopeId="dw-global-model"
                            value={globalModel?.id || ''}
                            models={imageModels}
                            activeDropdown={activeDropdown}
                            setActiveDropdown={setActiveDropdown}
                            onSelect={(id) => patchProject(activeProject.id, (p) => ({ ...p, globalModelId: id }))}
                            isDark={isDark}
                            logoKind="image"
                            showChannelBar
                            channelKind="gen"
                            menuPlacement="below"
                        />
                    </div>
                    {globalModel && shouldShowGatewayKeyPicker(resolveDetailWorkflowConfigUrl(globalModel), apiConfigManager.getGlobalBaseUrl()) && (
                        <PlatformGroupPicker
                            modelId={globalModel.id}
                            modelConfigId={globalModel.id}
                            modelName={globalModel.modelName || globalModel.id}
                            platformGroup={activeProject.globalPlatformGroup || PLATFORM_GROUP_AUTO}
                            onGroupChange={(value) => patchProject(activeProject.id, (p) => ({ ...p, globalPlatformGroup: value === PLATFORM_GROUP_AUTO ? '' : value }))}
                            isDark={isDark}
                            compact
                            plainTextButtonLabel
                            buttonVariant="bare"
                            persistModelSettings={false}
                        />
                    )}
                    <select
                        className="dw-select is-compact"
                        aria-label="默认分辨率"
                        value={globalResOptions.includes(activeProject.globalResolution) ? activeProject.globalResolution : globalResOptions[0]}
                        onChange={(e) => patchProject(activeProject.id, (p) => ({ ...p, globalResolution: e.target.value }))}
                    >
                        {globalResOptions.map((res) => <option key={res} value={res}>{res}</option>)}
                    </select>
                    <select
                        className="dw-select is-compact"
                        aria-label="并发档位"
                        title="一键出图并发路数"
                        value={activeProject.concurrency}
                        onChange={(e) => patchProject(activeProject.id, (p) => ({ ...p, concurrency: Number(e.target.value) as DetailConcurrency }))}
                    >
                        {DETAIL_CONCURRENCY_OPTIONS.map((c) => <option key={c} value={c}>{c}路</option>)}
                    </select>
                </div>
            </header>

            {/* 项目管理弹出菜单 */}
            {projectMenuOpen && (
                <>
                    <div className="dw-popover-backdrop" onClick={() => setProjectMenuOpen(false)} />
                    <div className="dw-project-popover">
                        <div className="dw-field">
                            <label>当前项目名称</label>
                            <input
                                className="dw-input"
                                value={activeProject.name}
                                onChange={(e) => patchProject(activeProject.id, (p) => ({ ...p, name: e.target.value }))}
                                placeholder="产品 / 项目名称"
                            />
                        </div>
                        <div className="dw-project-list">
                            {storeState.projects.map((p) => (
                                <button
                                    key={p.id}
                                    type="button"
                                    className={`dw-project-item${p.id === activeProject.id ? ' is-active' : ''}`}
                                    onClick={() => {
                                        setStoreState((prev) => ({ ...prev, activeProjectId: p.id }));
                                        setActiveStage('detail');
                                        setSelectedScreenId(p.screens[0]?.id ?? '');
                                        setProjectMenuOpen(false);
                                    }}
                                >
                                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
                                    <span className="dw-muted">{p.screens.length}屏</span>
                                </button>
                            ))}
                        </div>
                        <div className="dw-popover-grid">
                            <button type="button" className="dw-btn is-sm is-primary" onClick={handleNewProject}><Plus size={12} /> 新建项目</button>
                            <button type="button" className="dw-btn is-sm" onClick={handleDuplicateProject}><Copy size={12} /> 复制当前</button>
                            <button type="button" className="dw-btn is-sm" onClick={() => jsonInputRef.current?.click()}>导入 JSON</button>
                            <button type="button" className="dw-btn is-sm" onClick={handleExportJson}>导出 JSON</button>
                            <button type="button" className="dw-btn is-sm" onClick={handleExportPromptsMd}>导出总案.md</button>
                            <button type="button" className="dw-btn is-sm is-danger" onClick={handleDeleteProject}><Trash2 size={12} /> 删除项目</button>
                        </div>
                    </div>
                </>
            )}

            {/* 轻量状态条 */}
            {(busyLabel || notice) && (
                <div className={`dw-notice${noticeKind === 'warn' ? ' is-warn' : ''}`}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        {busyLabel && <Loader2 size={13} className="animate-spin" />}
                        {busyLabel || notice}
                    </span>
                    {!busyLabel && notice && (
                        <button type="button" className="dw-btn is-icon is-sm is-ghost" aria-label="关闭提示" onClick={() => setNotice('')}><X size={12} /></button>
                    )}
                </div>
            )}

            {/* ====== 设定卡与规则弹出抽屉（默认收起，不占主屏高度） ====== */}
            {cardsDrawerOpen && (
                <div className="dw-drawer-overlay" onClick={() => setCardsDrawerOpen(false)}>
                    <div className="dw-drawer-card" onClick={(e) => e.stopPropagation()}>
                        <div className="dw-drawer-head">
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                <strong style={{ fontSize: 13 }}>设定卡与全局规则（图1~图{Math.max(4, activeProject.cards.length)}）</strong>
                                <select
                                    className="dw-select is-compact"
                                    aria-label="视觉风格预设"
                                    value={activeProject.stylePreset}
                                    onChange={(e) => patchProject(activeProject.id, (p) => ({ ...p, stylePreset: e.target.value as DetailStylePreset }))}
                                >
                                    {(Object.keys(STYLE_PRESET_META) as DetailStylePreset[]).map((key) => (
                                        <option key={key} value={key}>{STYLE_PRESET_META[key].label}</option>
                                    ))}
                                </select>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <button type="button" className="dw-btn is-sm is-primary" disabled={Boolean(busyLabel) || !activeProject.cards.length} onClick={() => void handleAnalyzeRefCards()}>
                                    <Sparkles size={12} /> AI 识别设定卡
                                </button>
                                <button type="button" className="dw-btn is-sm" onClick={() => cardInputRef.current?.click()}><Upload size={12} /> 上传设定卡</button>
                                <button type="button" className="dw-btn is-sm" onClick={() => { setPickerTab('canvas'); setPickerTarget('card'); }}><FolderOpen size={12} /> 画布/历史选图</button>
                                <button type="button" className="dw-btn is-icon is-sm" aria-label="关闭抽屉" onClick={() => setCardsDrawerOpen(false)}><X size={14} /></button>
                            </div>
                        </div>

                        {activeProject.cards.length === 0 ? (
                            <div className="dw-muted" style={{ padding: '18px 8px', textAlign: 'center', border: '1px dashed var(--dw-border-strong)', borderRadius: 10 }}>
                                尚未上传自有产品设定卡。上传主机六视图（图1）、配件/接口/尺寸卡（图2~图4）后，AI 会自动识卡并按每屏内容智能配卡。
                            </div>
                        ) : (
                            <div className="dw-card-strip">
                                {activeProject.cards.map((card, idx) => (
                                    <div key={card.id} className="dw-ref-card">
                                        <div className="dw-ref-card-thumb">
                                            <MediaThumb media={card.media} alt={card.title} />
                                            <span className="dw-ref-slot-tag">图{idx + 1}</span>
                                        </div>
                                        <input
                                            className="dw-input"
                                            value={card.title}
                                            placeholder={`设定卡${idx + 1}`}
                                            onChange={(e) => patchProject(activeProject.id, (p) => ({
                                                ...p,
                                                cards: p.cards.map((c) => (c.id === card.id ? { ...c, title: e.target.value } : c)),
                                            }))}
                                        />
                                        <input
                                            className="dw-input"
                                            value={card.anchorNote}
                                            placeholder="锁机锚点（点上方 AI 识别自动填）"
                                            onChange={(e) => patchProject(activeProject.id, (p) => ({
                                                ...p,
                                                cards: p.cards.map((c) => (c.id === card.id ? { ...c, anchorNote: e.target.value } : c)),
                                            }))}
                                        />
                                        <div className="dw-ref-card-actions">
                                            <button
                                                type="button"
                                                className="dw-btn is-icon is-sm"
                                                disabled={idx === 0}
                                                onClick={() => patchProject(activeProject.id, (p) => {
                                                    const next = [...p.cards];
                                                    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                                    return { ...p, cards: next };
                                                })}
                                            ><ArrowLeft size={11} /></button>
                                            <button
                                                type="button"
                                                className="dw-btn is-icon is-sm"
                                                disabled={idx === activeProject.cards.length - 1}
                                                onClick={() => patchProject(activeProject.id, (p) => {
                                                    const next = [...p.cards];
                                                    [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                                                    return { ...p, cards: next };
                                                })}
                                            ><ArrowRight size={11} /></button>
                                            <button
                                                type="button"
                                                className="dw-btn is-icon is-sm is-danger"
                                                style={{ marginLeft: 'auto' }}
                                                onClick={() => patchProject(activeProject.id, (p) => ({
                                                    ...p,
                                                    cards: p.cards.filter((c) => c.id !== card.id),
                                                    screens: p.screens.map((s) => ({ ...s, cardIds: s.cardIds.filter((id) => id !== card.id) })),
                                                }))}
                                            ><Trash2 size={11} /></button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="dw-anchor-row">
                            <div className="dw-field">
                                <label>真机外观硬锁定锚点（每屏自动注入）</label>
                                <textarea
                                    className="dw-textarea"
                                    rows={2}
                                    value={activeProject.productAnchor}
                                    placeholder="例如：哑光炭灰立式扁盒主机、双风扇、红色船型开关、正面清晰铭牌…"
                                    onChange={(e) => patchProject(activeProject.id, (p) => ({ ...p, productAnchor: e.target.value }))}
                                />
                            </div>
                            <div className="dw-field">
                                <label>物理因果与防错红线（每屏强制约束）</label>
                                <textarea
                                    className="dw-textarea"
                                    rows={2}
                                    value={activeProject.physicsRedlines}
                                    placeholder="例如：正面遮挡背面进水口、工作态开关-端压平、禁竞品标与参考图白框…"
                                    onChange={(e) => patchProject(activeProject.id, (p) => ({ ...p, physicsRedlines: e.target.value }))}
                                />
                            </div>
                        </div>

                        {activeProject.stylePreset === 'custom' && (
                            <div className="dw-field">
                                <label>自定义视觉风格描述</label>
                                <input
                                    className="dw-input"
                                    value={activeProject.customStyleNote}
                                    placeholder="例如：浅灰微水泥现代极简棚拍 + 柔光箱侧逆光 + 深炭黑锐利大标题…"
                                    onChange={(e) => patchProject(activeProject.id, (p) => ({ ...p, customStyleNote: e.target.value }))}
                                />
                            </div>
                        )}

                        {activeProject.competitorRefs.length > 0 && (
                            <div>
                                <button type="button" className="dw-btn is-sm" onClick={() => setShowCompRefs((v) => !v)}>
                                    <ShieldAlert size={12} /> {showCompRefs ? '收起' : '展开'}竞品/表格原图隔离区（{activeProject.competitorRefs.length} 张 · 绝不参与生图垫图）
                                </button>
                                {showCompRefs && (
                                    <div className="dw-competitor-strip" style={{ marginTop: 6 }}>
                                        {activeProject.competitorRefs.map((ref) => (
                                            <div key={ref.id} className="dw-comp-item">
                                                <MediaThumb media={ref.media} alt={ref.note} />
                                                <span className="dw-muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={ref.note}>{ref.note}</span>
                                                <button type="button" className="dw-btn is-sm" onClick={() => handlePromoteCompRefToCard(ref.id)}>转为设定卡</button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* ====== 黄金三栏主体：左胶片带 / 中成图大舞台 / 右精修侧板 ====== */}
            <div className="dw-body">
                {/* 左栏：屏序胶片带 */}
                <aside className="dw-sidebar">
                    <div className="dw-sidebar-top">
                        <button type="button" className="dw-btn" disabled={Boolean(busyLabel) || queueRunning || !stageScreens.length} onClick={requestConfirmBatchPrompts}>
                            <Sparkles size={13} /> 一键写全套词
                        </button>
                        {queueRunning ? (
                            <button type="button" className="dw-btn is-danger" onClick={() => { stopQueueRef.current = true; notify('正在暂停队列，等待当前进行中的请求返回…'); }}>
                                <Pause size={13} /> 暂停出图 ({stageCompletedCount}/{stageScreens.length})
                            </button>
                        ) : (
                            <button type="button" className="dw-btn is-primary" disabled={Boolean(busyLabel)} onClick={requestConfirmBatchRender}>
                                <Play size={13} /> 一键出图 ({stageCompletedCount}/{stageScreens.length})
                            </button>
                        )}
                    </div>

                    <div className="dw-screen-list">
                        {stageScreens.map((screen) => {
                            const thumbItem = (screen.approvedHistoryId && historyById.get(screen.approvedHistoryId))
                                || allHistory.find((i) => i.status === 'completed' && (screen.historyIds.includes(i.id) || (i.detailWorkflow?.projectId === activeProject.id && i.detailWorkflow.screenId === screen.id)));
                            const activeVer = getActivePromptVersion(screen);
                            return (
                                <button
                                    key={screen.id}
                                    type="button"
                                    className={`dw-screen-row${activeScreen?.id === screen.id ? ' is-active' : ''}`}
                                    onClick={() => setSelectedScreenId(screen.id)}
                                >
                                    <div className="dw-screen-thumb">
                                        {thumbItem && thumbItem.status === 'completed' ? (
                                            <StudioGenerationMedia entry={studioHistoryImageEntry(thumbItem)} thumbnailOnly={tauriEnv} />
                                        ) : (
                                            screen.code
                                        )}
                                    </div>
                                    <div className="dw-screen-info">
                                        <span className="dw-screen-title">{screen.code} · {screen.title}</span>
                                        <span className="dw-screen-meta">
                                            <span className={`dw-status-dot is-${screen.status}`} />
                                            <span>{screen.ratio}</span>
                                            {activeVer && <span>V{activeVer.versionNumber}</span>}
                                            {screen.cardIds.length > 1 && <span>{screen.cardIds.length}卡</span>}
                                        </span>
                                    </div>
                                </button>
                            );
                        })}
                    </div>

                    <div className="dw-sidebar-foot">
                        <button type="button" className="dw-btn is-sm" onClick={handleAddScreen}>
                            <Plus size={12} /> 新增{activeStage === 'detail' ? '详情屏' : activeStage === 'main' ? '主图' : 'SKU'}
                        </button>
                        <div className="dw-foot-row">
                            <button type="button" className="dw-btn is-sm" onClick={() => void handleSendToCanvas(stageScreens)}>
                                <Send size={11} /> 投画布
                            </button>
                            <button type="button" className="dw-btn is-sm" disabled={Boolean(busyLabel)} onClick={() => void handleDownloadZip()}>
                                <Download size={11} /> 导出ZIP
                            </button>
                        </div>
                    </div>
                </aside>

                {/* 中栏：成图大舞台 */}
                <main className="dw-stage-pane">
                    {activeScreen && (
                        <>
                            <div className="dw-stage-header">
                                <input
                                    className="dw-input dw-stage-code"
                                    aria-label="屏序编号"
                                    value={activeScreen.code}
                                    onChange={(e) => patchScreen(activeProject.id, activeScreen.id, (s) => ({ ...s, code: e.target.value }))}
                                />
                                <input
                                    className="dw-input dw-stage-title-input"
                                    aria-label="屏标题"
                                    value={activeScreen.title}
                                    onChange={(e) => patchScreen(activeProject.id, activeScreen.id, (s) => ({ ...s, title: e.target.value }))}
                                />
                                <select
                                    className="dw-select is-compact"
                                    aria-label="画幅比例"
                                    value={activeScreen.ratio}
                                    onChange={(e) => patchScreen(activeProject.id, activeScreen.id, (s) => ({ ...s, ratio: e.target.value as DetailScreenRatio }))}
                                >
                                    {DETAIL_SCREEN_RATIOS.map((r) => <option key={r} value={r}>{r}</option>)}
                                </select>
                                <button type="button" className="dw-btn is-primary is-sm" disabled={queueRunning || Boolean(busyLabel)} onClick={handleRunSingleScreen}>
                                    <Play size={12} /> {activeVersion?.mode === 'single-point-edit' ? '执行单点精修' : '生成本屏'}
                                </button>
                                {focusedCompleted && activeScreen.approvedHistoryId !== focusedHistoryItem.id && (
                                    <button type="button" className="dw-btn is-sm" onClick={() => patchScreen(activeProject.id, activeScreen.id, (s) => ({ ...s, approvedHistoryId: focusedHistoryItem.id }))}>
                                        <Check size={12} /> 设为主定稿
                                    </button>
                                )}
                                <button type="button" className="dw-btn is-icon is-sm" title="放大预览" aria-label="放大预览" disabled={!focusedCompleted} onClick={() => {
                                    if (!focusedCompleted || !stageImageBtnRef.current) return;
                                    preloadLightbox();
                                    setPreview(studioMediaPreview(
                                        studioHistoryImageEntry(focusedHistoryItem),
                                        stageImageBtnRef.current,
                                        { title: `${activeScreen.code} · ${activeScreen.title}`, prompt: activeVersion?.prompt },
                                    ));
                                }}>
                                    <Maximize2 size={12} />
                                </button>
                                <button type="button" className="dw-btn is-icon is-sm" title="投到画布" aria-label="投到画布" disabled={!focusedCompleted} onClick={() => void handleSendToCanvas([activeScreen])}>
                                    <Send size={12} />
                                </button>
                                <button type="button" className="dw-btn is-icon is-sm" title="上移" onClick={() => patchProject(activeProject.id, (p) => ({ ...p, screens: moveScreenOrder(p.screens, activeScreen.id, -1) }))}><ArrowUp size={12} /></button>
                                <button type="button" className="dw-btn is-icon is-sm" title="下移" onClick={() => patchProject(activeProject.id, (p) => ({ ...p, screens: moveScreenOrder(p.screens, activeScreen.id, 1) }))}><ArrowDown size={12} /></button>
                                <button type="button" className="dw-btn is-icon is-sm is-danger" title="删除本屏" onClick={() => handleDeleteScreen(activeScreen.id)}><Trash2 size={12} /></button>
                            </div>

                            <div className="dw-stage-canvas">
                                {focusedCompleted ? (
                                    <button
                                        ref={stageImageBtnRef}
                                        type="button"
                                        className="dw-stage-image-btn"
                                        aria-label="放大预览当前成图"
                                        onClick={(event) => {
                                            preloadLightbox();
                                            setPreview(studioMediaPreview(
                                                studioHistoryImageEntry(focusedHistoryItem),
                                                event.currentTarget,
                                                { title: `${activeScreen.code} · ${activeScreen.title}`, prompt: activeVersion?.prompt },
                                            ));
                                        }}
                                    >
                                        <StudioGenerationMedia entry={studioHistoryImageEntry(focusedHistoryItem)} large />
                                    </button>
                                ) : (
                                    <div className="dw-stage-empty">
                                        {activeScreen.status === 'generating' || activeScreen.status === 'queued' ? (
                                            <>
                                                <Loader2 size={24} className="animate-spin" />
                                                <span>{activeScreen.status === 'queued' ? '排队等待生图中…' : '正在调用渠道生图，请稍候…'}</span>
                                            </>
                                        ) : (
                                            <>
                                                <ImagePlus size={26} />
                                                <div>本屏尚未生成成图</div>
                                                <div className="dw-muted">先在右侧确认垫图与提示词，再点「生成本屏」或左侧「一键出图」</div>
                                            </>
                                        )}
                                    </div>
                                )}
                            </div>

                            {activeScreen.errorMsg && (
                                <div className="dw-stage-error">{activeScreen.errorMsg}</div>
                            )}

                            {/* 底部历次版本对比胶片条 */}
                            <div className="dw-stage-filmstrip">
                                {screenHistoryItems.length === 0 ? (
                                    <span className="dw-muted">历次生图版本将显示在此，点击可随时对比与设为定稿</span>
                                ) : (
                                    screenHistoryItems.map((item) => (
                                        <button
                                            key={item.id}
                                            type="button"
                                            className={`dw-history-thumb${focusedHistoryItem?.id === item.id ? ' is-selected' : ''}${activeScreen.approvedHistoryId === item.id ? ' is-approved' : ''}`}
                                            onClick={() => setSelectedHistoryIdByScreen((prev) => ({ ...prev, [activeScreen.id]: item.id }))}
                                            title={item.status === 'failed' ? item.errorMsg : `点击预览 · ${item.modelName || ''}`}
                                        >
                                            {item.status === 'completed' ? (
                                                <StudioGenerationMedia entry={studioHistoryImageEntry(item)} thumbnailOnly={tauriEnv} />
                                            ) : (
                                                <span className="dw-muted">{item.status === 'failed' ? '失败' : '…'}</span>
                                            )}
                                        </button>
                                    ))
                                )}
                            </div>
                        </>
                    )}
                </main>

                {/* 右栏：单屏精修面板 */}
                <aside className="dw-inspector">
                    {activeScreen && (
                        <>
                            {/* A. 本屏可视化垫图条 */}
                            <section className="dw-insp-section">
                                <div className="dw-insp-head">
                                    <span className="dw-insp-title">本屏垫图（{screenCards.length + activeScreen.extraRefs.length}）</span>
                                    <div style={{ display: 'flex', gap: 4 }}>
                                        {activeProject.cards.length > 1 && (
                                            <button
                                                type="button"
                                                className="dw-btn is-sm is-ghost"
                                                onClick={() => patchScreen(activeProject.id, activeScreen.id, (s) => ({ ...s, cardIds: activeProject.cards.map((c) => c.id) }))}
                                            >全选</button>
                                        )}
                                        <button type="button" className="dw-btn is-sm" onClick={() => extraInputRef.current?.click()}><Upload size={10} /> 补图</button>
                                        <button type="button" className="dw-btn is-sm" onClick={() => { setPickerTab('canvas'); setPickerTarget('extra'); }}><FolderOpen size={10} /> 画布</button>
                                    </div>
                                </div>
                                {activeProject.cards.length === 0 ? (
                                    <button type="button" className="dw-btn is-sm" onClick={() => setCardsDrawerOpen(true)}>
                                        <ImagePlus size={12} /> 去上传产品设定卡（图1~图4）
                                    </button>
                                ) : (
                                    <div className="dw-pad-strip">
                                        {activeProject.cards.map((card) => {
                                            const orderIdx = activeScreen.cardIds.indexOf(card.id);
                                            const selected = orderIdx >= 0;
                                            return (
                                                <div
                                                    key={card.id}
                                                    draggable={selected}
                                                    onDragStart={() => setDraggingCardId(card.id)}
                                                    onDragOver={(e) => { if (selected && draggingCardId) e.preventDefault(); }}
                                                    onDrop={() => {
                                                        if (selected && draggingCardId) {
                                                            patchScreen(activeProject.id, activeScreen.id, (s) => reorderScreenCard(s, draggingCardId, card.id));
                                                        }
                                                        setDraggingCardId(null);
                                                    }}
                                                    onClick={() => patchScreen(activeProject.id, activeScreen.id, (s) => toggleScreenCard(s, card.id))}
                                                    className={`dw-pad-card${selected ? ' is-selected' : ''}`}
                                                    title={`${card.title}${card.anchorNote ? ` — ${card.anchorNote}` : ''}`}
                                                >
                                                    <div className="dw-pad-card-thumb">
                                                        <MediaThumb media={card.media} alt={card.title} />
                                                        {selected && <span className="dw-pad-order-badge">图{orderIdx + 1}</span>}
                                                    </div>
                                                    <span className="dw-screen-title">{card.title}</span>
                                                    {selected && (
                                                        <div style={{ display: 'flex', gap: 3 }} onClick={(e) => e.stopPropagation()}>
                                                            <button type="button" className="dw-btn is-icon is-sm" style={{ height: 19, width: 22 }} disabled={orderIdx === 0} onClick={() => patchScreen(activeProject.id, activeScreen.id, (s) => moveScreenCardStep(s, card.id, -1))}><ArrowLeft size={9} /></button>
                                                            <button type="button" className="dw-btn is-icon is-sm" style={{ height: 19, width: 22 }} disabled={orderIdx === activeScreen.cardIds.length - 1} onClick={() => patchScreen(activeProject.id, activeScreen.id, (s) => moveScreenCardStep(s, card.id, 1))}><ArrowRight size={9} /></button>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                        {activeScreen.extraRefs.map((ref, idx) => (
                                            <div key={`${ref.name}-${idx}`} className="dw-pad-card is-selected">
                                                <div className="dw-pad-card-thumb">
                                                    <MediaThumb media={ref} alt={ref.name} />
                                                    <span className="dw-pad-order-badge">图{screenCards.length + idx + 1}</span>
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
                                                    <span className="dw-muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>补图{idx + 1}</span>
                                                    <button type="button" className="dw-btn is-icon is-sm is-danger" style={{ height: 18, width: 18 }} onClick={() => patchScreen(activeProject.id, activeScreen.id, (s) => ({ ...s, extraRefs: s.extraRefs.filter((_, i) => i !== idx) }))}><X size={9} /></button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </section>

                            {/* B. 提示词与三模式重写 */}
                            <section className="dw-insp-section" style={{ flex: '1 1 auto' }}>
                                <div className="dw-insp-head">
                                    <span className="dw-insp-title">提示词</span>
                                    <div className="dw-version-bar">
                                        {activeScreen.versions.map((ver) => (
                                            <button
                                                key={ver.id}
                                                type="button"
                                                className={`dw-btn is-sm${activeVersion?.id === ver.id ? ' is-active' : ''}`}
                                                title={`${DETAIL_SOURCE_LABEL[ver.source]} · ${ver.changeSummary}`}
                                                onClick={() => patchScreen(activeProject.id, activeScreen.id, (s) => switchPromptVersion(s, ver.id))}
                                            >
                                                V{ver.versionNumber}
                                            </button>
                                        ))}
                                        <button type="button" className="dw-btn is-icon is-sm" title="复制本屏提示词" disabled={!activeVersion?.prompt?.trim()} onClick={() => void handleCopyPrompt()}><Copy size={11} /></button>
                                        <button
                                            type="button"
                                            className="dw-btn is-icon is-sm"
                                            title="新建版本副本"
                                            onClick={() => patchScreen(activeProject.id, activeScreen.id, (s) => addPromptVersion(s, {
                                                prompt: activeVersion?.prompt || buildDeterministicFallbackPrompt(activeProject, s),
                                                source: 'manual',
                                                changeSummary: '手动新建版本',
                                                mode: 'full',
                                            }))}
                                        ><Plus size={12} /></button>
                                    </div>
                                </div>

                                {activeVersion?.mode === 'single-point-edit' && (
                                    <span className="dw-badge is-warn">单点精修模式：生成时将自动锁定选中成图为图1底图</span>
                                )}
                                {activeVersion?.diagnosis && (
                                    <div className="dw-diagnosis-box">
                                        <strong>上轮 6 维诊断：</strong>{'\n'}{activeVersion.diagnosis}
                                    </div>
                                )}

                                <textarea
                                    className="dw-textarea"
                                    rows={12}
                                    style={{ minHeight: 200 }}
                                    aria-label="单屏生图提示词"
                                    value={activeVersion?.prompt ?? ''}
                                    placeholder="点左侧「一键写全套词」或直接在此手写 7 段式提示词…"
                                    onChange={(e) => patchScreen(activeProject.id, activeScreen.id, (s) => updateActivePromptText(s, e.target.value))}
                                />

                                <input
                                    className="dw-input"
                                    value={rewriteNote}
                                    onChange={(e) => setRewriteNote(e.target.value)}
                                    placeholder="一句话修改意见（如：放大主机至占宽75%，开关按到-端）"
                                />

                                <div className="dw-rewrite-grid">
                                    <button type="button" className="dw-btn is-sm" disabled={Boolean(busyLabel)} onClick={() => void handleRewriteScreen('rewrite-full')} title="重新编写整屏 7 段式提示词">
                                        <RefreshCw size={11} /> 整屏重写
                                    </button>
                                    <button type="button" className="dw-btn is-sm" disabled={Boolean(busyLabel)} onClick={() => void handleRewriteScreen('diagnose-rewrite')} title="将当前成图与设定卡发给视觉模型挑穿帮并重写">
                                        <Wand2 size={11} /> 诊断重写
                                    </button>
                                    <button type="button" className="dw-btn is-sm" disabled={Boolean(busyLabel)} onClick={() => void handleRewriteScreen('single-point-edit')} title="锁定当前成图为底图仅改局部细节">
                                        <Sparkles size={11} /> 单点精修
                                    </button>
                                </div>
                            </section>

                            {/* C. 按需折叠：文案留白 & 单屏换渠道 */}
                            <details className="dw-details">
                                <summary>
                                    <span>文案卖点与后期留白</span>
                                    <ChevronDown size={13} />
                                </summary>
                                <div className="dw-details-body">
                                    <div className="dw-field">
                                        <label>文案 / 卖点要求</label>
                                        <textarea className="dw-textarea" rows={2} value={activeScreen.copyText} onChange={(e) => patchScreen(activeProject.id, activeScreen.id, (s) => ({ ...s, copyText: e.target.value }))} placeholder="输入本屏需要体现的标题、卖点或参数…" />
                                    </div>
                                    <div className="dw-field">
                                        <label>后期 PS / Logo / 留白要求</label>
                                        <textarea className="dw-textarea" rows={2} value={activeScreen.leaveBlankNote} onChange={(e) => patchScreen(activeProject.id, activeScreen.id, (s) => ({ ...s, leaveBlankNote: e.target.value }))} placeholder="如：左上留 35% 干净天空留白；检测报告框留白…" />
                                    </div>
                                </div>
                            </details>

                            <details className="dw-details">
                                <summary>
                                    <span>生图渠道：{screenChannel.model?.modelName || '未选'}{screenChannel.overridden ? '（本屏覆盖）' : ''}</span>
                                    <ChevronDown size={13} />
                                </summary>
                                <div className="dw-details-body">
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                                        <div className="dw-dropdown-wrap" style={{ maxWidth: 'none', flex: 1 }}>
                                            <ChatModelDropdown
                                                scopeId="dw-screen-model"
                                                value={activeScreen.overrideModelId || ''}
                                                models={imageModels}
                                                activeDropdown={activeDropdown}
                                                setActiveDropdown={setActiveDropdown}
                                                onSelect={(id) => patchScreen(activeProject.id, activeScreen.id, (s) => ({ ...s, overrideModelId: id }))}
                                                isDark={isDark}
                                                logoKind="image"
                                                showChannelBar
                                                channelKind="gen"
                                                menuPlacement="above"
                                            />
                                        </div>
                                        {screenChannel.model && shouldShowGatewayKeyPicker(resolveDetailWorkflowConfigUrl(screenChannel.model), apiConfigManager.getGlobalBaseUrl()) && (
                                            <PlatformGroupPicker
                                                modelId={screenChannel.model.id}
                                                modelConfigId={screenChannel.model.id}
                                                modelName={screenChannel.model.modelName || screenChannel.model.id}
                                                platformGroup={activeScreen.overridePlatformGroup ?? (activeProject.globalPlatformGroup || PLATFORM_GROUP_AUTO)}
                                                onGroupChange={(val) => patchScreen(activeProject.id, activeScreen.id, (s) => ({ ...s, overridePlatformGroup: val === PLATFORM_GROUP_AUTO ? '' : val }))}
                                                isDark={isDark}
                                                compact
                                                plainTextButtonLabel
                                                buttonVariant="bare"
                                                persistModelSettings={false}
                                            />
                                        )}
                                    </div>
                                    {screenChannel.overridden && (
                                        <button type="button" className="dw-btn is-sm" onClick={() => patchScreen(activeProject.id, activeScreen.id, (s) => ({ ...s, overrideModelId: undefined, overridePlatformGroup: undefined, overrideResolution: undefined }))}>恢复沿用全局渠道</button>
                                    )}
                                </div>
                            </details>
                        </>
                    )}
                </aside>
            </div>

            {/* 画布 / 历史素材选择弹窗 */}
            <dialog ref={pickerDialogRef} className="dw-dialog" onCancel={() => setPickerTarget(null)}>
                <div className="dw-drawer-head">
                    <div style={{ display: 'flex', gap: 6 }}>
                        <button type="button" className={`dw-btn is-sm${pickerTab === 'canvas' ? ' is-active' : ''}`} onClick={() => setPickerTab('canvas')}>当前画布图片</button>
                        <button type="button" className={`dw-btn is-sm${pickerTab === 'history' ? ' is-active' : ''}`} onClick={() => setPickerTab('history')}>最近历史成图</button>
                    </div>
                    <button type="button" className="dw-btn is-icon is-sm" aria-label="关闭" onClick={() => setPickerTarget(null)}><X size={14} /></button>
                </div>
                <div className="dw-asset-grid">
                    {(pickerTab === 'canvas' ? canvasPickerAssets : historyPickerAssets).map((asset) => (
                        <button key={asset.id} type="button" className="dw-asset-tile" onClick={() => void handleSelectPickerAsset(asset)}>
                            {asset.history
                                ? <StudioGenerationMedia entry={studioHistoryImageEntry(asset.history)} thumbnailOnly={tauriEnv} />
                                : asset.thumbnail
                                    ? <img src={asset.thumbnail} alt={asset.name} loading="lazy" />
                                    : <span className="dw-muted">无预览</span>}
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{asset.name}</span>
                        </button>
                    ))}
                </div>
            </dialog>

            {confirmAction && (
                <div className="dw-drawer-overlay dw-confirm-overlay" onClick={() => setConfirmAction(null)}>
                    <div
                        className="dw-confirm-card"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="dw-confirm-title"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {confirmAction === 'batch-prompts' ? (
                            <>
                                <h3 id="dw-confirm-title" className="dw-confirm-title">确认一键写全套词？</h3>
                                <p className="dw-confirm-desc">
                                    {missingPromptCount > 0
                                        ? `将为当前阶段缺失提示词的 ${promptTargetCount} 屏生成 7 段式初版词并按屏智能配卡。`
                                        : `当前阶段 ${stageScreens.length} 屏已有提示词，本次将全部重新生成新版本（旧版本仍会保留在版本栏中）。`}
                                </p>
                                <div className="dw-confirm-list">
                                    <div><span>分析模型</span><strong>{globalChatModel?.modelName || '未配置（将使用本地模板）'}</strong></div>
                                    <div><span>已传设定卡</span><strong>{activeProject.cards.length} 张</strong></div>
                                    <div><span>当前视觉风格</span><strong>{STYLE_PRESET_META[activeProject.stylePreset].label}</strong></div>
                                </div>
                                <div className="dw-confirm-actions">
                                    <button type="button" className="dw-btn" onClick={() => setConfirmAction(null)}>取消</button>
                                    <button
                                        type="button"
                                        className="dw-btn is-primary"
                                        onClick={() => {
                                            setConfirmAction(null);
                                            void handleGenerateAllInitialPrompts();
                                        }}
                                    >
                                        <Sparkles size={13} /> 确认开始写词
                                    </button>
                                </div>
                            </>
                        ) : (
                            <>
                                <h3 id="dw-confirm-title" className="dw-confirm-title">确认一键批量出图？</h3>
                                <p className="dw-confirm-desc">
                                    即将向生图渠道提交 {pendingRenderScreens.length} 屏任务，可能会产生模型调用费用或额度消耗，请核对以下配置：
                                </p>
                                <div className="dw-confirm-list">
                                    <div><span>本次待出图</span><strong>{pendingRenderScreens.length} 屏（已跳过完成/待核对 {stageScreens.length - pendingRenderScreens.length} 屏）</strong></div>
                                    <div>
                                        <span>默认生图渠道</span>
                                        <strong>
                                            {globalModel?.modelName || '未选'} · {currentResDisplay}
                                            {overriddenRenderCount > 0 ? `（含 ${overriddenRenderCount} 屏自定义渠道）` : ''}
                                        </strong>
                                    </div>
                                    <div><span>并发路数</span><strong>{activeProject.concurrency} 路</strong></div>
                                </div>
                                <div className="dw-confirm-actions">
                                    <button type="button" className="dw-btn" onClick={() => setConfirmAction(null)}>取消</button>
                                    <button
                                        type="button"
                                        className="dw-btn is-primary"
                                        onClick={() => {
                                            setConfirmAction(null);
                                            handleRunBatchStage();
                                        }}
                                    >
                                        <Play size={13} /> 确认开始出图
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}

            {preview && createPortal(
                <LightboxHost
                    item={preview.item}
                    openingMotion={preview.motion}
                    quickOpen
                    showPromptCopy={false}
                    onClose={() => setPreview(null)}
                    toastLoading={toastLoading}
                    toastSuccess={toastSuccess}
                    toastError={toastError}
                    removeToast={removeToast}
                />,
                document.body,
            )}
        </div>,
        host,
    );
}
