import { describe, expect, it } from 'vitest';
import {
    activateProjectStage,
    addPromptVersion,
    createDetailWorkflowProject,
    duplicateDetailWorkflowProject,
    formatCanvasSendPrompt,
    getActivePromptVersion,
    moveScreenCardStep,
    moveScreenOrder,
    parseDetailWorkflowState,
    reorderScreenCard,
    resolveCardIndicesToIds,
    sanitizeCardTitle,
    switchPromptVersion,
    toggleScreenCard,
    updateActivePromptText,
} from './detailWorkflowStore';

describe('detailWorkflowStore', () => {
    it('builds default home appliance template with detail screens only (no main/sku in first pass)', () => {
        const state = parseDetailWorkflowState(null);
        expect(state.projects).toHaveLength(1);
        expect(state.projects[0].screens.length).toBe(16);
        expect(state.projects[0].screens.every((s) => s.kind === 'detail')).toBe(true);
        expect(state.projects[0].enabledStages).toEqual({ main: false, sku: false });
    });

    it('extends main and sku stages on demand and adopts staged screens first', () => {
        let project = createDetailWorkflowProject({ name: '夏新洗车机' });
        project.cards = [
            { id: 'c1', title: '主机', anchorNote: '', media: { name: '1.png', width: 10, height: 10, url: 'u1' } },
        ];
        project = activateProjectStage(project, 'main');
        expect(project.enabledStages?.main).toBe(true);
        expect(project.screens.filter((s) => s.kind === 'main')).toHaveLength(5);

        project.stagedSkuScreens = [
            { ...project.screens[0], id: 'sku-custom', code: 'S1', kind: 'sku', title: '表格定制SKU', ratio: '1:1', cardIds: [] },
        ];
        project = activateProjectStage(project, 'sku');
        expect(project.enabledStages?.sku).toBe(true);
        expect(project.screens.filter((s) => s.kind === 'sku').map((s) => s.title)).toEqual(['表格定制SKU']);
        expect(project.stagedSkuScreens).toEqual([]);
    });

    it('keeps backward compatibility with v1.5.0 saved projects containing main/sku screens', () => {
        const legacy = {
            activeProjectId: 'p1',
            projects: [{
                id: 'p1',
                name: '旧项目',
                screens: [
                    { id: 's1', code: '01', kind: 'detail', title: '首屏', ratio: '9:16', cardIds: [], extraRefs: [], versions: [], activeVersionId: '', status: 'idle', historyIds: [] },
                    { id: 'm1', code: 'M1', kind: 'main', title: '主图1', ratio: '1:1', cardIds: [], extraRefs: [], versions: [], activeVersionId: '', status: 'idle', historyIds: [] },
                ],
            }],
        };
        const parsed = parseDetailWorkflowState(legacy);
        expect(parsed.projects[0].enabledStages).toEqual({ main: true, sku: false });
    });

    it('sanitizes generic image filenames and resolves 1-based cardIndices safely', () => {
        expect(sanitizeCardTitle('image.png', 2)).toBe('设定卡2');
        expect(sanitizeCardTitle('clipboard_1.jpg', 3)).toBe('设定卡3');
        expect(sanitizeCardTitle('主机六视图.png', 1)).toBe('主机六视图');

        const cards = [
            { id: 'c1', title: '主机', anchorNote: '', media: { name: '1.png', width: 10, height: 10, url: 'u1' } },
            { id: 'c2', title: '配件', anchorNote: '', media: { name: '2.png', width: 10, height: 10, url: 'u2' } },
        ];
        expect(resolveCardIndicesToIds(cards, [2, 1, 2, 99], ['c1'])).toEqual(['c2', 'c1']);
        expect(resolveCardIndicesToIds(cards, undefined, ['c2'])).toEqual(['c2']);
    });

    it('duplicates project without inheriting running history or retryBlocked lock', () => {
        const project = createDetailWorkflowProject({ name: '荣事达A6' });
        project.screens[0].status = 'completed';
        project.screens[0].retryBlocked = true;
        project.screens[0].approvedHistoryId = 'h1';
        project.screens[0].historyIds = ['h1'];

        const dup = duplicateDetailWorkflowProject(project);
        expect(dup.id).not.toBe(project.id);
        expect(dup.name).toBe('荣事达A6（副本）');
        expect(dup.screens[0].status).toBe('idle');
        expect(dup.screens[0].retryBlocked).toBe(false);
        expect(dup.screens[0].approvedHistoryId).toBeUndefined();
        expect(dup.screens[0].historyIds).toEqual([]);
    });

    it('toggles and reorders screen reference cards cleanly', () => {
        const project = createDetailWorkflowProject({ name: '洗车机' });
        let screen = project.screens[0];
        screen = toggleScreenCard(screen, 'c1');
        screen = toggleScreenCard(screen, 'c2');
        screen = toggleScreenCard(screen, 'c3');
        expect(screen.cardIds).toEqual(['c1', 'c2', 'c3']);

        screen = reorderScreenCard(screen, 'c3', 'c1');
        expect(screen.cardIds).toEqual(['c3', 'c1', 'c2']);

        screen = moveScreenCardStep(screen, 'c3', 1);
        expect(screen.cardIds).toEqual(['c1', 'c3', 'c2']);

        screen = toggleScreenCard(screen, 'c3');
        expect(screen.cardIds).toEqual(['c1', 'c2']);
    });

    it('tracks V1/V2/V3 prompt versions and formats canvas node name + prompt notes', () => {
        const project = createDetailWorkflowProject({ name: '夏新疏通机' });
        project.cards = [
            { id: 'c1', title: '主机六视图', anchorNote: '哑光炭灰', media: { name: '1.png', width: 100, height: 100, url: 'u1' } },
        ];
        let screen = { ...project.screens[0], cardIds: ['c1'] };
        screen = addPromptVersion(screen, { prompt: 'V1 初版提示词', source: 'initial', changeSummary: '初版' });
        const v1Id = getActivePromptVersion(screen)!.id;

        screen = addPromptVersion(screen, {
            prompt: 'V2 诊断重写提示词',
            source: 'diagnose-rewrite',
            changeSummary: '放大主机比例',
            diagnosis: '1. 主体过小',
        });
        expect(getActivePromptVersion(screen)?.versionNumber).toBe(2);

        screen = switchPromptVersion(screen, v1Id);
        expect(getActivePromptVersion(screen)?.prompt).toBe('V1 初版提示词');

        screen = updateActivePromptText(screen, 'V1 手改版提示词');
        expect(getActivePromptVersion(screen)?.prompt).toBe('V1 手改版提示词');

        const formatted = formatCanvasSendPrompt(screen, getActivePromptVersion(screen), project.cards);
        const [firstLine] = formatted.split('\n');
        expect(firstLine).toBe('01屏·首屏主视觉 KV [9:16 | 图1 | V1]');
        expect(formatted).toContain('V1 手改版提示词');
    });

    it('moves screens up and down safely within bounds', () => {
        const project = createDetailWorkflowProject({ template: 'compact-10' });
        const firstId = project.screens[0].id;
        const secondId = project.screens[1].id;
        expect(moveScreenOrder(project.screens, firstId, -1)[0].id).toBe(firstId);
        const swapped = moveScreenOrder(project.screens, firstId, 1);
        expect(swapped[0].id).toBe(secondId);
        expect(swapped[1].id).toBe(firstId);
    });
});
