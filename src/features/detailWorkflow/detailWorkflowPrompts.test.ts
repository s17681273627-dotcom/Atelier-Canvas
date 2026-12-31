import { describe, expect, it } from 'vitest';
import {
    buildAnalyzeRefCardsPrompt,
    buildBatchInitialPromptsInstruction,
    buildDeterministicFallbackPrompt,
    buildDiagnoseAndRewritePrompt,
    buildSinglePointEditPrompt,
    parseAnalyzeRefCardsResult,
    parseBatchPromptsResult,
    parseRewritePromptResult,
    parseStage1AuditResult,
    suggestHeuristicCardIds,
} from './detailWorkflowPrompts';
import { createDetailWorkflowProject } from './detailWorkflowStore';

describe('detailWorkflowPrompts', () => {
    it('builds 7-section deterministic fallback prompt strictly honoring bound cards', () => {
        const project = createDetailWorkflowProject({ name: '荣事达洗车机' });
        project.cards = [
            { id: 'c1', title: '主机六视图', anchorNote: '哑光炭灰+红开关', media: { name: '1.png', width: 100, height: 100, url: 'u1' } },
            { id: 'c2', title: '短枪卡片', anchorNote: '紧凑无长杆', media: { name: '2.png', width: 100, height: 100, url: 'u2' } },
        ];
        const screen = { ...project.screens[0], cardIds: ['c1'] };
        const prompt = buildDeterministicFallbackPrompt(project, screen);

        expect(prompt).toContain('【1. 画幅与美学定调】');
        expect(prompt).toContain('【7. 画质与防错底线】');
        expect(prompt).toContain('图1=主机六视图');
        expect(prompt).not.toContain('图2=');
        expect(prompt).not.toContain('。。');
    });

    it('matches multiple cards heuristically for accessory/dual-source screens', () => {
        const project = createDetailWorkflowProject({ name: '夏新洗车机' });
        project.cards = [
            { id: 'c1', title: '主机六视图', anchorNote: '主机', media: { name: '1.png', width: 10, height: 10, url: 'u1' } },
            { id: 'c2', title: '配件与尺寸卡', anchorNote: '短枪/滤网/水管', media: { name: '2.png', width: 10, height: 10, url: 'u2' } },
        ];
        const comboScreen = { ...project.screens[0], title: '自吸两用·双水源畅洗', cardIds: ['c1'] };
        expect(suggestHeuristicCardIds(project, comboScreen)).toEqual(['c1', 'c2']);
    });

    it('shifts card numbers in single-point edit prompt so current output is locked as 图1', () => {
        const project = createDetailWorkflowProject({ name: '夏新洗车机' });
        project.cards = [
            { id: 'c1', title: '主机卡', anchorNote: '', media: { name: '1.png', width: 100, height: 100, url: 'u1' } },
        ];
        const screen = { ...project.screens[0], cardIds: ['c1'] };
        const instruction = buildSinglePointEditPrompt(project, screen, '原提示词', '仅把开关按到-端');

        expect(instruction).toContain('图1：当前满意的底图');
        expect(instruction).toContain('图2：主机卡');
        expect(instruction).toContain('仅把开关按到-端');
    });

    it('includes master card table and cardIndices guidance in batch instructions', () => {
        const project = createDetailWorkflowProject({ name: '逆变器' });
        project.cards = [
            { id: 'c1', title: '主机', anchorNote: '数显屏', media: { name: '1.png', width: 100, height: 100, url: 'u1' } },
            { id: 'c2', title: '配件卡', anchorNote: '鳄鱼夹', media: { name: '2.png', width: 100, height: 100, url: 'u2' } },
        ];
        const screen = { ...project.screens[0], cardIds: ['c1'] };
        const diagnose = buildDiagnoseAndRewritePrompt(project, screen, '原词', '比例太小', true);
        expect(diagnose).toContain('待检成图');
        expect(diagnose).toContain('6 维');

        const batch = buildBatchInitialPromptsInstruction(project, [screen], true);
        expect(batch).toContain(`screenId: ${screen.id}`);
        expect(batch).toContain('卡1：主机');
        expect(batch).toContain('卡2：配件卡');
        expect(batch).toContain('cardIndices');
    });

    it('parses fenced JSON outputs including cardIndices and ref card analysis', () => {
        const audit = parseStage1AuditResult('```json\n{"auditSummary":"已排雷","recommendedStylePreset":"dark-industrial","screens":[{"code":"01","kind":"detail","title":"首屏","copyText":"文案","leaveBlankNote":"","ratio":"9:16"}]}\n```');
        expect(audit.auditSummary).toBe('已排雷');
        expect(audit.recommendedStylePreset).toBe('dark-industrial');
        expect(audit.screens).toHaveLength(1);

        const invalidStyleAudit = parseStage1AuditResult('{"auditSummary":"ok","recommendedStylePreset":"neon-unknown","screens":[]}');
        expect(invalidStyleAudit.recommendedStylePreset).toBeUndefined();

        const rewrite = parseRewritePromptResult('前缀说明\n{"diagnosis":"主体过小","changeSummary":"放大至75%","prompt":"新提示词"}\n尾注');
        expect(rewrite.diagnosis).toBe('主体过小');
        expect(rewrite.prompt).toBe('新提示词');

        const batchMap = parseBatchPromptsResult('{"items":[{"screenId":"s1","cardIndices":[1,2],"prompt":"提示词1"}]}');
        expect(batchMap.get('s1')).toEqual({ prompt: '提示词1', cardIndices: [1, 2] });

        const cardPrompt = buildAnalyzeRefCardsPrompt(2);
        expect(cardPrompt).toContain('卡1..卡2');
        const analyzed = parseAnalyzeRefCardsResult('{"cards":[{"index":1,"title":"主机六视图","anchorNote":"炭灰机身"}],"productAnchor":"哑光炭灰"}');
        expect(analyzed.cards[0].title).toBe('主机六视图');
        expect(analyzed.productAnchor).toBe('哑光炭灰');
    });
});
