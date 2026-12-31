import { describe, expect, it, vi } from 'vitest';
import type { ApiConfig } from '../../config/api.types';
import type { HistoryItem } from '../../types';
import {
    buildCanvasSendHistoryItems,
    buildScreenRenderPayload,
    generateBatchInitialPromptsWithAi,
    resolveEffectiveScreenChannel,
    resolveHistoryItemImageUrl,
    rewriteScreenPromptWithAi,
    runDetailWorkflowQueue,
    type DetailWorkflowIO,
} from './detailWorkflowRuntime';
import { addPromptVersion, createDetailWorkflowProject } from './detailWorkflowStore';

function makeModel(id: string, modelName = id): ApiConfig {
    return {
        id,
        modelName,
        type: 'Image',
        url: 'https://example.test/v1',
        key: 'sk-test',
        enabled: true,
    } as ApiConfig;
}

function makeIO(): DetailWorkflowIO {
    return {
        resolveMedia: vi.fn(async (media) => `resolved://${media.name}`),
        storeResult: vi.fn(async (url, id) => ({ url: `stored://${id}`, originalUrl: url, width: 720, height: 1280 })),
        persistHistory: vi.fn(async () => undefined),
        callVision: vi.fn(async () => ''),
        useOss: () => false,
    };
}

describe('detailWorkflowRuntime', () => {
    it('overrides global model/channel per screen when configured', () => {
        const models = [makeModel('global-img'), makeModel('custom-relay')];
        const project = createDetailWorkflowProject({ globalModelId: 'global-img', globalPlatformGroup: 'default' });
        const screen = { ...project.screens[0], overrideModelId: 'custom-relay', overridePlatformGroup: 'relay-vip' };

        const resolved = resolveEffectiveScreenChannel(project, screen, models);
        expect(resolved.model?.id).toBe('custom-relay');
        expect(resolved.platformGroup).toBe('relay-vip');
        expect(resolved.overridden).toBe(true);
    });

    it('uses current output as 图1 lead in single-point-edit mode', async () => {
        const project = createDetailWorkflowProject({ name: 'test' });
        project.cards = [
            { id: 'c1', title: '主机卡', anchorNote: '', media: { name: 'card1.png', width: 100, height: 100, url: 'u1' } },
        ];
        const screen = addPromptVersion(
            { ...project.screens[0], cardIds: ['c1'] },
            { prompt: '仅把开关按到-端', source: 'single-point-edit', changeSummary: '开关精修', mode: 'single-point-edit', baseHistoryId: 'base-1' },
        );
        const historyById = new Map<string, HistoryItem>([
            ['base-1', { id: 'base-1', type: 'image', url: 'https://img/base.png', status: 'completed', modelName: 'm' } as HistoryItem],
        ]);
        const payload = await buildScreenRenderPayload({
            project,
            screen,
            version: screen.versions[0],
            historyById,
            io: makeIO(),
        });
        expect(payload.lead).toBe('https://img/base.png');
        expect(payload.refImages).toEqual(['resolved://card1.png']);
        expect(payload.prompt).toContain('图片1（图1）是本次需要局部精修的原成图底图');
    });

    it('respects concurrency=2 and forces serial concurrency=1 for seedream models', async () => {
        const project = createDetailWorkflowProject({ globalModelId: 'nano-banana-2' });
        project.concurrency = 2;
        project.cards = [
            { id: 'c1', title: '主机', anchorNote: '', media: { name: 'card1.png', width: 100, height: 100, url: 'u1' } },
        ];
        const screens = project.screens.slice(0, 3).map((s) =>
            addPromptVersion({ ...s, cardIds: ['c1'] }, { prompt: `prompt-${s.code}`, source: 'initial', changeSummary: '初版' }),
        );

        let active = 0;
        let maxActive = 0;
        const runEditImage = vi.fn(async () => {
            active += 1;
            maxActive = Math.max(maxActive, active);
            await new Promise((r) => setTimeout(r, 25));
            active -= 1;
            return ['https://img/out.png'];
        });

        const normalRes = await runDetailWorkflowQueue({
            project,
            screens,
            models: [makeModel('nano-banana-2')],
            historyById: new Map(),
            owner: 'test',
            runEditImage: runEditImage as never,
            stopped: () => false,
            onPublishHistory: () => {},
            onScreenUpdate: () => {},
            io: makeIO(),
        });
        expect(normalRes.completed).toBe(3);
        expect(maxActive).toBe(2);

        active = 0;
        maxActive = 0;
        const seedreamProject = { ...project, globalModelId: 'seedream-4-api' };
        await runDetailWorkflowQueue({
            project: seedreamProject,
            screens: screens.slice(0, 2),
            models: [makeModel('seedream-4-api')],
            historyById: new Map(),
            owner: 'test',
            runEditImage: runEditImage as never,
            stopped: () => false,
            onPublishHistory: () => {},
            onScreenUpdate: () => {},
            io: makeIO(),
        });
        expect(maxActive).toBe(1);
    });

    it('hard-stops queue on 402/429 and blocks retry on ambiguous failures', async () => {
        const project = createDetailWorkflowProject({ globalModelId: 'nano-banana-2' });
        project.concurrency = 1;
        project.cards = [
            { id: 'c1', title: '主机', anchorNote: '', media: { name: 'card1.png', width: 100, height: 100, url: 'u1' } },
        ];
        const screens = project.screens.slice(0, 2).map((s) =>
            addPromptVersion({ ...s, cardIds: ['c1'] }, { prompt: `prompt-${s.code}`, source: 'initial', changeSummary: '初版' }),
        );
        const updates: Array<{ id: string; patch: Record<string, unknown> }> = [];
        const run402 = vi.fn(async () => {
            const err = new Error('余额不足 402') as Error & { status?: number };
            err.status = 402;
            throw err;
        });

        const res = await runDetailWorkflowQueue({
            project,
            screens,
            models: [makeModel('nano-banana-2')],
            historyById: new Map(),
            owner: 'test',
            runEditImage: run402 as never,
            stopped: () => false,
            onPublishHistory: () => {},
            onScreenUpdate: (id, patch) => updates.push({ id, patch }),
            io: makeIO(),
        });
        expect(res.paused).toBe(true);
        expect(run402).toHaveBeenCalledTimes(1);

        const timeoutUpdates: Array<{ id: string; patch: Record<string, unknown> }> = [];
        const runTimeout = vi.fn(async () => {
            throw new Error('network timeout');
        });
        await runDetailWorkflowQueue({
            project,
            screens: screens.slice(0, 1),
            models: [makeModel('nano-banana-2')],
            historyById: new Map(),
            owner: 'test',
            runEditImage: runTimeout as never,
            stopped: () => false,
            onPublishHistory: () => {},
            onScreenUpdate: (id, patch) => timeoutUpdates.push({ id, patch }),
            io: makeIO(),
        });
        const finalPatch = timeoutUpdates.at(-1)?.patch;
        expect(finalPatch?.status).toBe('failed');
        expect(finalPatch?.retryBlocked).toBe(true);
    });

    it('builds ordered canvas send history items with prompt notes on first line header', () => {
        const project = createDetailWorkflowProject({ name: 'test' });
        project.cards = [{ id: 'c1', title: '主机', anchorNote: '', media: { name: '1.png', width: 100, height: 100, url: 'u1' } }];
        const s1 = addPromptVersion({ ...project.screens[0], cardIds: ['c1'], approvedHistoryId: 'h1', historyIds: ['h1'] }, { prompt: '第一屏完整词', source: 'initial', changeSummary: '初版' });
        const historyById = new Map<string, HistoryItem>([
            ['h1', { id: 'h1', type: 'image', url: 'stored://h1', status: 'completed', modelName: 'm' } as HistoryItem],
        ]);
        const sent = buildCanvasSendHistoryItems(project, [s1], historyById);
        expect(sent).toHaveLength(1);
        expect(sent[0].prompt).toContain('01屏·首屏主视觉 KV [9:16 | 图1 | V1]');
        expect(sent[0].prompt).toContain('第一屏完整词');
    });

    it('resolves local _assetId image URL when history.url is empty for Tauri desktop mode', async () => {
        const io = makeIO();
        const localItem = {
            id: 'local-1',
            type: 'image',
            url: '',
            _assetId: 'asset-xyz',
            _globalOssUrlOnly: false,
            status: 'completed',
            modelName: 'm',
        } as HistoryItem;
        const url = await resolveHistoryItemImageUrl(localItem, io);
        expect(url).toBe('resolved://local-1');
        expect(io.resolveMedia).toHaveBeenCalledWith(expect.objectContaining({ assetId: 'asset-xyz' }));
    });

    it('passes all reference card images to vision LLM during batch prompt generation and receives cardIndices', async () => {
        const project = createDetailWorkflowProject({ name: '洗车机' });
        project.cards = [
            { id: 'c1', title: '主机六视图', anchorNote: '', media: { name: '1.png', width: 10, height: 10, url: 'u1' } },
            { id: 'c2', title: '配件与尺寸', anchorNote: '', media: { name: '2.png', width: 10, height: 10, url: 'u2' } },
        ];
        const screen = project.screens[0];
        const io = makeIO();
        io.callVision = vi.fn(async () => JSON.stringify({
            items: [{ screenId: screen.id, cardIndices: [1, 2], prompt: '双卡联排提示词' }],
        }));
        const received: Array<Map<string, { prompt: string; cardIndices?: number[] }>> = [];
        await generateBatchInitialPromptsWithAi({
            project,
            screens: [screen],
            chatConfig: { ...makeModel('gpt-4o-vision'), type: 'Chat', chatCapabilities: { images: true } } as ApiConfig,
            onBatchResult: (map) => received.push(map),
            io,
        });
        expect(io.callVision).toHaveBeenCalledWith(
            expect.stringContaining('cardIndices'),
            ['resolved://1.png', 'resolved://2.png'],
            expect.anything(),
            expect.anything(),
            undefined,
            expect.anything(),
        );
        expect(received[0].get(screen.id)).toEqual({ prompt: '双卡联排提示词', cardIndices: [1, 2] });
    });

    it('sends screen reference cards on rewrite-full and falls back to text-only if images are unsupported', async () => {
        const project = createDetailWorkflowProject({ name: '洗车机' });
        project.cards = [
            { id: 'c1', title: '主机六视图', anchorNote: '', media: { name: '1.png', width: 10, height: 10, url: 'u1' } },
        ];
        const screen = { ...project.screens[0], cardIds: ['c1'] };
        const chatConfig = { ...makeModel('gpt-4o-vision'), type: 'Chat', chatCapabilities: { images: true } } as ApiConfig;

        const io = makeIO();
        io.callVision = vi.fn(async () => JSON.stringify({ changeSummary: '带图重写', prompt: '重写后提示词' }));
        const okRes = await rewriteScreenPromptWithAi({
            mode: 'rewrite-full',
            project,
            screen,
            currentPrompt: '旧词',
            userInstruction: '更有质感',
            chatConfig,
            io,
        });
        expect(okRes.prompt).toBe('重写后提示词');
        expect(io.callVision).toHaveBeenCalledWith(
            expect.stringContaining('你收到的图片按顺序依次对应以下本屏设定卡'),
            ['resolved://1.png'],
            expect.anything(),
            expect.anything(),
            undefined,
            expect.anything(),
        );

        const fallbackIo = makeIO();
        fallbackIo.callVision = vi.fn()
            .mockRejectedValueOnce(new Error('400 unsupported image input'))
            .mockResolvedValueOnce(JSON.stringify({ changeSummary: '纯文本降级', prompt: '降级重写词' }));
        const fbRes = await rewriteScreenPromptWithAi({
            mode: 'rewrite-full',
            project,
            screen,
            currentPrompt: '旧词',
            userInstruction: '更有质感',
            chatConfig,
            io: fallbackIo,
        });
        expect(fbRes.prompt).toBe('降级重写词');
        expect(fallbackIo.callVision).toHaveBeenCalledTimes(2);
        expect((fallbackIo.callVision as ReturnType<typeof vi.fn>).mock.calls[1][1]).toEqual([]);
    });
});
