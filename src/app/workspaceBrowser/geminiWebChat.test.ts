import { beforeEach, expect, it, vi } from 'vitest';
import { runInNewContext } from 'node:vm';
import page from './geminiWebPage.js?raw';
import imagePage from './geminiWebImagePage.js?raw';
import { geminiAccountHome, generateGeminiWebImage, generateGeminiWebVideo, generateGeminiWebMusic, generateGeminiWebText, readGeminiWebModels } from './geminiWebChat';
import { GEMINI_WEB_MUSIC_MODEL } from '../../config/geminiWebMusic';
import { buildAudioModelSelectPatch, listAudioModelsForCanvas, resolveCanvasMusicModelId } from '../../utils/audioNodeScene';
import { resolveAudioModelChannel } from '../../utils/genModelChannel';
import { GEMINI_WEB_MODELS, geminiImageSettings } from '../../config/geminiWebModels';
import { resolveChatModelChannel } from '../../utils/genModelChannel';
import { getReasoningEffortOptionsForModel, normalizeReasoningEffortForModel } from '../../utils/reasoningEffort';

const browser = vi.hoisted(() => ({ create: vi.fn(), resumeGeminiMusicTab: vi.fn(), destroy: vi.fn(), evaluate: vi.fn(), geminiMusicDownload: vi.fn(), geminiImageDownload: vi.fn(), geminiVideoDownload: vi.fn() }));
const ask = vi.hoisted(() => vi.fn());
vi.mock('@tauri-apps/plugin-dialog', () => ({ ask }));
vi.mock('./workspaceBrowserBridge', () => ({ workspaceBrowserBridge: { native: true, scoped: () => browser } }));
vi.mock('../studioShell/studioShellStore', () => ({ getStudioActiveCanvasId: () => 'test' }));
vi.mock('./workspaceBrowserAgent', () => ({ waitBrowser: async () => {} }));

const options = () => ({ mode: 'neon' as const, effort: 'low', prompt: 'hello', signal: new AbortController().signal,
    references: async () => [new Blob(['sample'], { type: 'image/png' })], onText: vi.fn(), onStatus: vi.fn() });
const calls: { id: string; action: string; data?: string }[] = [];
beforeEach(() => {
    vi.clearAllMocks();
    calls.length = 0;
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ index: 0, tabs: [{ url: 'https://gemini.google.com/u/2/app/old' }] }) });
    browser.destroy.mockResolvedValue(undefined);
    browser.evaluate.mockImplementation(async (id, script) => {
        const args = JSON.parse(script.slice(script.lastIndexOf(')({') + 2, -1));
        calls.push({ id, ...args });
        if (args.action === 'catalog') return { models: { neon: true, carbon: false } };
        if (args.action === 'result') return { text: id, done: true };
        return { ok: true };
    });
});

it('submits the chosen image settings and attachments once and reads the original bytes before closing', async () => {
    const run = browser.evaluate.getMockImplementation()!;
    browser.evaluate.mockImplementation(async (id, script) => {
        const reply = await run(id, script);
        switch (calls.at(-1)?.action) {
            case 'imageResult': return { ready: true };
            default: return reply;
        }
    });
    browser.geminiImageDownload.mockResolvedValueOnce(null).mockResolvedValueOnce('data:image/gif;base64,R0lG');
    const result = await generateGeminiWebImage({ ...options(), scope: 'canvas:test', settings: {
        ratio: '9:16', geminiImageFormat: 'gif', reasoningEffort: 'high',
    }, check: vi.fn() });
    expect(calls.map(c => c.action)).toEqual(['ready', 'imageSetup', 'model', 'effort', 'imageFormat', 'imageRatio',
        'prompt', 'chunk', 'file', 'fill', 'submit', 'receipt', 'imageResult', 'imageDownload']);
    expect(calls[3]).toMatchObject({ effort: 'high' });
    expect(calls[4]).toMatchObject({ format: 'gif' });
    expect(calls[5]).toMatchObject({ ratio: '9:16' });
    expect(geminiImageSettings({ ratio: '3:4', geminiImageFormat: 'gif' }).ratio).toBe('16:9');
    expect(result).toBe('data:image/gif;base64,R0lG');
    expect(browser.geminiImageDownload.mock.calls).toEqual([[calls[0].id, true], [calls[0].id, false]]);
    expect(browser.destroy).toHaveBeenCalledTimes(1);
});

it('sets portrait video in the web composer, waits through the generation notice and downloads one MP4', async () => {
    const original = browser.evaluate.getMockImplementation()!;
    let polls = 0;
    browser.evaluate.mockImplementation(async (id, script) => {
        const reply = await original(id, script);
        if (calls.at(-1)?.action === 'imageResult') return { pending: ++polls === 1, ready: polls > 1, conversation: 'https://gemini.google.com/app/abcd?pli=1' };
        return reply;
    });
    const mp4 = 'data:video/mp4;base64,AAAAHGZ0eXA=';
    browser.geminiVideoDownload.mockResolvedValueOnce(null).mockResolvedValueOnce(mp4);
    const onSubmitted = vi.fn();
    const result = await generateGeminiWebVideo({ ...options(), scope: 'canvas:test', settings: { ratio: '9:16' }, check: vi.fn(), onSubmitted });
    expect(onSubmitted.mock.calls).toEqual([['https://gemini.google.com/app/abcd']]);
    expect(result).toBe(mp4);
    expect(calls).toEqual(expect.arrayContaining([
        expect.objectContaining({ action: 'imageSetup', format: 'video' }),
        expect.objectContaining({ action: 'imageFormat', format: 'video' }),
        expect.objectContaining({ action: 'imageRatio', format: 'video', ratio: '9:16' }),
        expect.objectContaining({ action: 'effort', effort: 'medium' }),
    ]));
    expect(calls.filter(call => call.action === 'submit')).toHaveLength(1);
    expect(browser.geminiVideoDownload.mock.calls).toEqual([[calls[0].id, true], [calls[0].id, false]]);
    expect(browser.geminiImageDownload).not.toHaveBeenCalled();
});

it('downloads from the original video conversation after a restart without sending another prompt', async () => {
    const original = browser.evaluate.getMockImplementation()!;
    browser.evaluate.mockImplementation(async (id, script) => {
        const reply = await original(id, script);
        return calls.at(-1)?.action === 'imageResult' ? { ready: true } : reply;
    });
    const conversation = { url: 'https://gemini.google.com/u/2/app/abcd', prompt: 'hello' };
    browser.geminiVideoDownload.mockResolvedValueOnce(null).mockResolvedValueOnce('data:video/mp4;base64,AAAA');
    await generateGeminiWebVideo({ ...options(), scope: 'canvas:test', settings: {}, check: vi.fn(), conversation });
    expect(browser.create.mock.calls[0][1]).toBe(conversation.url);
    expect(calls[0]).toMatchObject({ conversation });
    expect(calls.map(call => call.action)).toEqual(['ready', 'imageResult', 'imageDownload']);
});

it('uses the selected account in a fresh chat and binds only the four web models to the channel', () => {
    expect(geminiAccountHome('https://gemini.google.com/u/2/app/old')).toBe('https://gemini.google.com/u/2/app');
    expect(geminiAccountHome('https://gemini.google.com/app/old?authuser=3&pli=1')).toBe('https://gemini.google.com/app?authuser=3');
    expect(geminiAccountHome('https://gemini.google.com.example.org/app')).toBeUndefined();
    expect(GEMINI_WEB_MODELS.map(m => resolveChatModelChannel(m))).toEqual(Array(4).fill('gemini-web'));
    expect(resolveChatModelChannel('gemini-4-neon')).not.toBe('gemini-web');
    expect(getReasoningEffortOptionsForModel('gemini-web:auto')).toEqual([]);
    expect(getReasoningEffortOptionsForModel('gemini-web:neon').map(o => o.value)).toEqual(['low', 'medium', 'high']);
    expect(normalizeReasoningEffortForModel('gemini-web:neon', 'max')).toBe('low');
});

it('reads account permissions without submitting and isolates simultaneous node replies', async () => {
    expect(await readGeminiWebModels(options().signal)).toEqual({ neon: true, carbon: false });
    expect(calls.map(c => c.action)).toEqual(['ready', 'catalog']);
    expect(calls[0]).toMatchObject({ freshChat: false });
    const [a, b] = await Promise.all([generateGeminiWebText(options()), generateGeminiWebText({ ...options(), mode: 'auto' })]);
    expect(a).not.toBe(b);
    for (const [id, checksEffort] of [[a, true], [b, false]] as const) {
        expect(calls.find(c => c.id === id)).toMatchObject({ action: 'ready', freshChat: true });
        const actions = calls.filter(c => c.id === id).map(c => c.action);
        expect(actions).toEqual(['ready', 'model', ...(checksEffort ? ['effort'] : []), 'prompt', 'chunk', 'file', 'fill', 'submit', 'receipt', 'result', 'result']);
        expect(browser.create).toHaveBeenCalledWith(id, 'https://gemini.google.com/u/2/app', expect.anything());
        expect(browser.destroy).toHaveBeenCalledWith(id);
    }
});

it('stops before submission when the requested model is locked or the node is cancelled', async () => {
    browser.evaluate.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ error: '未开放所选模型' });
    await expect(generateGeminiWebText(options())).rejects.toThrow('未开放');
    expect(browser.evaluate).toHaveBeenCalledTimes(2);
    const controller = new AbortController();
    browser.evaluate.mockImplementationOnce(async () => { controller.abort(); return { ok: true }; });
    await expect(generateGeminiWebText({ ...options(), signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
    expect(browser.destroy).toHaveBeenCalledTimes(2);
});

it('waits for Gemini to finish even when reply text has appeared and the action toolbar stays hidden', async () => {
    let busy = 'true';
    const body = { innerText: 'OK', getAttribute: () => busy, querySelectorAll: () => [] };
    const response = { querySelector: (s: string) => s.includes('message-content') ? body : null };
    const context = {
        location: { origin: 'https://gemini.google.com' },
        window: { __atelierGeminiDraft: { submitted: true } },
        document: { querySelector: (s: string) => s === 'model-response' ? response : null, querySelectorAll: () => [] },
    };
    const read = () => runInNewContext(`(${page})({action:'result'})`, context);
    expect(await read()).toEqual({ text: 'OK', done: false });
    busy = 'false';
    expect(await read()).toEqual({ text: 'OK', done: true });
});

it('reads the answer without copying inline source cards into the next Agent prompt', async () => {
    const cards = { style: { display: '' } };
    const body = {
        get innerText() { return '文件名是 Atelier-1.png。' + (cards.style.display === 'none' ? '' : '\nAtelier-1.png'); },
        querySelectorAll: (selector: string) => selector === 'sources-carousel-inline' ? [cards] : [],
        getAttribute: () => 'false',
    };
    const document = {
        querySelector: (selector: string) => selector === 'model-response' ? { querySelector: () => body } : null,
        querySelectorAll: () => [],
    };
    const result = await runInNewContext(`(${page})({action:'result'})`, {
        document, window: { __atelierGeminiDraft: {} }, location: { origin: 'https://gemini.google.com' },
    });
    expect(result).toEqual({ text: '文件名是 Atelier-1.png。', done: true });
});

it('reads models with a restored draft and starts a fresh conversation before generation', async () => {
    const location = { origin: 'https://gemini.google.com', pathname: '/u/2/app/old' };
    const window = {};
    const editor = { innerText: 'restored draft', closest: () => null };
    const link = { origin: location.origin, pathname: '/u/2/app', ariaLabel: '发起新对话', click: vi.fn() };
    const document = {
        querySelector: (s: string) => s.includes('rich-textarea') ? editor :
            s.startsWith('[data-test-id="bard-mode-menu-button"]') || s.startsWith('a[href*="SignOutOptions"]') ? {} : null,
        querySelectorAll: (s: string) => s === 'a[href]' ? [link] : [],
    };
    const ready = (freshChat: boolean) => runInNewContext(`(${page})(${JSON.stringify({ action: 'ready', freshChat })})`, { window, location, document });
    expect(await ready(false)).toEqual({ ok: true });
    expect(link.click).not.toHaveBeenCalled();
    expect(await ready(true)).toEqual({ waiting: true });
    expect(await ready(true)).toEqual({ waiting: true });
    expect(link.click).toHaveBeenCalledTimes(1);
    location.pathname = link.pathname;
    expect(await ready(true)).toEqual({ ok: true });
    expect(editor.innerText).toBe('restored draft');
});

it('waits for every preview and its upload before submitting a draft with unnamed thumbnails', async () => {
    let count = 1;
    let uploading = false;
    const form = { querySelectorAll: () => Array(count).fill({}), querySelector: () => uploading ? {} : null };
    const editor = { innerText: 'read images', closest: () => form };
    const send = { click: vi.fn(), matches: () => false, querySelector: () => null, getBoundingClientRect: () => ({ width: 10 }) };
    const document = {
        querySelector: (s: string) => s.includes('rich-textarea') ? editor : null,
        querySelectorAll: (s: string) => s.startsWith('button.send-button') ? [send] : [],
    };
    const draft = { prompt: editor.innerText, fileCount: 2, submitted: false };
    const submit = () => runInNewContext(`(${page})({action:'submit'})`, { document,
        window: { __atelierGeminiDraft: draft }, location: { origin: 'https://gemini.google.com', pathname: '/app' } });
    expect(await submit()).toEqual({ waiting: true });
    count = 3;
    expect(await submit()).toHaveProperty('error');
    count = 2;
    uploading = true;
    expect(await submit()).toEqual({ waiting: true });
    expect(send.click).not.toHaveBeenCalled();
    uploading = false;
    expect(await submit()).toEqual({ ok: true });
    expect(await submit()).toHaveProperty('error');
    expect(send.click).toHaveBeenCalledTimes(1);
});

it.each([true, false])('relays the video notice decision (%s) before reporting that Gemini received the message', async accepted => {
    const job = options();
    const notice = '有关视频创作的提醒\n请确保你拥有相应权利。';
    const execute = browser.evaluate.getMockImplementation()!;
    let polls = 0;
    browser.evaluate.mockImplementation(async (id, script) => {
        const value = await execute(id, script);
        const { action, data } = calls.at(-1)!;
        if (action === 'receipt' && polls++ === 0) return { notice };
        if (action === 'agreeVideoNotice') expect(data).toBe(notice);
        return value;
    });
    ask.mockImplementationOnce(async () => {
        expect(job.onStatus).not.toHaveBeenCalledWith('已发送，正在等待 Gemini 回复…');
        return accepted;
    });
    const result = generateGeminiWebText(job);
    if (accepted) await expect(result).resolves.toBeTruthy();
    else await expect(result).rejects.toThrow('已取消');
    expect(ask).toHaveBeenCalledWith(notice, expect.objectContaining({ cancelLabel: '取消发送' }));
    expect(calls.filter(c => c.action === 'submit')).toHaveLength(1);
    expect(calls.filter(c => c.action === 'agreeVideoNotice')).toHaveLength(accepted ? 1 : 0);
    expect(calls.some(c => c.action === 'result')).toBe(accepted);
    expect(browser.destroy).toHaveBeenCalledTimes(1);
});

it('requires the displayed video policy and a user turn for a receipt, even after the send button was clicked', async () => {
    const rect = () => ({ width: 200 });
    const agree = { innerText: '同意', getBoundingClientRect: rect, matches: () => false, querySelector: () => null, click: vi.fn() };
    const policy = new URL('https://policies.google.com/terms/generative-ai/use-policy');
    const dialog = { innerText: '有关视频创作的提醒\n请确保你拥有相应权利。\n取消\n同意',
        getBoundingClientRect: rect, querySelectorAll: (s: string) => s === 'button' ? [agree] : [policy] };
    let showing = true;
    let received = false;
    const document = {
        querySelector: (s: string) => s === 'user-query' && received ? {} : null,
        querySelectorAll: (s: string) => s.includes('mat-dialog-container') && showing ? [dialog] : [],
    };
    const window = { __atelierGeminiDraft: { submitted: true } };
    const call = (action: string, data?: string) => runInNewContext(`(${page})(${JSON.stringify({ action, data })})`,
        { document, window, location: { origin: 'https://gemini.google.com' } });
    const { notice } = await call('receipt');
    expect(notice).toContain(policy.href);
    expect(await call('agreeVideoNotice', 'different notice')).toHaveProperty('error');
    expect(agree.click).not.toHaveBeenCalled();
    await call('agreeVideoNotice', notice);
    expect(await call('receipt')).toEqual({ waiting: true });
    expect(agree.click).toHaveBeenCalledTimes(1);
    showing = false;
    expect(await call('receipt')).toEqual({ ok: false });
    received = true;
    expect(await call('receipt')).toEqual({ ok: true });
});

it('routes the music node through Gemini with its selected parameters and returns the downloaded audio bytes', async () => {
    const model = GEMINI_WEB_MUSIC_MODEL;
    expect(resolveAudioModelChannel(model)).toBe('gemini-web');
    expect(listAudioModelsForCanvas([]).find(row => row.id === model)?.scene).toBe('music');
    expect(resolveCanvasMusicModelId(model)).toBe(model);
    expect(buildAudioModelSelectPatch({ type: 'gen-speech', settings: {} }, model, [])).toMatchObject({ type: 'gen-music', settings: { model } });
    const execute = browser.evaluate.getMockImplementation()!;
    browser.evaluate.mockImplementation(async (id, script) => {
        const args = JSON.parse(script.slice(script.lastIndexOf(')({') + 2, -1));
        if (args.action === 'musicSetup') expect(args.controls.map((c: { values: string[] }) => c.values[0])).toEqual(['标准', '开启人声', '民谣']);
        if (args.action === 'musicResult') return { ready: true, duration: 12 };
        return execute(id, script);
    });
    browser.geminiMusicDownload.mockResolvedValueOnce(null).mockResolvedValueOnce('data:audio/mpeg;base64,dGVzdA==');
    const onSubmitted = vi.fn();
    const result = await generateGeminiWebMusic({ ...options(), onSubmitted, settings: {
        geminiMusicDuration: '标准', geminiMusicVocals: '开启人声', geminiMusicGenre: '民谣',
    } });
    expect(browser.geminiMusicDownload.mock.calls).toEqual([[browser.create.mock.calls[0][0], true], [browser.create.mock.calls[0][0], undefined]]);
    expect(calls.filter(c => c.action === 'musicDownload')).toHaveLength(1);
    expect(onSubmitted).toHaveBeenCalledWith({ scope: expect.any(String), tabId: browser.create.mock.calls[0][0] });
    expect(result.duration).toBe(12);
    expect(result.blob.type).toBe('audio/mpeg');
    expect(await result.blob.text()).toBe('test');
    expect(calls.filter(c => c.action === 'submit')).toHaveLength(1);
    expect(browser.destroy).toHaveBeenCalledTimes(1);
});

it('downloads a submitted music job from its original tab after the workspace reloads', async () => {
    const resume = { scope: 'canvas:test', tabId: 'wsb-gemini-job-' + crypto.randomUUID() };
    browser.evaluate.mockImplementation(async (_id: string, script: string) => {
        const { action } = JSON.parse(script.slice(script.lastIndexOf(')(') + 2, -1));
        if (action === 'musicResult') return { ready: true, duration: 12 };
        if (action === 'musicDownload') return { ok: true };
        throw new Error('Unexpected action during recovery: ' + action);
    });
    browser.geminiMusicDownload.mockResolvedValueOnce(null).mockResolvedValueOnce('data:audio/mpeg;base64,dGVzdA==');
    const result = await generateGeminiWebMusic({ ...options(), settings: {}, resume });
    expect(browser.resumeGeminiMusicTab).toHaveBeenCalledWith(resume.tabId);
    expect(browser.create).not.toHaveBeenCalled();
    expect(await result.blob.text()).toBe('test');
});

it('rides out passive Google auth redirects and transient evaluation errors during ready', async () => {
    const authResult = await runInNewContext(`(${page})({action:'ready',freshChat:true})`, {
        location: { origin: 'https://accounts.google.com', href: 'https://accounts.google.com/CheckCookie?continue=https://gemini.google.com/app' },
        window: {},
        document: { querySelector: () => null, querySelectorAll: () => [] },
    });
    expect(authResult).toEqual({ waiting: true, stage: 'auth-redirect' });

    const execute = browser.evaluate.getMockImplementation()!;
    let readyCalls = 0;
    browser.evaluate.mockImplementation(async (id, script) => {
        const args = JSON.parse(script.slice(script.lastIndexOf(')({') + 2, -1));
        if (args.action === 'ready') {
            readyCalls++;
            if (readyCalls === 1) throw new Error('页面操作失败，请刷新快照后确认；操作不会自动重放');
            if (readyCalls === 2) return { waiting: true, stage: 'auth-redirect' };
        }
        return execute(id, script);
    });
    const text = await generateGeminiWebText(options());
    expect(text).toBeTruthy();
    expect(readyCalls).toBe(3);
});

it('handles personal accounts where image chips appear after model switch, have only ratio chip, or have no chips when tool is active', async () => {
    // 1. Chips only appear after switching model to 4 Neon
    const run = browser.evaluate.getMockImplementation()!;
    let setupCalls = 0;
    browser.evaluate.mockImplementation(async (id, script) => {
        const args = JSON.parse(script.slice(script.lastIndexOf(')({') + 2, -1));
        if (args.action === 'imageSetup') {
            setupCalls++;
            calls.push({ id, ...args });
            return setupCalls === 1
                ? { ok: true, chipsReady: false, toolActive: true, hasRatioChip: false, hasFormatChip: false }
                : { ok: true, chipsReady: true, toolActive: true, hasRatioChip: true, hasFormatChip: false };
        }
        if (args.action === 'imageResult') {
            calls.push({ id, ...args });
            return { ready: true };
        }
        return run(id, script);
    });
    browser.geminiImageDownload.mockResolvedValueOnce(null).mockResolvedValueOnce('data:image/png;base64,iVBORw0KGgo=');
    const img = await generateGeminiWebImage({ ...options(), scope: 'canvas:test', settings: { ratio: '16:9' }, check: vi.fn() });
    expect(img).toBe('data:image/png;base64,iVBORw0KGgo=');
    expect(setupCalls).toBe(2);
    expect(calls.some(c => c.action === 'imageRatio')).toBe(true);
    expect(calls.some(c => c.action === 'imageFormat')).toBe(false);

    // 2. GIF still requires format chip and fails clearly when absent
    setupCalls = 0;
    await expect(generateGeminiWebImage({ ...options(), scope: 'canvas:test', settings: { ratio: '16:9', geminiImageFormat: 'gif' }, check: vi.fn() }))
        .rejects.toThrow('GIF');

    // 3. Semantic chip detection in geminiWebImagePage.js handles 3 chips and already-selected ratio without failing
    const rect = () => ({ width: 80 });
    const styleChip = { innerText: '默认风格', getBoundingClientRect: rect, getAttribute: () => 'false', matches: () => false, click: vi.fn() };
    const ratioChip = { innerText: '16:9', getBoundingClientRect: rect, getAttribute: () => 'false', matches: () => false, click: vi.fn() };
    const formatChip = { innerText: '图片', getBoundingClientRect: rect, getAttribute: () => 'false', matches: () => false, click: vi.fn() };
    const doc = {
        querySelector: () => null,
        querySelectorAll: (s: string) => s.includes('input-companion-chip') ? [styleChip, formatChip, ratioChip] : [],
    };
    const ratioRes = await runInNewContext(`(${imagePage})({action:'imageRatio',ratio:'16:9',format:'image'})`, {
        location: { origin: 'https://gemini.google.com' },
        window: { __atelierGeminiDraft: {} },
        document: doc,
    });
    expect(ratioRes).toEqual({ ok: true });
    expect(ratioChip.click).not.toHaveBeenCalled();
});

it('reopens the thinking_level submenu before confirming the selected effort', async () => {
    let mainOpen = false;
    let submenuOpen = false;
    let selectedEffort = 'low';
    const rect = () => ({ width: 120 });
    const hidden = () => ({ width: 0 });
    const modelRow = {
        innerText: '4 Neon',
        getBoundingClientRect: () => mainOpen ? rect() : hidden(),
        matches: () => false,
        querySelector: () => null,
        getAttribute: () => 'true',
    };
    const makeEffortOption = (key: string, label: string) => ({
        hasAttribute: () => false,
        matches: () => false,
        getBoundingClientRect: () => mainOpen && submenuOpen ? rect() : hidden(),
        getAttribute: (name: string) => name === 'aria-checked' ? String(selectedEffort === key) : null,
        querySelector: (selector: string) => selector === '.label' ? { textContent: label } : null,
        click: vi.fn(() => {
            selectedEffort = key;
            mainOpen = false;
            submenuOpen = false;
        }),
    });
    const effortOptions = [
        makeEffortOption('low', '低'),
        makeEffortOption('medium', '中'),
        makeEffortOption('high', '高'),
    ];
    const submenu = {
        getBoundingClientRect: () => mainOpen ? rect() : hidden(),
        matches: () => false,
        querySelector: () => null,
        click: vi.fn(() => { submenuOpen = true; }),
    };
    const trigger = { click: vi.fn(() => { mainOpen = true; submenuOpen = false; }) };
    const document = {
        querySelector: (s: string) => s === '[data-test-id="bard-mode-menu-button"]' ? trigger
            : s === '[value="thinking_level"]' ? (mainOpen ? submenu : null)
                : null,
        querySelectorAll: (s: string) => s === '[data-test-id^="bard-mode-option-"]' ? (mainOpen ? [modelRow] : [])
            : s === '[role="menuitemradio"]' ? (mainOpen && submenuOpen ? effortOptions : [])
                : [],
    };
    const result = await runInNewContext(`(${page})({action:'effort',effort:'medium'})`, {
        location: { origin: 'https://gemini.google.com' },
        window: { __atelierGeminiDraft: {} },
        document,
        setTimeout,
    });
    expect(result).toEqual({ ok: true });
    expect(selectedEffort).toBe('medium');
    expect(submenu.click).toHaveBeenCalledTimes(2);
    expect(effortOptions[1].click).toHaveBeenCalledTimes(1);
});

it('reuses an unambiguous signed-in personal Gemini account from another browser scope', async () => {
    const store: Record<string, string> = {
        'workspace-browser-session:canvas:test': JSON.stringify({ index: 0, tabs: [{ url: '' }] }),
        'workspace-browser-session:home:default': JSON.stringify({ index: 0, tabs: [{ url: 'https://gemini.google.com/u/1/app/abc' }] }),
    };
    vi.stubGlobal('localStorage', new Proxy(store, {
        get: (target, prop) => prop === 'getItem' ? (k: string) => target[k] ?? null : Reflect.get(target, prop),
    }));
    await generateGeminiWebText(options());
    expect(browser.create).toHaveBeenCalledWith(expect.any(String), 'https://gemini.google.com/u/1/app', expect.anything());
});
