import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { createPortal } from 'react-dom';
import {
    ArrowDown,
    ArrowLeft,
    ArrowRight,
    ArrowUp,
    Check,
    ChevronDown,
    ChevronUp,
    Copy,
    Download,
    FileSpreadsheet,
    FolderOpen,
    ImagePlus,
    Layers,
    Loader2,
    Pause,
    Play,
    Plus,
    RefreshCw,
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
import { studioGenerationOptions } from '../../app/studioShell/studioGeneration';
import { motionCanvasAssets, motionHistoryAsset, readMotionAssetFile, type MotionAsset } from '../../app/studioShell/studioMotionAssets';
import { setStudioBusy } from '../../app/studioShell/studioActivity';
import { useStudioContentTheme } from '../../app/studioShell/studioContentTheme';
import { LightboxHost, preloadLightbox } from '../../app/LightboxHost';
import { StudioGenerationMedia, studioHistoryImageEntry, studioMediaPreview } from '../../app/studioShell/StudioGenerationMedia';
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
import { buildDeterministicFallbackPrompt } from './detailWorkflowPrompts';
import {
    buildCanvasSendHistoryItems,
    downloadDetailProjectZip,
    generateBatchInitialPromptsWithAi,
    resolveDetailWorkflowConfigUrl,
    resolveEffectiveScreenChannel,
    rewriteScreenPromptWithAi,
    runDetailWorkflowQueue,
    runStage1AuditWithAi,
} from './detailWorkflowRuntime';
import {
    DETAIL_CONCURRENCY_OPTIONS,
    DETAIL_SCREEN_RATIOS,
    DETAIL_SOURCE_LABEL,
    STYLE_PRESET_META,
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
    resolveScreenCards,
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
    const [selectedScreenId, setSelectedScreenId] = useState<string>(() => activeProject.screens[0]?.id ?? '');
    const [kindFilter, setKindFilter] = useState<'all' | DetailScreenKind>('all');
    const [dockExpanded, setDockExpanded] = useState(true);
    const [showCompRefs, setShowCompRefs] = useState(false);
    const [showChannelOverride, setShowChannelOverride] = useState(false);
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
    const stopQueueRef = useRef(false);
    const ownerRef = useRef(`detail-workflow-${crypto.randomUUID()}`);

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

    const filteredScreens = useMemo(
        () => kindFilter === 'all' ? activeProject.screens : activeProject.screens.filter((s) => s.kind === kindFilter),
        [activeProject.screens, kindFilter],
    );
    const activeScreen = useMemo(
        () => activeProject.screens.find((s) => s.id === selectedScreenId) ?? activeProject.screens[0],
        [activeProject.screens, selectedScreenId],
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
        } catch {
            notify('详情页工坊草稿保存失败，请检查本地存储空间。', 'warn');
        }
    };

    useEffect(() => {
        persistNow();
    }, [storeState]);

    useEffect(() => registerCacheDirectorySaver(async () => {
        if (queueRunning) throw new Error('详情页工坊正在批量出图，请先暂停再切换存储位置。');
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
            return;
        }
        let mounted = true;
        void loadAllHistoryPages({ mediaType: 'image' })
            .then((page) => { if (mounted) setOlderHistory(page.items); })
            .catch(() => {});
        return () => { mounted = false; };
    }, [active, host, revision]);

    useEffect(() => {
        if (activeProject && !activeProject.screens.some((s) => s.id === selectedScreenId)) {
            setSelectedScreenId(activeProject.screens[0]?.id ?? '');
        }
    }, [activeProject, selectedScreenId]);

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
        setSelectedScreenId(next.screens[0]?.id ?? '');
        notify(`已新建项目「${next.name}」`);
    };

    const handleDuplicateProject = () => {
        const dup = duplicateDetailWorkflowProject(activeProject);
        setStoreState((prev) => ({ activeProjectId: dup.id, projects: [dup, ...prev.projects] }));
        setSelectedScreenId(dup.screens[0]?.id ?? '');
        notify(`已复制为「${dup.name}」`);
    };

    const handleDeleteProject = () => {
        if (storeState.projects.length <= 1) {
            notify('至少保留 1 个详情页项目。', 'warn');
            return;
        }
        const rest = storeState.projects.filter((p) => p.id !== activeProject.id);
        setStoreState({ activeProjectId: rest[0].id, projects: rest });
        setSelectedScreenId(rest[0].screens[0]?.id ?? '');
    };

    const handleExportJson = () => {
        const blob = new Blob([JSON.stringify(activeProject, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${activeProject.name.replace(/[<>:"/\\|?*]/g, '-')}.detail-workflow.json`;
        link.click();
        URL.revokeObjectURL(url);
    };

    const handleImportJson = async (file: File) => {
        try {
            const raw = JSON.parse(await file.text());
            const parsed = parseDetailWorkflowState({ activeProjectId: raw.id, projects: [raw] });
            const imported = parsed.projects[0];
            setStoreState((prev) => ({ activeProjectId: imported.id, projects: [imported, ...prev.projects] }));
            setSelectedScreenId(imported.screens[0]?.id ?? '');
            notify(`已导入项目「${imported.name}」`);
        } catch {
            notify('导入 JSON 失败，请确认文件为详情页工坊导出的项目文件。', 'warn');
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
        toastSuccess('已导出全套提示词总案 (.md)');
    };

    const appendCardMedia = (media: InteriorMedia) => {
        const cardId = crypto.randomUUID();
        patchProject(activeProject.id, (p) => {
            const nextCard = {
                id: cardId,
                title: media.name.replace(/\.[^.]+$/, '').slice(0, 20) || `设定卡${p.cards.length + 1}`,
                anchorNote: '',
                media,
            };
            const nextCards = [...p.cards, nextCard];
            return {
                ...p,
                cards: nextCards,
                // 新项目前 1~2 张设定卡默认勾给尚未选卡的屏，省去手动重复勾选。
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
            setDockExpanded(true);
            notify(`已添加 ${files.length} 张设定卡`);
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
                setDockExpanded(true);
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
            const firstCardId = activeProject.cards[0]?.id;
            let nextScreens = parsed.suggestedScreens.map((s) => (
                firstCardId && !s.cardIds.length ? { ...s, cardIds: [firstCardId] } : s
            ));
            let auditSummary = `已从「${parsed.fileName}」提取 ${parsed.rows.length} 行文案与 ${parsed.extractedRefs.length} 张内嵌图（已隔离在参考区）。`;
            let productAnchor = activeProject.productAnchor;
            let physicsRedlines = activeProject.physicsRedlines;

            if (globalChatModel && parsed.rawSheetDigest.trim()) {
                setBusyLabel('正在调用分析模型执行 5 项排雷与拆屏…');
                try {
                    const audit = await runStage1AuditWithAi(activeProject, parsed.rawSheetDigest, globalChatModel);
                    auditSummary = audit.auditSummary;
                    if (audit.productAnchor) productAnchor = audit.productAnchor;
                    if (audit.physicsRedlines) physicsRedlines = audit.physicsRedlines;
                    if (audit.screens.length) {
                        nextScreens = audit.screens.map((draft) => createScreenItem({
                            ...draft,
                            cardIds: firstCardId ? [firstCardId] : [],
                        }));
                    }
                } catch (error) {
                    parsed.warnings.push(`AI 排雷跳过（已保留本地拆屏）：${sanitizeGenerationApiErrorMessage(error instanceof Error ? error.message : String(error))}`);
                }
            }

            patchProject(activeProject.id, (p) => ({
                ...p,
                productAnchor,
                physicsRedlines,
                auditSummary,
                competitorRefs: [...p.competitorRefs, ...parsed.extractedRefs],
                screens: nextScreens.length ? nextScreens : p.screens,
            }));
            if (nextScreens[0]) setSelectedScreenId(nextScreens[0].id);
            if (parsed.extractedRefs.length) {
                setDockExpanded(true);
                setShowCompRefs(true);
            }
            notify([auditSummary, ...parsed.warnings].join(' '), parsed.warnings.length ? 'warn' : 'info');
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
        notify('已将参考图移入设定卡垫图坞，请及时填写锁机锚点。');
    };

    const handleGenerateAllInitialPrompts = async () => {
        const missing = activeProject.screens.filter((s) => !getActivePromptVersion(s)?.prompt.trim());
        const targets = missing.length ? missing : activeProject.screens;
        if (!targets.length) return;

        if (!globalChatModel) {
            patchProject(activeProject.id, (p) => ({
                ...p,
                screens: p.screens.map((s) => (
                    targets.some((t) => t.id === s.id)
                        ? addPromptVersion(s, {
                            prompt: buildDeterministicFallbackPrompt(p, s),
                            source: 'initial',
                            changeSummary: '本地 7 段式初版模板',
                            mode: 'full',
                        })
                        : s
                )),
            }));
            notify(`未配置分析模型，已用本地 7 段式骨架生成 ${targets.length} 屏初版提示词。`);
            return;
        }

        setBusyLabel(`准备编写 ${targets.length} 屏初版提示词…`);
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
                            const prompt = map.get(s.id);
                            if (!prompt) return s;
                            return addPromptVersion(s, {
                                prompt,
                                source: 'initial',
                                changeSummary: 'AI 一键初版（7段式）',
                                mode: 'full',
                            });
                        }),
                    }));
                },
            });
            if (failedIds.length > 0) {
                patchProject(activeProject.id, (p) => ({
                    ...p,
                    screens: p.screens.map((s) => (
                        failedIds.includes(s.id)
                            ? addPromptVersion(s, {
                                prompt: buildDeterministicFallbackPrompt(p, s),
                                source: 'initial',
                                changeSummary: '兜底 7 段式模板（AI 失败）',
                                mode: 'full',
                            })
                            : s
                    )),
                }));
            }
            notify(`已生成 ${succeeded} 屏 AI 提示词${failedIds.length ? `，${failedIds.length} 屏已用本地模板兜底` : ''}。`);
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
            notify('请先生成或选择一张待诊断的成图，再点「带图诊断并重写」。', 'warn');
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
            const baseImageUrl = baseItem?.originalUrl || baseItem?.url;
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
            notify('请先在顶部「设定卡垫图坞」上传至少 1 张产品设定卡（图1）。', 'warn');
            setDockExpanded(true);
            return;
        }
        const needPrompt = targets.filter((s) => !getActivePromptVersion(s)?.prompt.trim());
        const snapshotProject = needPrompt.length
            ? {
                ...activeProject,
                screens: activeProject.screens.map((s) => (
                    needPrompt.some((m) => m.id === s.id)
                        ? addPromptVersion(s, {
                            prompt: buildDeterministicFallbackPrompt(activeProject, s),
                            source: 'initial',
                            changeSummary: '出图前自动填充 7 段式模板',
                            mode: 'full',
                        })
                        : s
                )),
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
        notify(`开始出图队列（共 ${runnableScreens.length} 屏，并发 ${snapshotProject.concurrency}）…`);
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

    const handleRunBatchAll = () => {
        const pending = activeProject.screens.filter((s) => s.status !== 'completed' && !s.retryBlocked);
        if (!pending.length) {
            notify('全部屏已完成，或存在待核对渠道任务（可在单屏手动重跑）。', 'warn');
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

    const handleAddScreen = (kind: DetailScreenKind) => {
        const existingOfKind = activeProject.screens.filter((s) => s.kind === kind).length;
        const code = kind === 'detail'
            ? String(existingOfKind + 1).padStart(2, '0')
            : kind === 'main'
                ? `M${existingOfKind + 1}`
                : `S${existingOfKind + 1}`;
        const screen = createScreenItem({
            code,
            kind,
            title: kind === 'detail' ? `新增详情屏 ${code}` : kind === 'main' ? `新增主图 ${code}` : `新增 SKU ${code}`,
            ratio: kind === 'detail' ? '9:16' : '1:1',
            cardIds: activeProject.cards[0] ? [activeProject.cards[0].id] : [],
        });
        patchProject(activeProject.id, (p) => ({ ...p, screens: [...p.screens, screen] }));
        setSelectedScreenId(screen.id);
    };

    const handleDeleteScreen = (screenId: string) => {
        if (activeProject.screens.length <= 1) {
            notify('至少保留 1 屏。', 'warn');
            return;
        }
        patchProject(activeProject.id, (p) => ({
            ...p,
            screens: p.screens.filter((s) => s.id !== screenId),
        }));
    };

    if (!host) return null;

    const completedCount = activeProject.screens.filter((s) => s.status === 'completed').length;

    return createPortal(
        <div className={`dw-root${isDark ? '' : ' is-light'}`}>
            <input ref={cardInputRef} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => { void handleUploadCards(e.target.files); e.target.value = ''; }} />
            <input ref={extraInputRef} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => { void handleUploadExtraRefs(e.target.files); e.target.value = ''; }} />
            <input ref={xlsxInputRef} type="file" accept=".xlsx,.xls" hidden onChange={(e) => { void handleImportXlsx(e.target.files?.[0] ?? null); e.target.value = ''; }} />
            <input ref={jsonInputRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleImportJson(f); e.target.value = ''; }} />

            {/* 顶部项目与表格导入栏 */}
            <header className="dw-topbar">
                <div className="dw-brand">
                    <Layers size={16} />
                    <span>详情页工坊</span>
                </div>
                <div className="dw-topbar-group">
                    <select
                        className="dw-select"
                        aria-label="切换详情页项目"
                        value={activeProject.id}
                        onChange={(e) => setStoreState((prev) => ({ ...prev, activeProjectId: e.target.value }))}
                    >
                        {storeState.projects.map((p) => (
                            <option key={p.id} value={p.id}>{p.name}（{p.screens.length}屏）</option>
                        ))}
                    </select>
                    <input
                        className="dw-input"
                        style={{ width: 150 }}
                        aria-label="项目名称"
                        value={activeProject.name}
                        onChange={(e) => patchProject(activeProject.id, (p) => ({ ...p, name: e.target.value }))}
                        placeholder="产品/项目名称"
                    />
                    <button type="button" className="dw-btn is-icon" title="新建项目" aria-label="新建项目" onClick={handleNewProject}><Plus size={14} /></button>
                    <button type="button" className="dw-btn is-icon" title="复制项目" aria-label="复制项目" onClick={handleDuplicateProject}><Copy size={13} /></button>
                    <button type="button" className="dw-btn is-icon is-danger" title="删除项目" aria-label="删除项目" onClick={handleDeleteProject}><Trash2 size={13} /></button>
                </div>

                <div className="dw-topbar-spacer" />

                <div className="dw-topbar-group">
                    <select
                        className="dw-select"
                        aria-label="视觉风格预设"
                        value={activeProject.stylePreset}
                        onChange={(e) => patchProject(activeProject.id, (p) => ({ ...p, stylePreset: e.target.value as DetailStylePreset }))}
                    >
                        {(Object.keys(STYLE_PRESET_META) as DetailStylePreset[]).map((key) => (
                            <option key={key} value={key}>{STYLE_PRESET_META[key].label}</option>
                        ))}
                    </select>
                    <button type="button" className="dw-btn" disabled={Boolean(busyLabel)} onClick={() => xlsxInputRef.current?.click()}>
                        <FileSpreadsheet size={14} /> 导入 .xlsx 需求表
                    </button>
                    <button type="button" className="dw-btn is-sm" title="导入项目 JSON" onClick={() => jsonInputRef.current?.click()}>导入JSON</button>
                    <button type="button" className="dw-btn is-sm" title="导出项目 JSON" onClick={handleExportJson}>导出JSON</button>
                    <button type="button" className="dw-btn is-sm" title="导出全套提示词总案 Markdown" onClick={handleExportPromptsMd}>导出总案.md</button>
                </div>
            </header>

            {/* 全局模型与生图渠道条（100% 复用画布原生渠道与网关组） */}
            <div className="dw-channel-bar">
                <span className="dw-channel-label">分析模型</span>
                <div className="dw-dropdown-wrap">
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

                <span className="dw-channel-label" style={{ marginLeft: 8 }}>默认生图渠道</span>
                <div className="dw-dropdown-wrap">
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
                    className="dw-select"
                    aria-label="默认分辨率"
                    value={globalResOptions.includes(activeProject.globalResolution) ? activeProject.globalResolution : globalResOptions[0]}
                    onChange={(e) => patchProject(activeProject.id, (p) => ({ ...p, globalResolution: e.target.value }))}
                >
                    {globalResOptions.map((res) => <option key={res} value={res}>{res}</option>)}
                </select>
                <span className="dw-channel-label">并发</span>
                <select
                    className="dw-select"
                    aria-label="一键出图并发档位"
                    value={activeProject.concurrency}
                    onChange={(e) => patchProject(activeProject.id, (p) => ({ ...p, concurrency: Number(e.target.value) as DetailConcurrency }))}
                >
                    {DETAIL_CONCURRENCY_OPTIONS.map((c) => <option key={c} value={c}>{c} 路</option>)}
                </select>
                <span className="dw-badge is-ok" style={{ marginLeft: 'auto' }}>已完成 {completedCount}/{activeProject.screens.length}</span>
            </div>

            {(busyLabel || notice) && (
                <div className={`dw-notice${noticeKind === 'warn' ? ' is-warn' : ''}`}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        {busyLabel && <Loader2 size={13} className="animate-spin" />}
                        {busyLabel || notice}
                    </span>
                    {!busyLabel && notice && (
                        <button type="button" className="dw-btn is-icon is-sm" aria-label="关闭提示" onClick={() => setNotice('')}><X size={12} /></button>
                    )}
                </div>
            )}

            {/* 常驻 图1~图4 设定卡垫图坞 */}
            <section className="dw-dock">
                <div className="dw-dock-head" onClick={() => setDockExpanded((v) => !v)}>
                    <span className="dw-dock-title">
                        <ImagePlus size={14} /> 设定卡垫图坞（图1~图{Math.max(4, activeProject.cards.length)}）
                    </span>
                    <span className="dw-badge is-accent">已上传 {activeProject.cards.length} 张</span>
                    {activeProject.competitorRefs.length > 0 && (
                        <span className="dw-badge is-warn">隔离参考图 {activeProject.competitorRefs.length} 张</span>
                    )}
                    <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }} onClick={(e) => e.stopPropagation()}>
                        <button type="button" className="dw-btn is-sm" onClick={() => cardInputRef.current?.click()}><Upload size={12} /> 上传设定卡</button>
                        <button type="button" className="dw-btn is-sm" onClick={() => { setPickerTab('canvas'); setPickerTarget('card'); }}><FolderOpen size={12} /> 画布/历史选图</button>
                        <button type="button" className="dw-btn is-icon is-sm" aria-label="折叠垫图坞" onClick={() => setDockExpanded((v) => !v)}>
                            {dockExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        </button>
                    </div>
                </div>

                {dockExpanded && (
                    <div className="dw-dock-body">
                        <div className="dw-card-strip">
                            {activeProject.cards.length === 0 ? (
                                <div className="dw-muted" style={{ padding: '12px 4px' }}>
                                    尚未上传自有产品设定卡。点击右上「上传设定卡」或「画布/历史选图」锁定真机外观（图1 主机六视图 / 图2 接口与屏幕 / 图3 配件卡 / 图4 细节卡）。
                                </div>
                            ) : (
                                activeProject.cards.map((card, idx) => (
                                    <div key={card.id} className="dw-ref-card">
                                        <div className="dw-ref-card-thumb">
                                            <MediaThumb media={card.media} alt={card.title} />
                                            <span className="dw-ref-slot-tag">图{idx + 1}</span>
                                        </div>
                                        <input
                                            className="dw-input"
                                            value={card.title}
                                            placeholder={`设定卡 ${idx + 1}`}
                                            onChange={(e) => patchProject(activeProject.id, (p) => ({
                                                ...p,
                                                cards: p.cards.map((c) => (c.id === card.id ? { ...c, title: e.target.value } : c)),
                                            }))}
                                        />
                                        <input
                                            className="dw-input"
                                            value={card.anchorNote}
                                            placeholder="锁定锚点（如：红色船型开关）"
                                            onChange={(e) => patchProject(activeProject.id, (p) => ({
                                                ...p,
                                                cards: p.cards.map((c) => (c.id === card.id ? { ...c, anchorNote: e.target.value } : c)),
                                            }))}
                                        />
                                        <div className="dw-ref-card-actions">
                                            <button
                                                type="button"
                                                className="dw-btn is-icon is-sm"
                                                title="左移"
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
                                                title="右移"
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
                                                title="移除设定卡"
                                                onClick={() => patchProject(activeProject.id, (p) => ({
                                                    ...p,
                                                    cards: p.cards.filter((c) => c.id !== card.id),
                                                    screens: p.screens.map((s) => ({ ...s, cardIds: s.cardIds.filter((id) => id !== card.id) })),
                                                }))}
                                            ><Trash2 size={11} /></button>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>

                        <div className="dw-anchor-row">
                            <div className="dw-anchor-box">
                                <label>真机外观硬锁定锚点（每屏自动注入）</label>
                                <input
                                    className="dw-input"
                                    value={activeProject.productAnchor}
                                    placeholder="例如：哑光炭灰立式扁盒主机、双风扇、红色船型开关、正面清晰铭牌…"
                                    onChange={(e) => patchProject(activeProject.id, (p) => ({ ...p, productAnchor: e.target.value }))}
                                />
                            </div>
                            <div className="dw-anchor-box">
                                <label>物理因果与防错红线（每屏强制约束）</label>
                                <input
                                    className="dw-input"
                                    value={activeProject.physicsRedlines}
                                    placeholder="例如：正面遮挡背面进水口、工作态开关-端压平、禁竞品标与参考图白框…"
                                    onChange={(e) => patchProject(activeProject.id, (p) => ({ ...p, physicsRedlines: e.target.value }))}
                                />
                            </div>
                        </div>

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
                )}
            </section>

            {/* 主体：左侧屏序栏 + 右侧单屏精修台 */}
            <div className="dw-body">
                <aside className="dw-sidebar">
                    <div className="dw-batch-actions">
                        <button type="button" className="dw-btn" disabled={Boolean(busyLabel) || queueRunning} onClick={() => void handleGenerateAllInitialPrompts()}>
                            <Sparkles size={13} /> 一键生成全套初版提示词
                        </button>
                        {queueRunning ? (
                            <button type="button" className="dw-btn is-danger" onClick={() => { stopQueueRef.current = true; notify('正在暂停队列，等待当前进行中的请求返回…'); }}>
                                <Pause size={13} /> 暂停全套出图
                            </button>
                        ) : (
                            <button type="button" className="dw-btn is-primary" disabled={Boolean(busyLabel)} onClick={handleRunBatchAll}>
                                <Play size={13} /> 一键全套出图
                            </button>
                        )}
                        <div className="dw-batch-row">
                            <button type="button" className="dw-btn is-sm" onClick={() => void handleSendToCanvas(activeProject.screens)}>
                                <Send size={12} /> 投到画布
                            </button>
                            <button type="button" className="dw-btn is-sm" disabled={Boolean(busyLabel)} onClick={() => void handleDownloadZip()}>
                                <Download size={12} /> 导出 ZIP
                            </button>
                        </div>
                    </div>

                    <div className="dw-filter-tabs">
                        {(['all', 'detail', 'main', 'sku'] as const).map((tab) => (
                            <button
                                key={tab}
                                type="button"
                                className={`dw-btn is-sm${kindFilter === tab ? ' is-active' : ''}`}
                                onClick={() => setKindFilter(tab)}
                            >
                                {tab === 'all' ? '全部' : tab === 'detail' ? '详情' : tab === 'main' ? '主图' : 'SKU'}
                            </button>
                        ))}
                    </div>

                    <div className="dw-screen-list">
                        {filteredScreens.map((screen) => {
                            const thumbItem = (screen.approvedHistoryId && historyById.get(screen.approvedHistoryId))
                                || screen.historyIds.map((id) => historyById.get(id)).find((i) => i?.status === 'completed');
                            const activeVer = getActivePromptVersion(screen);
                            return (
                                <button
                                    key={screen.id}
                                    type="button"
                                    className={`dw-screen-row${activeScreen?.id === screen.id ? ' is-active' : ''}`}
                                    onClick={() => setSelectedScreenId(screen.id)}
                                >
                                    <div className="dw-screen-thumb">
                                        {thumbItem?.url ? <img src={thumbItem.url} alt={screen.title} loading="lazy" /> : screen.code}
                                    </div>
                                    <div className="dw-screen-info">
                                        <span className="dw-screen-title">{screen.code} · {screen.title}</span>
                                        <span className="dw-screen-meta">
                                            <span className={`dw-status-dot is-${screen.status}`} />
                                            <span>{screen.ratio}</span>
                                            {activeVer && <span>V{activeVer.versionNumber}</span>}
                                            {screen.overrideModelId && <span className="dw-badge is-accent">独立渠道</span>}
                                        </span>
                                    </div>
                                </button>
                            );
                        })}
                        <div className="dw-batch-row" style={{ marginTop: 8 }}>
                            <button type="button" className="dw-btn is-sm" onClick={() => handleAddScreen('detail')}><Plus size={11} /> 详情屏</button>
                            <button type="button" className="dw-btn is-sm" onClick={() => handleAddScreen('main')}><Plus size={11} /> 主图/SKU</button>
                        </div>
                    </div>
                </aside>

                <main className="dw-editor">
                    {activeScreen && (
                        <>
                            {/* 屏元信息 */}
                            <section className="dw-section">
                                <div className="dw-section-head">
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', flex: 1 }}>
                                        <input
                                            className="dw-input"
                                            style={{ width: 58, fontWeight: 600 }}
                                            aria-label="屏序编号"
                                            value={activeScreen.code}
                                            onChange={(e) => patchScreen(activeProject.id, activeScreen.id, (s) => ({ ...s, code: e.target.value }))}
                                        />
                                        <input
                                            className="dw-input"
                                            style={{ minWidth: 180, flex: '1 1 200px', fontWeight: 600 }}
                                            aria-label="屏标题"
                                            value={activeScreen.title}
                                            onChange={(e) => patchScreen(activeProject.id, activeScreen.id, (s) => ({ ...s, title: e.target.value }))}
                                        />
                                        <select
                                            className="dw-select"
                                            aria-label="屏类型"
                                            value={activeScreen.kind}
                                            onChange={(e) => patchScreen(activeProject.id, activeScreen.id, (s) => ({ ...s, kind: e.target.value as DetailScreenKind }))}
                                        >
                                            <option value="detail">详情屏</option>
                                            <option value="main">主图</option>
                                            <option value="sku">SKU</option>
                                        </select>
                                        <select
                                            className="dw-select"
                                            aria-label="画幅比例"
                                            value={activeScreen.ratio}
                                            onChange={(e) => patchScreen(activeProject.id, activeScreen.id, (s) => ({ ...s, ratio: e.target.value as DetailScreenRatio }))}
                                        >
                                            {DETAIL_SCREEN_RATIOS.map((r) => <option key={r} value={r}>{r}</option>)}
                                        </select>
                                    </div>
                                    <div style={{ display: 'flex', gap: 4 }}>
                                        <button type="button" className="dw-btn is-icon is-sm" title="上移" onClick={() => patchProject(activeProject.id, (p) => ({ ...p, screens: moveScreenOrder(p.screens, activeScreen.id, -1) }))}><ArrowUp size={12} /></button>
                                        <button type="button" className="dw-btn is-icon is-sm" title="下移" onClick={() => patchProject(activeProject.id, (p) => ({ ...p, screens: moveScreenOrder(p.screens, activeScreen.id, 1) }))}><ArrowDown size={12} /></button>
                                        <button type="button" className="dw-btn is-icon is-sm is-danger" title="删除本屏" onClick={() => handleDeleteScreen(activeScreen.id)}><Trash2 size={12} /></button>
                                    </div>
                                </div>
                                <div className="dw-anchor-row">
                                    <div className="dw-anchor-box">
                                        <label>文案 / 卖点要求</label>
                                        <textarea className="dw-textarea" rows={2} value={activeScreen.copyText} onChange={(e) => patchScreen(activeProject.id, activeScreen.id, (s) => ({ ...s, copyText: e.target.value }))} placeholder="输入本屏需要体现的标题、卖点或参数说明…" />
                                    </div>
                                    <div className="dw-anchor-box">
                                        <label>后期 PS / Logo / 留白要求</label>
                                        <textarea className="dw-textarea" rows={2} value={activeScreen.leaveBlankNote} onChange={(e) => patchScreen(activeProject.id, activeScreen.id, (s) => ({ ...s, leaveBlankNote: e.target.value }))} placeholder="例如：左上预留 35% 干净天空留白；检测报告框留白不编造参数…" />
                                    </div>
                                </div>
                            </section>

                            <div className="dw-editor-grid">
                                {/* 左列：可视化垫图 UI + 提示词与三模式重写 */}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
                                    <section className="dw-section">
                                        <div className="dw-section-head">
                                            <span className="dw-section-title">本屏垫图顺序（点击开关 · 拖拽/左右键排序）</span>
                                            <div style={{ display: 'flex', gap: 6 }}>
                                                <button type="button" className="dw-btn is-sm" onClick={() => extraInputRef.current?.click()}><Upload size={11} /> 补挂实拍图</button>
                                                <button type="button" className="dw-btn is-sm" onClick={() => { setPickerTab('canvas'); setPickerTarget('extra'); }}><FolderOpen size={11} /> 从画布选</button>
                                            </div>
                                        </div>
                                        {activeProject.cards.length === 0 ? (
                                            <div className="dw-muted">请先在顶部「设定卡垫图坞」上传产品设定卡。</div>
                                        ) : (
                                            <div className="dw-pad-grid">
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
                                                        >
                                                            <div className="dw-pad-card-thumb">
                                                                <MediaThumb media={card.media} alt={card.title} />
                                                                {selected && <span className="dw-pad-order-badge">图{orderIdx + 1}</span>}
                                                            </div>
                                                            <span className="dw-screen-title" title={card.title}>{card.title}</span>
                                                            {selected && (
                                                                <div style={{ display: 'flex', gap: 4 }} onClick={(e) => e.stopPropagation()}>
                                                                    <button type="button" className="dw-btn is-icon is-sm" disabled={orderIdx === 0} onClick={() => patchScreen(activeProject.id, activeScreen.id, (s) => moveScreenCardStep(s, card.id, -1))}><ArrowLeft size={10} /></button>
                                                                    <button type="button" className="dw-btn is-icon is-sm" disabled={orderIdx === activeScreen.cardIds.length - 1} onClick={() => patchScreen(activeProject.id, activeScreen.id, (s) => moveScreenCardStep(s, card.id, 1))}><ArrowRight size={10} /></button>
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                        {activeScreen.extraRefs.length > 0 && (
                                            <div className="dw-pad-grid">
                                                {activeScreen.extraRefs.map((ref, idx) => (
                                                    <div key={`${ref.name}-${idx}`} className="dw-pad-card is-selected">
                                                        <div className="dw-pad-card-thumb">
                                                            <MediaThumb media={ref} alt={ref.name} />
                                                            <span className="dw-pad-order-badge">图{screenCards.length + idx + 1}</span>
                                                        </div>
                                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                                                            <span className="dw-muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>补图{idx + 1}</span>
                                                            <button type="button" className="dw-btn is-icon is-sm is-danger" onClick={() => patchScreen(activeProject.id, activeScreen.id, (s) => ({ ...s, extraRefs: s.extraRefs.filter((_, i) => i !== idx) }))}><X size={10} /></button>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </section>

                                    <section className="dw-section">
                                        <div className="dw-section-head">
                                            <span className="dw-section-title">单屏提示词与版本</span>
                                            <div className="dw-version-bar">
                                                {activeScreen.versions.map((ver) => (
                                                    <button
                                                        key={ver.id}
                                                        type="button"
                                                        className={`dw-btn is-sm${activeVersion?.id === ver.id ? ' is-active' : ''}`}
                                                        title={ver.changeSummary}
                                                        onClick={() => patchScreen(activeProject.id, activeScreen.id, (s) => switchPromptVersion(s, ver.id))}
                                                    >
                                                        V{ver.versionNumber} · {DETAIL_SOURCE_LABEL[ver.source]}
                                                    </button>
                                                ))}
                                                <button
                                                    type="button"
                                                    className="dw-btn is-sm"
                                                    onClick={() => patchScreen(activeProject.id, activeScreen.id, (s) => addPromptVersion(s, {
                                                        prompt: activeVersion?.prompt || buildDeterministicFallbackPrompt(activeProject, s),
                                                        source: 'manual',
                                                        changeSummary: '新建手动副本',
                                                        mode: 'full',
                                                    }))}
                                                ><Plus size={11} /> 新版本</button>
                                            </div>
                                        </div>

                                        {activeVersion?.mode === 'single-point-edit' && (
                                            <span className="dw-badge is-warn">当前版本为「单点局部精修」模式：生图时会自动把选中的成图锁为图1底图</span>
                                        )}
                                        {activeVersion?.diagnosis && (
                                            <div className="dw-diagnosis-box">
                                                <strong>上轮 6 维诊断：</strong>{'\n'}{activeVersion.diagnosis}
                                            </div>
                                        )}

                                        <textarea
                                            className="dw-textarea"
                                            rows={10}
                                            aria-label="单屏生图提示词"
                                            value={activeVersion?.prompt ?? ''}
                                            placeholder="点击左侧「一键生成全套初版提示词」，或直接在此手写 7 段式提示词…"
                                            onChange={(e) => patchScreen(activeProject.id, activeScreen.id, (s) => updateActivePromptText(s, e.target.value))}
                                        />

                                        <input
                                            className="dw-input"
                                            value={rewriteNote}
                                            onChange={(e) => setRewriteNote(e.target.value)}
                                            placeholder="一句话修改意见（如：主机放大到占宽75%，红色开关按到-端开机，去掉右侧多余水管）"
                                        />

                                        <div className="dw-rewrite-actions">
                                            <button type="button" className="dw-btn" disabled={Boolean(busyLabel)} onClick={() => void handleRewriteScreen('rewrite-full')}>
                                                <RefreshCw size={12} /> 重写本屏提示词
                                            </button>
                                            <button type="button" className="dw-btn" disabled={Boolean(busyLabel)} onClick={() => void handleRewriteScreen('diagnose-rewrite')}>
                                                <Wand2 size={12} /> 带图诊断并重写
                                            </button>
                                            <button type="button" className="dw-btn" disabled={Boolean(busyLabel)} onClick={() => void handleRewriteScreen('single-point-edit')}>
                                                <Sparkles size={12} /> 主体满意 · 生成单点精修词
                                            </button>
                                        </div>
                                    </section>
                                </div>

                                {/* 右列：单屏渠道覆盖 + 出图控制与成图对比 */}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
                                    <section className="dw-section">
                                        <div className="dw-section-head">
                                            <span className="dw-section-title">
                                                生图渠道：{screenChannel.model?.modelName || '未选模型'}
                                                <span className="dw-badge">{screenChannel.resolution}</span>
                                                {screenChannel.overridden && <span className="dw-badge is-accent">本屏覆盖</span>}
                                            </span>
                                            <button type="button" className="dw-btn is-sm" onClick={() => setShowChannelOverride((v) => !v)}>
                                                {showChannelOverride ? '收起覆盖' : '单独换渠道'}
                                            </button>
                                        </div>

                                        {showChannelOverride && (
                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                                                <div className="dw-dropdown-wrap">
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
                                                        menuPlacement="below"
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
                                                <button type="button" className="dw-btn is-sm" onClick={() => patchScreen(activeProject.id, activeScreen.id, (s) => ({ ...s, overrideModelId: undefined, overridePlatformGroup: undefined, overrideResolution: undefined }))}>恢复沿用全局</button>
                                            </div>
                                        )}

                                        {activeScreen.errorMsg && (
                                            <div className="dw-diagnosis-box" style={{ borderColor: 'rgba(239,68,68,0.45)', background: 'rgba(239,68,68,0.1)' }}>
                                                {activeScreen.errorMsg}
                                            </div>
                                        )}

                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                                            <button type="button" className="dw-btn is-primary" disabled={queueRunning || Boolean(busyLabel)} onClick={handleRunSingleScreen}>
                                                <Play size={13} /> {activeVersion?.mode === 'single-point-edit' ? '基于当前图执行单点精修' : '仅生成本屏'}
                                            </button>
                                            <button type="button" className="dw-btn" disabled={!focusedHistoryItem || focusedHistoryItem.status !== 'completed'} onClick={() => void handleSendToCanvas([activeScreen])}>
                                                <Send size={13} /> 投到画布
                                            </button>
                                            {focusedHistoryItem && focusedHistoryItem.status === 'completed' && activeScreen.approvedHistoryId !== focusedHistoryItem.id && (
                                                <button type="button" className="dw-btn" onClick={() => patchScreen(activeProject.id, activeScreen.id, (s) => ({ ...s, approvedHistoryId: focusedHistoryItem.id }))}>
                                                    <Check size={13} /> 设为本屏定稿
                                                </button>
                                            )}
                                        </div>

                                        <div className="dw-preview-stage">
                                            {focusedHistoryItem?.url ? (
                                                <button
                                                    type="button"
                                                    style={{ border: 0, background: 'transparent', padding: 0, cursor: 'zoom-in', display: 'flex', alignItems: 'center', justifyContent: 'center', maxWidth: '100%', maxHeight: '100%' }}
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
                                                    <img src={focusedHistoryItem.url} alt={activeScreen.title} />
                                                </button>
                                            ) : (
                                                <span className="dw-muted">
                                                    {activeScreen.status === 'generating'
                                                        ? '正在生图中，请稍候…'
                                                        : '本屏尚无成图，点击「仅生成本屏」或左侧「一键全套出图」'}
                                                </span>
                                            )}
                                        </div>

                                        {screenHistoryItems.length > 0 && (
                                            <div className="dw-history-strip">
                                                {screenHistoryItems.map((item) => (
                                                    <button
                                                        key={item.id}
                                                        type="button"
                                                        className={`dw-history-thumb${focusedHistoryItem?.id === item.id ? ' is-selected' : ''}${activeScreen.approvedHistoryId === item.id ? ' is-approved' : ''}`}
                                                        onClick={() => setSelectedHistoryIdByScreen((prev) => ({ ...prev, [activeScreen.id]: item.id }))}
                                                        title={item.status === 'failed' ? item.errorMsg : `点击预览 · ${item.modelName || ''}`}
                                                    >
                                                        {item.url ? <img src={item.url} alt="" loading="lazy" /> : <span className="dw-muted">{item.status === 'failed' ? '失败' : '…'}</span>}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </section>
                                </div>
                            </div>
                        </>
                    )}
                </main>
            </div>

            {/* 画布 / 历史素材选择弹窗 */}
            <dialog ref={pickerDialogRef} className="dw-dialog" onCancel={() => setPickerTarget(null)}>
                <div className="dw-section-head">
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
                                ? <StudioGenerationMedia entry={studioHistoryImageEntry(asset.history)} thumbnailOnly={isTauriEnvironment()} />
                                : asset.thumbnail
                                    ? <img src={asset.thumbnail} alt={asset.name} loading="lazy" />
                                    : <span className="dw-muted">无预览</span>}
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{asset.name}</span>
                        </button>
                    ))}
                </div>
            </dialog>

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
