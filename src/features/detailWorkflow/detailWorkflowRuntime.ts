import JSZip from 'jszip';
import type { ApiConfig } from '../../config/api.types';
import { isSeedreamApiModel } from '../../config/api.constants';
import { apiConfigManager } from '../../config';
import type { HistoryItem } from '../../types';
import type { EditImageRunner } from '../../app/generation/editImage/editImageExecution';
import { studioGenerationOptions } from '../../app/studioShell/studioGeneration';
import { beginLiveGenerationPoll, endLiveGenerationPoll } from '../../hooks/useGeneration/generationTaskLifecycle';
import { isGlobalOssUploadEnabled } from '../../utils/globalOssMaterial';
import { persistHistoryToStorage } from '../../utils/historyPersistence';
import { isTauriEnvironment } from '../../utils/tauriProxy';
import { createHistoryTimeFields } from '../../utils/historySort';
import { sanitizeGenerationApiErrorMessage } from '../../utils/apiGenerationErrorMessage';
import { teachingTag } from '../../utils/teachingMode';
import { commerceModelSettings } from '../commerce/commerce';
import { VisionOutputLimitError, requestCommerceVision } from '../commerce/commerceAnalysis';
import { storeCommerceResult } from '../commerce/commerceRuntime';
import { interiorMediaUrl } from '../interiorDesign/interiorDesignRuntime';
import {
    buildBatchInitialPromptsInstruction,
    buildDiagnoseAndRewritePrompt,
    buildSinglePointEditPrompt,
    buildSingleRewritePrompt,
    buildStage1AuditPrompt,
    parseBatchPromptsResult,
    parseRewritePromptResult,
    parseStage1AuditResult,
    type RewritePromptResult,
    type Stage1AuditResult,
} from './detailWorkflowPrompts';
import {
    buildPromptsMarkdownExport,
    formatCanvasSendPrompt,
    getActivePromptVersion,
    resolveScreenCards,
} from './detailWorkflowStore';
import type {
    DetailPromptVersion,
    DetailScreenItem,
    DetailWorkflowProject,
} from './detailWorkflowTypes';

export const resolveDetailWorkflowConfigUrl = (config: ApiConfig): ApiConfig => ({
    ...config,
    url: apiConfigManager.getResolvedModelBaseUrl(config.id) || config.url,
});

export interface DetailWorkflowIO {
    resolveMedia: (media: { name: string; width: number; height: number; url: string; assetId?: string }) => Promise<string>;
    storeResult: (url: string, id: string, ratio: string, name?: string) => Promise<Partial<HistoryItem>>;
    persistHistory: (items: HistoryItem[]) => Promise<unknown>;
    callVision: typeof requestCommerceVision;
    useOss: () => boolean;
}

export const defaultDetailWorkflowIO: DetailWorkflowIO = {
    resolveMedia: interiorMediaUrl,
    storeResult: (url, id, ratio, name) => storeCommerceResult(url, id, ratio, name),
    persistHistory: (items) => persistHistoryToStorage(items, { force: true, requireSql: isTauriEnvironment() }),
    callVision: requestCommerceVision,
    useOss: isGlobalOssUploadEnabled,
};

function isHardStopError(error: unknown, message: string): boolean {
    const status = (error as { status?: number })?.status || 0;
    return [401, 402, 403, 415, 429].includes(status)
        || /余额不足|insufficient|unauthorized|api.?key|\b(401|402|403|415|429)\b|quota|鉴权|未授权/i.test(message);
}

/** 根据生图模型能力与全局/单屏覆盖配置，解析最终生效的模型、渠道组与分辨率。 */
export function resolveEffectiveScreenChannel(
    project: DetailWorkflowProject,
    screen: DetailScreenItem,
    models: ApiConfig[],
): { model?: ApiConfig; platformGroup: string; resolution: string; overridden: boolean } {
    const overridden = Boolean(screen.overrideModelId || screen.overridePlatformGroup || screen.overrideResolution);
    const wantedModelId = screen.overrideModelId || project.globalModelId;
    const model = models.find((item) => item.id === wantedModelId)
        || (!wantedModelId ? models.find((item) => item.id === 'nano-banana-2') || models[0] : undefined);
    const platformGroup = screen.overridePlatformGroup ?? project.globalPlatformGroup ?? '';
    const rawRes = screen.overrideResolution || project.globalResolution || '2K';
    if (!model) {
        return { model: undefined, platformGroup, resolution: rawRes, overridden };
    }
    const available = studioGenerationOptions(model).resolutions;
    const resolution = available.includes(rawRes)
        ? rawRes
        : available.find((v) => v.toUpperCase() === '2K') || available[0] || rawRes;
    return { model, platformGroup, resolution, overridden };
}

export async function runStage1AuditWithAi(
    project: DetailWorkflowProject,
    rawSheetDigest: string,
    chatConfig: ApiConfig,
    signal?: AbortSignal,
    io: DetailWorkflowIO = defaultDetailWorkflowIO,
): Promise<Stage1AuditResult> {
    const resolved = resolveDetailWorkflowConfigUrl(chatConfig);
    const prompt = buildStage1AuditPrompt(project, rawSheetDigest);
    const text = await io.callVision(prompt, [], resolved, project.chatPlatformGroup, signal, {
        maxTokens: 6000,
        jsonOutput: true,
    });
    return parseStage1AuditResult(text);
}

export async function generateBatchInitialPromptsWithAi(options: {
    project: DetailWorkflowProject;
    screens: DetailScreenItem[];
    chatConfig: ApiConfig;
    onProgress?: (done: number, total: number, batchLabel: string) => void;
    onBatchResult: (results: Map<string, string>) => void;
    signal?: AbortSignal;
    io?: DetailWorkflowIO;
}): Promise<{ succeeded: number; failedIds: string[] }> {
    const io = options.io ?? defaultDetailWorkflowIO;
    const resolved = resolveDetailWorkflowConfigUrl(options.chatConfig);
    const queue = [...options.screens];
    const total = queue.length;
    let done = 0;
    const failedIds: string[] = [];

    const runChunk = async (chunk: DetailScreenItem[]): Promise<void> => {
        options.signal?.throwIfAborted();
        options.onProgress?.(done, total, `正在编写 ${chunk.map((s) => s.code).join('、')} 屏初版提示词…`);
        const prompt = buildBatchInitialPromptsInstruction(options.project, chunk);
        try {
            const text = await io.callVision(prompt, [], resolved, options.project.chatPlatformGroup, options.signal, {
                maxTokens: 8000,
                jsonOutput: true,
            });
            const map = parseBatchPromptsResult(text);
            if (map.size > 0) {
                options.onBatchResult(map);
                done += map.size;
            }
            const missing = chunk.filter((s) => !map.has(s.id));
            if (missing.length > 0 && chunk.length > 1) {
                for (const single of missing) {
                    await runChunk([single]);
                }
            } else if (missing.length > 0) {
                failedIds.push(...missing.map((s) => s.id));
            }
        } catch (error) {
            if (error instanceof Error && error.name === 'AbortError') throw error;
            if (error instanceof VisionOutputLimitError && chunk.length > 1) {
                const half = Math.ceil(chunk.length / 2);
                await runChunk(chunk.slice(0, half));
                await runChunk(chunk.slice(half));
                return;
            }
            failedIds.push(...chunk.map((s) => s.id));
        }
    };

    for (let i = 0; i < queue.length; i += 4) {
        await runChunk(queue.slice(i, i + 4));
    }
    return { succeeded: done, failedIds };
}

export async function rewriteScreenPromptWithAi(options: {
    mode: 'rewrite-full' | 'diagnose-rewrite' | 'single-point-edit';
    project: DetailWorkflowProject;
    screen: DetailScreenItem;
    currentPrompt: string;
    userInstruction: string;
    chatConfig: ApiConfig;
    baseImageUrl?: string;
    signal?: AbortSignal;
    io?: DetailWorkflowIO;
}): Promise<RewritePromptResult> {
    const io = options.io ?? defaultDetailWorkflowIO;
    const resolved = resolveDetailWorkflowConfigUrl(options.chatConfig);
    const cards = resolveScreenCards(options.project, options.screen);

    if (options.mode === 'diagnose-rewrite') {
        if (!options.baseImageUrl) {
            throw new Error('请先生成或选择一张待诊断成图，再使用「带图诊断并重写」。');
        }
        if (resolved.chatCapabilities?.images === false) {
            throw new Error('当前分析模型不支持图片输入，请在顶部切换支持看图的视觉模型。');
        }
        const cardUrls = await Promise.all([
            ...cards.map((c) => io.resolveMedia(c.media)),
            ...options.screen.extraRefs.map((m) => io.resolveMedia(m)),
        ]);
        const prompt = buildDiagnoseAndRewritePrompt(
            options.project,
            options.screen,
            options.currentPrompt,
            options.userInstruction,
            cardUrls.length > 0,
        );
        const text = await io.callVision(
            prompt,
            [options.baseImageUrl, ...cardUrls],
            resolved,
            options.project.chatPlatformGroup,
            options.signal,
            { maxTokens: 6000, jsonOutput: true, imageDetail: 'high' },
        );
        return parseRewritePromptResult(text);
    }

    const prompt = options.mode === 'single-point-edit'
        ? buildSinglePointEditPrompt(options.project, options.screen, options.currentPrompt, options.userInstruction)
        : buildSingleRewritePrompt(options.project, options.screen, options.currentPrompt, options.userInstruction);
    const text = await io.callVision(prompt, [], resolved, options.project.chatPlatformGroup, options.signal, {
        maxTokens: 6000,
        jsonOutput: true,
    });
    return parseRewritePromptResult(text);
}

export interface ScreenRenderPayload {
    lead: string;
    refImages: string[];
    prompt: string;
    mode: 'full' | 'single-point-edit';
}

export async function buildScreenRenderPayload(options: {
    project: DetailWorkflowProject;
    screen: DetailScreenItem;
    version: DetailPromptVersion;
    historyById: Map<string, HistoryItem>;
    selectedBaseHistoryId?: string;
    io?: DetailWorkflowIO;
}): Promise<ScreenRenderPayload> {
    const io = options.io ?? defaultDetailWorkflowIO;
    const { project, screen, version, historyById } = options;
    const cards = resolveScreenCards(project, screen);
    const resolvedCardUrls = await Promise.all(cards.map((card) => io.resolveMedia(card.media)));
    const resolvedExtraUrls = await Promise.all(screen.extraRefs.map((media) => io.resolveMedia(media)));
    const refUrlList = [...resolvedCardUrls, ...resolvedExtraUrls];

    const rawBody = version.prompt.trim();
    if (!rawBody) {
        throw new Error(`第 ${screen.code} 屏提示词为空，请先生成或填写提示词。`);
    }

    // 单点局部精修：将目标成图锁定为 图1（lead），设定卡顺延为 图2..图N。
    if (version.mode === 'single-point-edit') {
        const baseId = version.baseHistoryId || options.selectedBaseHistoryId || screen.approvedHistoryId;
        const baseItem = baseId ? historyById.get(baseId) : undefined;
        const baseUrl = baseItem?.originalUrl || baseItem?.url;
        if (!baseUrl) {
            throw new Error(`第 ${screen.code} 屏处于单点精修模式，请先选择一张底图。`);
        }
        const mapLines = [
            '图片1（图1）是本次需要局部精修的原成图底图',
            ...cards.map((card, idx) => `图片${idx + 2}（图${idx + 2}）是设定卡「${card.title}」`),
            ...screen.extraRefs.map((_, idx) => `图片${cards.length + idx + 2}（图${cards.length + idx + 2}）是本屏补挂实拍图${idx + 1}`),
        ];
        return {
            lead: baseUrl,
            refImages: refUrlList,
            prompt: `${mapLines.join('，')}。\n${rawBody}`,
            mode: 'single-point-edit',
        };
    }

    // 整屏生成：严格按照本屏已选设定卡顺序上传为 图1..图N。
    let allImages = refUrlList;
    if (!allImages.length) {
        if (project.cards.length > 0) {
            allImages = [await io.resolveMedia(project.cards[0].media)];
        } else {
            throw new Error(`请先在顶部上传至少 1 张产品设定卡（图1），再执行生图。`);
        }
    }
    const orderPrefix = cards.length > 1 || screen.extraRefs.length > 0
        ? [
            ...cards.map((card, idx) => `图片${idx + 1}（图${idx + 1}）是设定卡「${card.title}」`),
            ...screen.extraRefs.map((_, idx) => `图片${cards.length + idx + 1}（图${cards.length + idx + 1}）是本屏补挂实拍图${idx + 1}`),
        ].join('，') + '。下方提示词中的 图1/图2 严格按以上上传顺序理解，切勿带入设定卡白框或标注文字。\n'
        : cards.length === 1
            ? `图片1（图1）是自有真机设定卡「${cards[0].title}」，请严格锁定其外观比例与结构，切勿带入设定卡白框或标注文字。\n`
            : '';
    return {
        lead: allImages[0],
        refImages: allImages.slice(1),
        prompt: `${orderPrefix}${rawBody}`,
        mode: 'full',
    };
}

export interface RunQueueOptions {
    project: DetailWorkflowProject;
    screens: DetailScreenItem[];
    models: ApiConfig[];
    historyById: Map<string, HistoryItem>;
    selectedBaseHistoryIds?: Record<string, string>;
    owner: string;
    runEditImage: EditImageRunner;
    stopped: () => boolean;
    onPublishHistory: (items: HistoryItem[]) => void;
    onScreenUpdate: (screenId: string, patch: Partial<DetailScreenItem>) => void;
    onNotice?: (message: string) => void;
    io?: DetailWorkflowIO;
}

export async function runDetailWorkflowQueue(options: RunQueueOptions): Promise<{
    completed: number;
    failed: number;
    paused: boolean;
}> {
    const io = options.io ?? defaultDetailWorkflowIO;
    const { project, screens, models, historyById } = options;
    if (!screens.length) return { completed: 0, failed: 0, paused: false };

    let hardStopReason = '';
    let completed = 0;
    let failed = 0;
    const stopped = () => Boolean(hardStopReason) || options.stopped();

    const usesSeedream = screens.some((screen) => {
        const { model } = resolveEffectiveScreenChannel(project, screen, models);
        return Boolean(model && isSeedreamApiModel(model.templateId || model.id));
    });
    const effectiveConcurrency = usesSeedream ? 1 : Math.min(3, Math.max(1, project.concurrency || 2));

    for (const screen of screens) {
        options.onScreenUpdate(screen.id, { status: 'queued', errorMsg: undefined });
    }

    const executeOne = async (screen: DetailScreenItem) => {
        if (stopped()) return;
        const version = getActivePromptVersion(screen);
        if (!version || !version.prompt.trim()) {
            failed += 1;
            options.onScreenUpdate(screen.id, { status: 'failed', errorMsg: '提示词为空，已跳过' });
            return;
        }
        const channel = resolveEffectiveScreenChannel(project, screen, models);
        if (!channel.model) {
            failed += 1;
            hardStopReason ||= '未找到可用的生图模型，请在顶部先选择生图渠道。';
            options.onScreenUpdate(screen.id, { status: 'failed', errorMsg: hardStopReason });
            return;
        }
        const resolvedConfig = resolveDetailWorkflowConfigUrl(channel.model);
        const { ratio, resolution: fallbackRes } = commerceModelSettings({ ratio: screen.ratio }, resolvedConfig);
        const availableRes = studioGenerationOptions(resolvedConfig).resolutions;
        const resolution = availableRes.includes(channel.resolution) ? channel.resolution : fallbackRes;

        let payload: ScreenRenderPayload;
        try {
            payload = await buildScreenRenderPayload({
                project,
                screen,
                version,
                historyById,
                selectedBaseHistoryId: options.selectedBaseHistoryIds?.[screen.id],
                io,
            });
        } catch (error) {
            failed += 1;
            const msg = error instanceof Error ? error.message : String(error);
            options.onScreenUpdate(screen.id, { status: 'failed', errorMsg: msg });
            return;
        }

        if (stopped()) return;

        const now = Date.now();
        const itemId = crypto.randomUUID();
        const useOss = io.useOss();
        const row: HistoryItem = {
            id: itemId,
            type: 'image',
            url: '',
            prompt: formatCanvasSendPrompt(screen, version, resolveScreenCards(project, screen)),
            modelName: resolvedConfig.modelName,
            studioTool: 'detail-workflow',
            sourceNodeId: options.owner,
            status: 'generating',
            progress: 0,
            ratio: screen.ratio,
            _globalOssUrlOnly: useOss,
            ...teachingTag(),
            ...createHistoryTimeFields(now),
            apiConfig: { modelId: resolvedConfig.id, baseUrl: resolvedConfig.url, apiKey: '' },
            detailWorkflow: {
                projectId: project.id,
                screenId: screen.id,
                screenCode: screen.code,
                versionId: version.id,
                mode: payload.mode,
            },
        };

        // 提交前落盘 + retryBlocked=true，防止断线/重启导致重复扣费。
        beginLiveGenerationPoll(row.id);
        let receiving = true;
        let remoteSave = Promise.resolve();
        try {
            await io.persistHistory([row]);
            options.onPublishHistory([{ ...row }]);
            options.onScreenUpdate(screen.id, {
                status: 'generating',
                retryBlocked: true,
                errorMsg: undefined,
                historyIds: [...screen.historyIds.filter((id) => id !== row.id), row.id],
            });

            if (stopped()) {
                row.status = 'failed';
                row.errorMsg = '已暂停，未提交生成。';
                await io.persistHistory([row]);
                options.onPublishHistory([{ ...row }]);
                options.onScreenUpdate(screen.id, { status: 'idle', retryBlocked: false, errorMsg: undefined });
                return;
            }

            const urls = await options.runEditImage(payload.lead, payload.prompt, resolvedConfig, ratio, resolution, {
                rawPrompt: true,
                preserveImageDimensions: true,
                retrySchemaErrors: false,
                refImages: payload.refImages,
                platformGroup: channel.platformGroup,
                genUseAliyunOss: useOss,
                sourceSettings: {
                    ratio,
                    resolution,
                    gptImage2AspectRatio: ratio,
                    gptImage2Resolution: resolution,
                },
                onRemoteTaskId: (remoteTaskId) => {
                    if (!receiving || row.remoteTaskId === remoteTaskId) return;
                    row.remoteTaskId = remoteTaskId;
                    const snapshot = { ...row };
                    remoteSave = remoteSave.then(() => { void io.persistHistory([snapshot]); }).catch(() => {});
                    options.onPublishHistory([snapshot]);
                },
                onProgress: (value) => {
                    if (!receiving) return;
                    row.progress = Math.round(Math.max(0, Math.min(99, value)));
                    options.onPublishHistory([{ ...row }]);
                },
            });
            receiving = false;
            await remoteSave;

            if (!urls?.[0]) {
                throw new Error('模型未返回图片，提交结果待核对');
            }
            const stored = await io.storeResult(urls[0], row.id, screen.ratio, `${screen.code}-${screen.title}`);
            Object.assign(row, stored, {
                _globalOssUrlOnly: Boolean(stored._globalOssUrlOnly),
                status: 'completed',
                progress: 100,
                errorMsg: undefined,
                durationMs: Date.now() - now,
            });
            await io.persistHistory([row]);
            options.onPublishHistory([{ ...row }]);
            completed += 1;
            options.onScreenUpdate(screen.id, {
                status: 'completed',
                retryBlocked: false,
                errorMsg: undefined,
                approvedHistoryId: screen.approvedHistoryId || row.id,
                historyIds: [...screen.historyIds.filter((id) => id !== row.id), row.id],
            });
        } catch (error) {
            receiving = false;
            await remoteSave;
            failed += 1;
            const raw = error instanceof Error ? error.message : String(error);
            const message = sanitizeGenerationApiErrorMessage(raw);
            const explicitHardStop = isHardStopError(error, raw);
            if (explicitHardStop) {
                hardStopReason ||= `已自动暂停队列：${message}`;
            }
            const retryBlocked = !explicitHardStop && Boolean(
                row.remoteTaskId || !/改图请求失败:\s*(400|404|413|422)\b|拒绝|rejected|content policy/i.test(raw),
            );
            row.status = 'failed';
            row.errorMsg = retryBlocked ? `${message}。提交结果未确认，请先核对渠道任务避免重复扣费。` : message;
            await io.persistHistory([row]).catch(() => {});
            options.onPublishHistory([{ ...row }]);
            options.onScreenUpdate(screen.id, {
                status: 'failed',
                retryBlocked,
                errorMsg: row.errorMsg,
            });
        } finally {
            endLiveGenerationPoll(row.id);
        }
    };

    let cursor = 0;
    const workers = Array.from({ length: Math.min(effectiveConcurrency, screens.length) }, async () => {
        while (!stopped() && cursor < screens.length) {
            const screen = screens[cursor++];
            await executeOne(screen);
        }
    });
    await Promise.all(workers);

    const paused = stopped();
    if (hardStopReason) options.onNotice?.(hardStopReason);
    return { completed, failed, paused };
}

/**
 * 构建投到画布的 HistoryItem 列表：按屏序排列，并把每屏标题+参数+完整提示词写入 item.prompt，
 * 复用原生 mediaSendNodes.ts 的“首行作节点名、全文作节点备注”机制。
 */
export function buildCanvasSendHistoryItems(
    project: DetailWorkflowProject,
    screens: DetailScreenItem[],
    historyById: Map<string, HistoryItem>,
): HistoryItem[] {
    const out: HistoryItem[] = [];
    for (const screen of screens) {
        const pickedId = screen.approvedHistoryId
            || [...screen.historyIds].reverse().find((id) => historyById.get(id)?.status === 'completed');
        if (!pickedId) continue;
        const item = historyById.get(pickedId);
        if (!item || item.status !== 'completed') continue;
        const version = getActivePromptVersion(screen);
        out.push({
            ...item,
            prompt: formatCanvasSendPrompt(screen, version, resolveScreenCards(project, screen)),
        });
    }
    return out;
}

export async function downloadDetailProjectZip(
    project: DetailWorkflowProject,
    historyById: Map<string, HistoryItem>,
): Promise<void> {
    const [{ downloadBlobToUserFolder }, { motionHistoryAsset, readMotionAssetFile }] = await Promise.all([
        import('../../utils/lightboxDownload'),
        import('../../app/studioShell/studioMotionAssets'),
    ]);
    const zip = new JSZip();
    const safe = (value: string) => value.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').trim().slice(0, 60);
    let imageCount = 0;

    for (const screen of project.screens) {
        const pickedId = screen.approvedHistoryId
            || [...screen.historyIds].reverse().find((id) => historyById.get(id)?.status === 'completed');
        const item = pickedId ? historyById.get(pickedId) : undefined;
        if (!item || item.status !== 'completed') continue;
        const file = await readMotionAssetFile(motionHistoryAsset(item));
        const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
        const folder = screen.kind === 'detail' ? '01-详情页/' : screen.kind === 'main' ? '02-主图/' : '03-SKU/';
        zip.file(`${folder}${safe(screen.code)}-${safe(screen.title)}-${screen.ratio.replace(':', 'x')}.${ext}`, file);
        imageCount += 1;
    }

    zip.file('全套提示词总案.md', buildPromptsMarkdownExport(project));
    if (imageCount === 0) {
        throw new Error('当前项目还没有已完成的成图可打包（提示词总案请使用导出 MD）。');
    }
    const blob = await zip.generateAsync({ type: 'blob' });
    await downloadBlobToUserFolder(blob, `${safe(project.name)}-详情页定稿-${Date.now()}.zip`, 'image');
}
