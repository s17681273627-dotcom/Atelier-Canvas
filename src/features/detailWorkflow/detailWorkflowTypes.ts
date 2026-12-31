import type { InteriorMedia } from '../interiorDesign/interiorDesign';

export type DetailStylePreset = 'bright-villa' | 'dark-industrial' | 'cool-tech' | 'custom';

export type DetailScreenKind = 'detail' | 'main' | 'sku';

export type DetailScreenRatio = '9:16' | '3:4' | '1:1' | '4:5' | '16:9';

export type DetailPromptSource =
    | 'initial'
    | 'manual'
    | 'rewrite-full'
    | 'diagnose-rewrite'
    | 'single-point-edit';

export type DetailPromptMode = 'full' | 'single-point-edit';

export type DetailScreenStatus = 'idle' | 'queued' | 'generating' | 'completed' | 'failed';

export type DetailConcurrency = 1 | 2 | 3;

export interface DetailRefCard {
    id: string;
    title: string;
    anchorNote: string;
    media: InteriorMedia;
}

export interface DetailCompetitorRef {
    id: string;
    note: string;
    sheetName?: string;
    rowIndex?: number;
    media: InteriorMedia;
}

export interface DetailPromptVersion {
    id: string;
    versionNumber: number;
    prompt: string;
    source: DetailPromptSource;
    changeSummary: string;
    diagnosis?: string;
    mode: DetailPromptMode;
    baseHistoryId?: string;
    createdAt: number;
}

export interface DetailScreenItem {
    id: string;
    code: string;
    kind: DetailScreenKind;
    title: string;
    copyText: string;
    leaveBlankNote: string;
    ratio: DetailScreenRatio;
    /** 按顺序排列的设定卡 ID 列表，映射为实际上传顺序 图1..图N。 */
    cardIds: string[];
    /** 仅本屏临时补充挂载的实拍细节图，跟在设定卡之后发送。 */
    extraRefs: InteriorMedia[];
    versions: DetailPromptVersion[];
    activeVersionId: string;
    overrideModelId?: string;
    overridePlatformGroup?: string;
    overrideResolution?: string;
    status: DetailScreenStatus;
    retryBlocked?: boolean;
    errorMsg?: string;
    approvedHistoryId?: string;
    historyIds: string[];
}

export interface DetailWorkflowProject {
    id: string;
    name: string;
    productAnchor: string;
    physicsRedlines: string;
    stylePreset: DetailStylePreset;
    customStyleNote: string;
    globalModelId: string;
    globalPlatformGroup: string;
    globalResolution: string;
    chatModelId: string;
    chatPlatformGroup: string;
    concurrency: DetailConcurrency;
    cards: DetailRefCard[];
    competitorRefs: DetailCompetitorRef[];
    auditSummary: string;
    screens: DetailScreenItem[];
    /** 主图与 SKU 默认不参与首轮规划，按需扩展后再加入 screens。 */
    enabledStages?: { main: boolean; sku: boolean };
    stagedMainScreens?: DetailScreenItem[];
    stagedSkuScreens?: DetailScreenItem[];
    createdAt: number;
    updatedAt: number;
}

export interface DetailWorkflowStoreState {
    activeProjectId: string;
    projects: DetailWorkflowProject[];
}

export type DetailTemplateKind = 'home-appliance' | 'compact-10' | 'blank';

export interface DetailHistoryMeta {
    projectId: string;
    screenId: string;
    screenCode: string;
    versionId: string;
    mode: DetailPromptMode;
}
