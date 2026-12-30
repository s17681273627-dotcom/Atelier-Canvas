import { describe, expect, it } from 'vitest';
import {
    buildBatchInitialPromptsInstruction,
    buildDeterministicFallbackPrompt,
    buildDiagnoseAndRewritePrompt,
    buildSinglePointEditPrompt,
    parseBatchPromptsResult,
    parseRewritePromptResult,
    parseStage1AuditResult,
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

    it('includes all 6 QA dimensions in diagnose-rewrite prompt and batch instructions', () => {
        const project = createDetailWorkflowProject({ name: '逆变器' });
        project.cards = [
            { id: 'c1', title: '主机', anchorNote: '数显屏', media: { name: '1.png', width: 100, height: 100, url: 'u1' } },
        ];
        const screen = { ...project.screens[0], cardIds: ['c1'] };
        const diagnose = buildDiagnoseAndRewritePrompt(project, screen, '原词', '比例太小', true);
        expect(diagnose).toContain('待检成图');
        expect(diagnose).toContain('6 维');

        const batch = buildBatchInitialPromptsInstruction(project, [screen]);
        expect(batch).toContain(`screenId: ${screen.id}`);
        expect(batch).toContain('图1：主机');
    });

    it('parses fenced JSON outputs robustly', () => {
        const audit = parseStage1AuditResult('```json\n{"auditSummary":"已排雷","screens":[{"code":"01","kind":"detail","title":"首屏","copyText":"文案","leaveBlankNote":"","ratio":"9:16"}]}\n```');
        expect(audit.auditSummary).toBe('已排雷');
        expect(audit.screens).toHaveLength(1);

        const rewrite = parseRewritePromptResult('前缀说明\n{"diagnosis":"主体过小","changeSummary":"放大至75%","prompt":"新提示词"}\n尾注');
        expect(rewrite.diagnosis).toBe('主体过小');
        expect(rewrite.prompt).toBe('新提示词');

        const batchMap = parseBatchPromptsResult('{"items":[{"screenId":"s1","prompt":"提示词1"}]}');
        expect(batchMap.get('s1')).toBe('提示词1');
    });
});
