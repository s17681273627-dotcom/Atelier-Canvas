import { teachingDraftKey } from '../../utils/teachingMode';
import type {
    DetailConcurrency,
    DetailPromptMode,
    DetailPromptSource,
    DetailPromptVersion,
    DetailRefCard,
    DetailScreenItem,
    DetailScreenKind,
    DetailScreenRatio,
    DetailStylePreset,
    DetailTemplateKind,
    DetailWorkflowProject,
    DetailWorkflowStoreState,
} from './detailWorkflowTypes';

export const DETAIL_WORKFLOW_STORAGE_KEY = 'qiaodoumayi_detail_workflow_projects_v1';

export const DETAIL_SCREEN_RATIOS: readonly DetailScreenRatio[] = ['9:16', '3:4', '1:1', '4:5', '16:9'];

export const DETAIL_CONCURRENCY_OPTIONS: readonly DetailConcurrency[] = [1, 2, 3];

export const STYLE_PRESET_META: Record<
    DetailStylePreset,
    { label: string; shortDesc: string; sceneCue: string; techCue: string; paletteCue: string }
> = {
    'bright-villa': {
        label: '高端明亮庭院精工风',
        shortDesc: '别墅露台/上午9:30斜射光 + 冷白无影棚剖面',
        sceneCue: '现代独栋别墅露台或浅暖灰青石板车道，上午9:30清澈斜射阳光，1/4000s高速定格晶莹水花与微米水雾，空气通透。',
        techCue: '晴日冷白至浅银灰无影棚（#F6F8FA–#E9EEF4），CNC金属剖面质感，轻磨砂白Bento信息卡片搭配极细引导线。',
        paletteCue: '75%+ 雾白浅灰基底，深炭黑文字 #1A1D21，克制提取真机开关红/精铜金作为点缀色。',
    },
    'dark-industrial': {
        label: '暗黑硬核工业科技风',
        shortDesc: '深灰工业实景/冷暖侧逆光 + 午夜黑机械剖面',
        sceneCue: '深炭灰工业地面/车库或作业现场实景，冷暖强烈侧逆光，高反差金属水花与水汽层次。',
        techCue: '午夜黑至深钛灰硬核无影棚（#0D1015），精密机械爆炸图与金属拉丝高光，克制品牌色能量引导线。',
        paletteCue: '75%+ 深黑灰基底，纯白粗黑体主标题配细体副文，警示红/电光蓝/工程橙克制点缀。',
    },
    'cool-tech': {
        label: '冷白浅灰科技与深蓝穿插',
        shortDesc: '亮净户外实拍 + 冷灰白卡片/深海蓝数显穿插',
        sceneCue: '户外露营/车载/居家明亮实拍环境，自然真实光影与地面反射，清爽高通透感。',
        techCue: '主信息屏使用冷白冰灰高可读卡片，芯片/主板/数显/电机屏切换至深海午夜蓝黑凸显精密电子质感。',
        paletteCue: '冷灰白基底搭配科技电光蓝、品牌红或闪电金黄作为功能点缀。',
    },
    custom: {
        label: '自定义美学风格',
        shortDesc: '完全按你的自定义风格描述执行',
        sceneCue: '按项目自定义美学描述统一所有实景屏场地、光线与色调。',
        techCue: '按项目自定义美学描述统一所有技术/剖面/信息屏底色与版式。',
        paletteCue: '主基底保持克制统一，文字对比度清晰锐利。',
    },
};

export const DETAIL_SOURCE_LABEL: Record<DetailPromptSource, string> = {
    initial: '初版',
    manual: '手改',
    'rewrite-full': '整屏重写',
    'diagnose-rewrite': '诊断重写',
    'single-point-edit': '单点精修',
};

const VALID_PRESETS = new Set<string>(Object.keys(STYLE_PRESET_META));
const VALID_KINDS = new Set<string>(['detail', 'main', 'sku']);
const VALID_RATIOS = new Set<string>(DETAIL_SCREEN_RATIOS);

function uid(): string {
    return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `dw-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function getDetailWorkflowStorageKey(): string {
    return teachingDraftKey(DETAIL_WORKFLOW_STORAGE_KEY);
}

export function createPromptVersion(input: {
    versionNumber: number;
    prompt: string;
    source: DetailPromptSource;
    changeSummary: string;
    diagnosis?: string;
    mode?: DetailPromptMode;
    baseHistoryId?: string;
    createdAt?: number;
}): DetailPromptVersion {
    return {
        id: uid(),
        versionNumber: input.versionNumber,
        prompt: input.prompt,
        source: input.source,
        changeSummary: input.changeSummary,
        diagnosis: input.diagnosis,
        mode: input.mode ?? (input.source === 'single-point-edit' ? 'single-point-edit' : 'full'),
        baseHistoryId: input.baseHistoryId,
        createdAt: input.createdAt ?? Date.now(),
    };
}

export function createScreenItem(input: {
    code: string;
    kind: DetailScreenKind;
    title: string;
    copyText?: string;
    leaveBlankNote?: string;
    ratio?: DetailScreenRatio;
    cardIds?: string[];
    prompt?: string;
}): DetailScreenItem {
    const ratio: DetailScreenRatio = input.ratio ?? (input.kind === 'detail' ? '9:16' : '1:1');
    const versions: DetailPromptVersion[] = input.prompt?.trim()
        ? [createPromptVersion({ versionNumber: 1, prompt: input.prompt.trim(), source: 'initial', changeSummary: '初始模板' })]
        : [];
    return {
        id: uid(),
        code: input.code,
        kind: input.kind,
        title: input.title,
        copyText: input.copyText ?? '',
        leaveBlankNote: input.leaveBlankNote ?? '',
        ratio,
        cardIds: input.cardIds ? [...input.cardIds] : [],
        extraRefs: [],
        versions,
        activeVersionId: versions[0]?.id ?? '',
        status: 'idle',
        historyIds: [],
    };
}

export function createTemplateScreens(template: DetailTemplateKind, defaultCardIds: string[] = []): DetailScreenItem[] {
    const pick = (...indices: number[]) =>
        indices.map((i) => defaultCardIds[i]).filter((id): id is string => Boolean(id));
    if (template === 'blank') {
        return [
            createScreenItem({
                code: '01',
                kind: 'detail',
                title: '首屏主视觉',
                copyText: '核心卖点主标题 + 副标题 + 一句话实力背书',
                leaveBlankNote: '按需留出左上或底部 Logo 位与 PS 排字区',
                ratio: '9:16',
                cardIds: pick(0),
            }),
        ];
    }
    if (template === 'compact-10') {
        return [
            createScreenItem({ code: '01', kind: 'detail', title: '首屏震撼主视觉', copyText: '品牌核心卖点 + 主力参数/定位', leaveBlankNote: '顶部预留 30% 通透留白供后期排字', ratio: '9:16', cardIds: pick(0, 1) }),
            createScreenItem({ code: '02', kind: 'detail', title: '核心痛点对比', copyText: '旧款痛点 vs 新款升级优势对比', ratio: '9:16', cardIds: pick(0) }),
            createScreenItem({ code: '03', kind: 'detail', title: '核心性能突破', copyText: '硬核动力/效率/核心卖点主视觉', ratio: '9:16', cardIds: pick(0, 1) }),
            createScreenItem({ code: '04', kind: 'detail', title: '核心部件剖面', copyText: '内部核心硬件/泵头/电机/芯片精工结构', ratio: '9:16', cardIds: pick(1, 3) }),
            createScreenItem({ code: '05', kind: 'detail', title: '多场景实拍应用', copyText: '家庭/户外/多工况真实作业效果', ratio: '9:16', cardIds: pick(0, 2) }),
            createScreenItem({ code: '06', kind: 'detail', title: '操作与交互细节', copyText: '数显屏/开关/便捷接口近景演示', ratio: '9:16', cardIds: pick(0, 1) }),
            createScreenItem({ code: '07', kind: 'detail', title: '安全与品质保护', copyText: '多重防护与耐用材质说明', ratio: '9:16', cardIds: pick(0, 3) }),
            createScreenItem({ code: '08', kind: 'detail', title: '配件全家福清单', copyText: '标准套装与升级配件一一对应标注', ratio: '9:16', cardIds: pick(0, 2, 3) }),
            createScreenItem({ code: '09', kind: 'detail', title: '产品参数规格表', copyText: '清晰尺寸/电压/功率参数信息栏', leaveBlankNote: '未核实参数保持空白框，严禁编造', ratio: '9:16', cardIds: pick(0) }),
            createScreenItem({ code: '10', kind: 'detail', title: '售后保障与收尾', copyText: '质保服务、发货与放心购背书', leaveBlankNote: '检测证书框保持干净留白', ratio: '9:16', cardIds: pick(0) }),
        ];
    }
    // 默认首轮仅规划 16 屏详情页正文；主图与 SKU 不参与首轮规划，按需扩展后再加入。
    return [
        createScreenItem({ code: '01', kind: 'detail', title: '首屏主视觉 KV', copyText: '品类名 + 核心卖点大字 + 旗舰定位短句', leaveBlankNote: '左上预留干净留白供 PS 精排标题/Logo', ratio: '9:16', cardIds: pick(0, 1) }),
        createScreenItem({ code: '02', kind: 'detail', title: '四大核心升级概览', copyText: 'Bento 拼版总览 4 个核心升级卖点', ratio: '9:16', cardIds: pick(0, 1, 2) }),
        createScreenItem({ code: '03', kind: 'detail', title: '强力性能实景爆发', copyText: '工作状态实拍，突出核心威力与效率', ratio: '9:16', cardIds: pick(0, 2) }),
        createScreenItem({ code: '04', kind: 'detail', title: '多场景一机搞定', copyText: '3~4 个高频场景实拍拼版', ratio: '9:16', cardIds: pick(0, 2) }),
        createScreenItem({ code: '05', kind: 'detail', title: '核心电机/泵头剖面', copyText: '内部工业级核心结构特写与材质拆解', ratio: '9:16', cardIds: pick(1, 3) }),
        createScreenItem({ code: '06', kind: 'detail', title: '智能数显/电控芯片', copyText: '操控面板与智能主板精密特写', ratio: '9:16', cardIds: pick(1) }),
        createScreenItem({ code: '07', kind: 'detail', title: '压力/功率可视化卖点', copyText: '核心指标视觉化呈现（不虚构认证）', leaveBlankNote: '未确认实测数值位保持留白', ratio: '9:16', cardIds: pick(0, 3) }),
        createScreenItem({ code: '08', kind: 'detail', title: '散热与耐久工艺', copyText: '风道/散热口/耐用壳体材质细节', ratio: '9:16', cardIds: pick(0, 1) }),
        createScreenItem({ code: '09', kind: 'detail', title: '接口与便捷连接演示', copyText: '正面/背面 45° 清晰展示真实接口与接法', ratio: '9:16', cardIds: pick(0, 1, 2) }),
        createScreenItem({ code: '10', kind: 'detail', title: '手持配件操控特写', copyText: '枪柄/开关/喷头等手持部件比例与手感', ratio: '9:16', cardIds: pick(2) }),
        createScreenItem({ code: '11', kind: 'detail', title: '省心收纳与移动体验', copyText: '整机收纳/便携提手/占地面积示意', ratio: '9:16', cardIds: pick(0, 2) }),
        createScreenItem({ code: '12', kind: 'detail', title: '多重安全防护体系', copyText: '防水防漏电/过热保护等安全细节', ratio: '9:16', cardIds: pick(0, 1) }),
        createScreenItem({ code: '13', kind: 'detail', title: '新老款/竞品痛点对比', copyText: '突出本品结构优势，严禁出现竞品标', ratio: '9:16', cardIds: pick(0) }),
        createScreenItem({ code: '14', kind: 'detail', title: '细节精工特写合集', copyText: '铭牌、开关、防滑筋条、螺栓工艺微距', ratio: '9:16', cardIds: pick(0, 1, 3) }),
        createScreenItem({ code: '15', kind: 'detail', title: '包装与配件全家福', copyText: '整机与全部标配/升级配件棚拍陈列', ratio: '9:16', cardIds: pick(0, 2, 3) }),
        createScreenItem({ code: '16', kind: 'detail', title: '参数规格与售后保障', copyText: '规格参数表 + 质保售后承诺', leaveBlankNote: '待贴检测报告框与未核实参数栏留白', ratio: '9:16', cardIds: pick(0) }),
    ];
}

export function createMainExtensionScreens(defaultCardIds: string[] = []): DetailScreenItem[] {
    const pick = (...indices: number[]) =>
        indices.map((i) => defaultCardIds[i]).filter((id): id is string => Boolean(id));
    return [
        createScreenItem({ code: 'M1', kind: 'main', title: '主图1 · 爆款首图', copyText: '主体占画面 60%+，左/右精简核心卖点', leaveBlankNote: '顶部预留品牌 Logo 位与角标位', ratio: '1:1', cardIds: pick(0, 2) }),
        createScreenItem({ code: 'M2', kind: 'main', title: '主图2 · 核心性能卖点', copyText: '实景作业高能瞬间 + 核心数字背书', ratio: '1:1', cardIds: pick(0, 2) }),
        createScreenItem({ code: 'M3', kind: 'main', title: '主图3 · 核心拆解背书', copyText: '无影棚精密内部结构 + 硬核用料', ratio: '1:1', cardIds: pick(1, 3) }),
        createScreenItem({ code: 'M4', kind: 'main', title: '主图4 · 多场景覆盖', copyText: '三大常见场景直观对比', ratio: '1:1', cardIds: pick(0, 2) }),
        createScreenItem({ code: 'M5', kind: 'main', title: '主图5 · 套装与服务', copyText: '整机全家福 + 质保/发货服务背书条', ratio: '1:1', cardIds: pick(0, 2, 3) }),
    ];
}

export function createSkuExtensionScreens(defaultCardIds: string[] = []): DetailScreenItem[] {
    const pick = (...indices: number[]) =>
        indices.map((i) => defaultCardIds[i]).filter((id): id is string => Boolean(id));
    return [
        createScreenItem({ code: 'S1', kind: 'sku', title: 'SKU1 · 标配款', copyText: '亮净棚拍底座 + 标配主机与基础配件清单', ratio: '1:1', cardIds: pick(0, 2) }),
        createScreenItem({ code: 'S2', kind: 'sku', title: 'SKU2 · 升级款', copyText: '统一比例底座 + 主机与升级配件清单', ratio: '1:1', cardIds: pick(0, 2, 3) }),
        createScreenItem({ code: 'S3', kind: 'sku', title: 'SKU3 · 旗舰套装', copyText: '统一比例底座 + 完整配件与包装箱示意', ratio: '1:1', cardIds: pick(0, 2, 3) }),
    ];
}

/** 按需启用主图或 SKU 扩展阶段；优先接管导入表格时暂存的规划，否则使用标准模板。 */
export function activateProjectStage(project: DetailWorkflowProject, stage: 'main' | 'sku'): DetailWorkflowProject {
    const currentEnabled = project.enabledStages ?? {
        main: project.screens.some((s) => s.kind === 'main'),
        sku: project.screens.some((s) => s.kind === 'sku'),
    };
    if (currentEnabled[stage] && project.screens.some((s) => s.kind === stage)) {
        return { ...project, enabledStages: { ...currentEnabled, [stage]: true } };
    }
    const defaultCardIds = project.cards.map((c) => c.id);
    const staged = stage === 'main' ? project.stagedMainScreens : project.stagedSkuScreens;
    const rawAdded = staged && staged.length
        ? staged.map((s) => ({
            ...s,
            cardIds: s.cardIds.length ? s.cardIds : (defaultCardIds.slice(0, 2)),
        }))
        : stage === 'main'
            ? createMainExtensionScreens(defaultCardIds)
            : createSkuExtensionScreens(defaultCardIds);
    return {
        ...project,
        screens: [...project.screens, ...rawAdded],
        enabledStages: { ...currentEnabled, [stage]: true },
        stagedMainScreens: stage === 'main' ? [] : project.stagedMainScreens,
        stagedSkuScreens: stage === 'sku' ? [] : project.stagedSkuScreens,
    };
}

/** 清洗泛化文件名（如粘贴截图生成的 image.png），避免垫图坞全是 image。 */
export function sanitizeCardTitle(rawFileName: string, nextIndex: number): string {
    const base = rawFileName.replace(/\.[^.]+$/, '').trim();
    if (!base || /^(image|img|photo|picture|paste|pasted|clipboard|screenshot|untitled|新建图片|图片)[\s_-]*\d*$/i.test(base)) {
        return `设定卡${nextIndex}`;
    }
    return base.slice(0, 20);
}

/** 将 AI 返回的 1-based 设定卡序号数组映射为去重后的 cardId 列表。 */
export function resolveCardIndicesToIds(
    cards: DetailRefCard[],
    indices: number[] | undefined,
    fallbackIds: string[],
): string[] {
    if (!cards.length) return [];
    const picked: string[] = [];
    const seen = new Set<string>();
    if (Array.isArray(indices)) {
        for (const raw of indices) {
            const idx = Math.floor(Number(raw)) - 1;
            if (idx >= 0 && idx < cards.length) {
                const id = cards[idx].id;
                if (!seen.has(id)) {
                    seen.add(id);
                    picked.push(id);
                }
            }
        }
    }
    if (picked.length) return picked;
    const validFallback = fallbackIds.filter((id) => cards.some((c) => c.id === id));
    return validFallback.length ? validFallback : [cards[0].id];
}

export function createDetailWorkflowProject(input?: {
    name?: string;
    template?: DetailTemplateKind;
    stylePreset?: DetailStylePreset;
    globalModelId?: string;
    globalPlatformGroup?: string;
    globalResolution?: string;
    chatModelId?: string;
    chatPlatformGroup?: string;
}): DetailWorkflowProject {
    const now = Date.now();
    const template = input?.template ?? 'home-appliance';
    return {
        id: uid(),
        name: input?.name?.trim() || '新建详情页项目',
        productAnchor: '',
        physicsRedlines: '正面视角背面接口被机身遮挡不可见；工作态开关必须压至通电端；严禁竞品 Logo/水印/参考图白框进入画面。',
        stylePreset: input?.stylePreset ?? 'bright-villa',
        customStyleNote: '',
        globalModelId: input?.globalModelId ?? '',
        globalPlatformGroup: input?.globalPlatformGroup ?? '',
        globalResolution: input?.globalResolution ?? '2K',
        chatModelId: input?.chatModelId ?? '',
        chatPlatformGroup: input?.chatPlatformGroup ?? '',
        concurrency: 2,
        cards: [],
        competitorRefs: [],
        auditSummary: '',
        screens: createTemplateScreens(template),
        enabledStages: { main: false, sku: false },
        stagedMainScreens: [],
        stagedSkuScreens: [],
        createdAt: now,
        updatedAt: now,
    };
}

export function createDefaultDetailWorkflowState(): DetailWorkflowStoreState {
    const project = createDetailWorkflowProject({
        name: '示例 · 家电详情页项目',
        template: 'home-appliance',
    });
    return { activeProjectId: project.id, projects: [project] };
}

export function duplicateDetailWorkflowProject(project: DetailWorkflowProject): DetailWorkflowProject {
    const now = Date.now();
    const cloned = structuredClone(project);
    cloned.id = uid();
    cloned.name = `${project.name}（副本）`;
    cloned.createdAt = now;
    cloned.updatedAt = now;
    cloned.screens = cloned.screens.map((screen) => ({
        ...screen,
        id: uid(),
        status: 'idle',
        retryBlocked: false,
        errorMsg: undefined,
        approvedHistoryId: undefined,
        historyIds: [],
    }));
    return cloned;
}

function sanitizeScreen(raw: unknown, fallbackIndex: number): DetailScreenItem | null {
    if (!raw || typeof raw !== 'object') return null;
    const item = raw as Record<string, unknown>;
    const versionsRaw = Array.isArray(item.versions) ? item.versions : [];
    const versions: DetailPromptVersion[] = versionsRaw
        .filter((v): v is Record<string, unknown> => Boolean(v && typeof v === 'object'))
        .map((v, idx) => ({
            id: typeof v.id === 'string' && v.id ? v.id : uid(),
            versionNumber: typeof v.versionNumber === 'number' && v.versionNumber > 0 ? v.versionNumber : idx + 1,
            prompt: typeof v.prompt === 'string' ? v.prompt : '',
            source: (typeof v.source === 'string' ? v.source : 'initial') as DetailPromptSource,
            changeSummary: typeof v.changeSummary === 'string' ? v.changeSummary : '',
            diagnosis: typeof v.diagnosis === 'string' ? v.diagnosis : undefined,
            mode: v.mode === 'single-point-edit' ? 'single-point-edit' : 'full',
            baseHistoryId: typeof v.baseHistoryId === 'string' ? v.baseHistoryId : undefined,
            createdAt: typeof v.createdAt === 'number' ? v.createdAt : Date.now(),
        }));
    const activeVersionId =
        typeof item.activeVersionId === 'string' && versions.some((v) => v.id === item.activeVersionId)
            ? item.activeVersionId
            : versions.at(-1)?.id ?? '';
    const statusRaw = typeof item.status === 'string' ? item.status : 'idle';
    // 重启后不让旧的 generating 状态一直卡死在界面上。
    const status =
        statusRaw === 'completed' || statusRaw === 'failed' || statusRaw === 'idle'
            ? statusRaw
            : item.retryBlocked
                ? 'failed'
                : 'idle';
    return {
        id: typeof item.id === 'string' && item.id ? item.id : uid(),
        code: typeof item.code === 'string' && item.code.trim() ? item.code.trim() : String(fallbackIndex + 1).padStart(2, '0'),
        kind: (VALID_KINDS.has(String(item.kind)) ? item.kind : 'detail') as DetailScreenKind,
        title: typeof item.title === 'string' && item.title.trim() ? item.title.trim() : `第 ${fallbackIndex + 1} 屏`,
        copyText: typeof item.copyText === 'string' ? item.copyText : '',
        leaveBlankNote: typeof item.leaveBlankNote === 'string' ? item.leaveBlankNote : '',
        ratio: (VALID_RATIOS.has(String(item.ratio)) ? item.ratio : '9:16') as DetailScreenRatio,
        cardIds: Array.isArray(item.cardIds) ? item.cardIds.filter((id): id is string => typeof id === 'string') : [],
        extraRefs: Array.isArray(item.extraRefs) ? item.extraRefs.filter(Boolean) as DetailScreenItem['extraRefs'] : [],
        versions,
        activeVersionId,
        overrideModelId: typeof item.overrideModelId === 'string' ? item.overrideModelId : undefined,
        overridePlatformGroup: typeof item.overridePlatformGroup === 'string' ? item.overridePlatformGroup : undefined,
        overrideResolution: typeof item.overrideResolution === 'string' ? item.overrideResolution : undefined,
        status,
        retryBlocked: Boolean(item.retryBlocked),
        errorMsg: typeof item.errorMsg === 'string' ? item.errorMsg : statusRaw === 'generating' && item.retryBlocked ? '上次任务中断，请先核对渠道任务避免重复扣费。' : undefined,
        approvedHistoryId: typeof item.approvedHistoryId === 'string' ? item.approvedHistoryId : undefined,
        historyIds: Array.isArray(item.historyIds) ? item.historyIds.filter((id): id is string => typeof id === 'string') : [],
    };
}

export function parseDetailWorkflowState(raw: unknown): DetailWorkflowStoreState {
    if (!raw || typeof raw !== 'object') return createDefaultDetailWorkflowState();
    const record = raw as { activeProjectId?: unknown; projects?: unknown };
    if (!Array.isArray(record.projects) || !record.projects.length) return createDefaultDetailWorkflowState();
    const projects: DetailWorkflowProject[] = [];
    for (const item of record.projects) {
        if (!item || typeof item !== 'object') continue;
        const p = item as Record<string, unknown>;
        const cards: DetailRefCard[] = Array.isArray(p.cards)
            ? p.cards
                .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object' && c.media))
                .map((c, idx) => ({
                    id: typeof c.id === 'string' && c.id ? c.id : uid(),
                    title: typeof c.title === 'string' && c.title.trim() ? c.title.trim() : `设定卡 ${idx + 1}`,
                    anchorNote: typeof c.anchorNote === 'string' ? c.anchorNote : '',
                    media: c.media as DetailRefCard['media'],
                }))
            : [];
        const cardIdSet = new Set(cards.map((c) => c.id));
        const screens = (Array.isArray(p.screens) ? p.screens : [])
            .map((s, idx) => sanitizeScreen(s, idx))
            .filter((s): s is DetailScreenItem => Boolean(s))
            .map((s) => ({ ...s, cardIds: s.cardIds.filter((id) => cardIdSet.has(id)) }));
        const concurrency = p.concurrency === 1 || p.concurrency === 3 ? p.concurrency : 2;
        const finalScreens = screens.length ? screens : createTemplateScreens('blank');
        const rawStages = p.enabledStages && typeof p.enabledStages === 'object'
            ? p.enabledStages as { main?: unknown; sku?: unknown }
            : undefined;
        const enabledStages = {
            main: rawStages ? Boolean(rawStages.main) : finalScreens.some((s) => s.kind === 'main'),
            sku: rawStages ? Boolean(rawStages.sku) : finalScreens.some((s) => s.kind === 'sku'),
        };
        const stagedMainScreens = (Array.isArray(p.stagedMainScreens) ? p.stagedMainScreens : [])
            .map((s, idx) => sanitizeScreen(s, idx))
            .filter((s): s is DetailScreenItem => Boolean(s));
        const stagedSkuScreens = (Array.isArray(p.stagedSkuScreens) ? p.stagedSkuScreens : [])
            .map((s, idx) => sanitizeScreen(s, idx))
            .filter((s): s is DetailScreenItem => Boolean(s));
        const now = Date.now();
        projects.push({
            id: typeof p.id === 'string' && p.id ? p.id : uid(),
            name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : '未命名详情页项目',
            productAnchor: typeof p.productAnchor === 'string' ? p.productAnchor : '',
            physicsRedlines: typeof p.physicsRedlines === 'string' ? p.physicsRedlines : '',
            stylePreset: (VALID_PRESETS.has(String(p.stylePreset)) ? p.stylePreset : 'bright-villa') as DetailStylePreset,
            customStyleNote: typeof p.customStyleNote === 'string' ? p.customStyleNote : '',
            globalModelId: typeof p.globalModelId === 'string' ? p.globalModelId : '',
            globalPlatformGroup: typeof p.globalPlatformGroup === 'string' ? p.globalPlatformGroup : '',
            globalResolution: typeof p.globalResolution === 'string' && p.globalResolution ? p.globalResolution : '2K',
            chatModelId: typeof p.chatModelId === 'string' ? p.chatModelId : '',
            chatPlatformGroup: typeof p.chatPlatformGroup === 'string' ? p.chatPlatformGroup : '',
            concurrency,
            cards,
            competitorRefs: Array.isArray(p.competitorRefs)
                ? p.competitorRefs.filter((r): r is DetailWorkflowProject['competitorRefs'][number] => Boolean(r && typeof r === 'object' && (r as { media?: unknown }).media))
                : [],
            auditSummary: typeof p.auditSummary === 'string' ? p.auditSummary : '',
            screens: finalScreens,
            enabledStages,
            stagedMainScreens,
            stagedSkuScreens,
            createdAt: typeof p.createdAt === 'number' ? p.createdAt : now,
            updatedAt: typeof p.updatedAt === 'number' ? p.updatedAt : now,
        });
    }
    if (!projects.length) return createDefaultDetailWorkflowState();
    const activeProjectId =
        typeof record.activeProjectId === 'string' && projects.some((p) => p.id === record.activeProjectId)
            ? record.activeProjectId
            : projects[0].id;
    return { activeProjectId, projects };
}

export function loadDetailWorkflowState(): DetailWorkflowStoreState {
    try {
        const raw = localStorage.getItem(getDetailWorkflowStorageKey());
        if (!raw) return createDefaultDetailWorkflowState();
        return parseDetailWorkflowState(JSON.parse(raw));
    } catch {
        return createDefaultDetailWorkflowState();
    }
}

export function saveDetailWorkflowState(state: DetailWorkflowStoreState): void {
    localStorage.setItem(getDetailWorkflowStorageKey(), JSON.stringify(state));
}

export function getActivePromptVersion(screen: DetailScreenItem): DetailPromptVersion | undefined {
    return screen.versions.find((v) => v.id === screen.activeVersionId) ?? screen.versions.at(-1);
}

export function resolveScreenCards(project: DetailWorkflowProject, screen: DetailScreenItem): DetailRefCard[] {
    const byId = new Map(project.cards.map((c) => [c.id, c]));
    return screen.cardIds.map((id) => byId.get(id)).filter((c): c is DetailRefCard => Boolean(c));
}

export function toggleScreenCard(screen: DetailScreenItem, cardId: string): DetailScreenItem {
    const exists = screen.cardIds.includes(cardId);
    return {
        ...screen,
        cardIds: exists
            ? screen.cardIds.filter((id) => id !== cardId)
            : [...screen.cardIds, cardId],
    };
}

export function reorderScreenCard(screen: DetailScreenItem, sourceCardId: string, targetCardId: string): DetailScreenItem {
    if (sourceCardId === targetCardId) return screen;
    const from = screen.cardIds.indexOf(sourceCardId);
    const to = screen.cardIds.indexOf(targetCardId);
    if (from < 0 || to < 0) return screen;
    const next = [...screen.cardIds];
    next.splice(from, 1);
    next.splice(to, 0, sourceCardId);
    return { ...screen, cardIds: next };
}

export function moveScreenCardStep(screen: DetailScreenItem, cardId: string, direction: -1 | 1): DetailScreenItem {
    const index = screen.cardIds.indexOf(cardId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= screen.cardIds.length) return screen;
    const next = [...screen.cardIds];
    [next[index], next[target]] = [next[target], next[index]];
    return { ...screen, cardIds: next };
}

export function addPromptVersion(
    screen: DetailScreenItem,
    input: {
        prompt: string;
        source: DetailPromptSource;
        changeSummary: string;
        diagnosis?: string;
        mode?: DetailPromptMode;
        baseHistoryId?: string;
    },
): DetailScreenItem {
    const maxVersion = screen.versions.reduce((max, v) => Math.max(max, v.versionNumber), 0);
    const version = createPromptVersion({
        versionNumber: maxVersion + 1,
        prompt: input.prompt,
        source: input.source,
        changeSummary: input.changeSummary,
        diagnosis: input.diagnosis,
        mode: input.mode,
        baseHistoryId: input.baseHistoryId,
    });
    return {
        ...screen,
        versions: [...screen.versions, version],
        activeVersionId: version.id,
    };
}

export function switchPromptVersion(screen: DetailScreenItem, versionId: string): DetailScreenItem {
    if (!screen.versions.some((v) => v.id === versionId)) return screen;
    return { ...screen, activeVersionId: versionId };
}

export function updateActivePromptText(screen: DetailScreenItem, prompt: string): DetailScreenItem {
    if (!screen.versions.length) {
        return addPromptVersion(screen, {
            prompt,
            source: 'manual',
            changeSummary: '手动编写',
            mode: 'full',
        });
    }
    const activeId = screen.activeVersionId || screen.versions.at(-1)!.id;
    return {
        ...screen,
        activeVersionId: activeId,
        versions: screen.versions.map((v) =>
            v.id === activeId ? { ...v, prompt } : v,
        ),
    };
}

export function moveScreenOrder(screens: DetailScreenItem[], screenId: string, direction: -1 | 1): DetailScreenItem[] {
    const index = screens.findIndex((s) => s.id === screenId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= screens.length) return screens;
    const next = [...screens];
    [next[index], next[target]] = [next[target], next[index]];
    return next;
}

export function formatRefOrderLabels(cards: DetailRefCard[], extraCount = 0): string {
    const parts = cards.map((card, idx) => `图${idx + 1}=${card.title}`);
    for (let i = 0; i < extraCount; i += 1) {
        parts.push(`图${cards.length + i + 1}=本屏补图${i + 1}`);
    }
    return parts.length ? parts.join(' / ') : '未绑定设定卡';
}

/**
 * 第一行会直接被画布原生 mediaSendNodes.ts 提取为节点名，全文则写入 node.prompt 备注。
 */
export function formatCanvasSendPrompt(
    screen: DetailScreenItem,
    version: DetailPromptVersion | undefined,
    cards: DetailRefCard[],
): string {
    const refLabels = cards.length
        ? cards.map((_, idx) => `图${idx + 1}`).join('+')
        : '无设定卡';
    const header = `${screen.code}屏·${screen.title} [${screen.ratio} | ${refLabels}${version ? ` | V${version.versionNumber}` : ''}]`;
    const body = version?.prompt?.trim() || screen.copyText?.trim() || '（暂无提示词）';
    const notes: string[] = [];
    if (version?.mode === 'single-point-edit') {
        notes.push('模式：单点局部精修（以当前选中成图为底图）');
    }
    if (screen.leaveBlankNote.trim()) {
        notes.push(`后期留白：${screen.leaveBlankNote.trim()}`);
    }
    if (version?.diagnosis?.trim()) {
        notes.push(`上轮诊断：\n${version.diagnosis.trim()}`);
    }
    return [header, '', body, ...(notes.length ? ['', '---', ...notes] : [])].join('\n');
}

export function buildPromptsMarkdownExport(project: DetailWorkflowProject): string {
    const preset = STYLE_PRESET_META[project.stylePreset];
    const lines: string[] = [
        `# ${project.name}｜Stage 3 全套生图提示词总案`,
        '',
        '## 一、核心参考图固定编号规范',
        '| 固定编号 | 设定卡名称 | 核心锁定内容 |',
        '| :--- | :--- | :--- |',
        ...(project.cards.length
            ? project.cards.map((card, i) => `| 图${i + 1} | ${card.title} | ${card.anchorNote || '外观/比例/材质/接口锚定'} |`)
            : ['| （暂未上传设定卡） | - | - |']),
        '',
        '## 二、全局美学与防错红线',
        `- **风格预设**：${preset.label}`,
        `- **实景标准**：${project.customStyleNote || preset.sceneCue}`,
        `- **技术剖面标准**：${preset.techCue}`,
        `- **色彩体系**：${preset.paletteCue}`,
        `- **真机硬锁定锚点**：${project.productAnchor || '（待补充）'}`,
        `- **物理与防错红线**：${project.physicsRedlines || '（待补充）'}`,
        '',
        '## 三、全套逐屏垫图映射表',
        '| 屏序 | 模块主题 | 类型 | 推荐画幅 | 按序上传参考图 | 当前版本 |',
        '| :--- | :--- | :--- | :--- | :--- | :--- |',
        ...project.screens.map((screen) => {
            const cards = resolveScreenCards(project, screen);
            const active = getActivePromptVersion(screen);
            const refs = formatRefOrderLabels(cards, screen.extraRefs.length);
            const kindLabel = screen.kind === 'detail' ? '详情屏' : screen.kind === 'main' ? '主图' : 'SKU';
            return `| ${screen.code} | ${screen.title} | ${kindLabel} | ${screen.ratio} | ${refs} | ${active ? `V${active.versionNumber}` : '未写'} |`;
        }),
        '',
        '## 四、逐屏开箱即用生图提示词',
        '',
    ];
    for (const screen of project.screens) {
        const cards = resolveScreenCards(project, screen);
        const active = getActivePromptVersion(screen);
        lines.push(`### ${screen.code}｜${screen.title}`);
        lines.push(`- **推荐比例**：\`${screen.ratio}\``);
        lines.push(`- **引用参考图**：${formatRefOrderLabels(cards, screen.extraRefs.length)}`);
        if (screen.copyText.trim()) lines.push(`- **文案/卖点**：${screen.copyText.trim()}`);
        if (screen.leaveBlankNote.trim()) lines.push(`- **后期留白**：${screen.leaveBlankNote.trim()}`);
        if (active) {
            lines.push(`- **当前版本**：V${active.versionNumber}（${DETAIL_SOURCE_LABEL[active.source]}）`);
            lines.push('', '```text', active.prompt.trim(), '```', '');
        } else {
            lines.push('- **当前版本**：暂未生成提示词', '');
        }
    }
    return lines.join('\n');
}
