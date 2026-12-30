import { describe, expect, it } from 'vitest';
import {
    addPromptVersion,
    createDetailWorkflowProject,
    duplicateDetailWorkflowProject,
    formatCanvasSendPrompt,
    getActivePromptVersion,
    moveScreenCardStep,
    moveScreenOrder,
    parseDetailWorkflowState,
    reorderScreenCard,
    switchPromptVersion,
    toggleScreenCard,
    updateActivePromptText,
} from './detailWorkflowStore';

describe('detailWorkflowStore', () => {
    it('builds default home appliance template and keeps safe state on corrupt input', () => {
        const state = parseDetailWorkflowState(null);
        expect(state.projects).toHaveLength(1);
        expect(state.projects[0].screens.length).toBe(24);
        expect(state.projects[0].screens.filter((s) => s.kind === 'detail')).toHaveLength(16);
        expect(state.projects[0].screens.filter((s) => s.kind === 'main')).toHaveLength(5);
        expect(state.projects[0].screens.filter((s) => s.kind === 'sku')).toHaveLength(3);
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
