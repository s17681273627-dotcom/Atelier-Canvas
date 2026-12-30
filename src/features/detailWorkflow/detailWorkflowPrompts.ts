import {
    STYLE_PRESET_META,
    formatRefOrderLabels,
    resolveScreenCards,
} from './detailWorkflowStore';
import type {
    DetailRefCard,
    DetailScreenItem,
    DetailScreenKind,
    DetailScreenRatio,
    DetailWorkflowProject,
} from './detailWorkflowTypes';

export interface Stage1AuditScreenDraft {
    code: string;
    kind: DetailScreenKind;
    title: string;
    copyText: string;
    leaveBlankNote: string;
    ratio: DetailScreenRatio;
}

export interface Stage1AuditResult {
    auditSummary: string;
    productAnchor?: string;
    physicsRedlines?: string;
    styleSuggestion?: string;
    screens: Stage1AuditScreenDraft[];
}

export interface RewritePromptResult {
    prompt: string;
    changeSummary: string;
    diagnosis?: string;
}

/** 从 LLM 响应中健壮提取 JSON 对象（支持 ```json 包裹或前后附带解释文本）。 */
export function parseJsonObjectFromLlm(text: string): Record<string, unknown> | null {
    const trimmed = text.trim();
    if (!trimmed) return null;
    const candidates: string[] = [
        trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim(),
    ];
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
        candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
    }
    for (const candidate of candidates) {
        try {
            const parsed = JSON.parse(candidate);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                return parsed as Record<string, unknown>;
            }
        } catch {
            /* try next candidate */
        }
    }
    return null;
}

function describeStyleBlock(project: DetailWorkflowProject): string {
    const preset = STYLE_PRESET_META[project.stylePreset];
    if (project.stylePreset === 'custom' && project.customStyleNote.trim()) {
        return `自定义风格：${project.customStyleNote.trim()}`;
    }
    return [
        `风格预设：${preset.label}`,
        `实景屏标准：${project.customStyleNote.trim() || preset.sceneCue}`,
        `技术/剖面屏标准：${preset.techCue}`,
        `色彩配比：${preset.paletteCue}`,
    ].join('\n');
}

function describeScreenRefTable(cards: DetailRefCard[], extraCount: number): string {
    if (!cards.length && !extraCount) {
        return '（本屏尚未绑定设定卡，请用纯文字严谨描述自有产品主体，不要虚构 图1/图2）';
    }
    const lines = cards.map((card, idx) => `图${idx + 1}：${card.title}${card.anchorNote ? `（锁定：${card.anchorNote}）` : ''}`);
    for (let i = 0; i < extraCount; i += 1) {
        lines.push(`图${cards.length + i + 1}：本屏临时补挂实拍细节图 ${i + 1}`);
    }
    return lines.join('\n');
}

/**
 * 纯本地零 API 兜底 7 段式提示词生成器，确保即使未配置聊天模型也能立即获得结构规范的初版词。
 */
export function buildDeterministicFallbackPrompt(
    project: DetailWorkflowProject,
    screen: DetailScreenItem,
): string {
    const cards = resolveScreenCards(project, screen);
    const preset = STYLE_PRESET_META[project.stylePreset];
    const hasRefs = cards.length > 0 || screen.extraRefs.length > 0;
    const refSummary = formatRefOrderLabels(cards, screen.extraRefs.length);
    const leadRef = hasRefs ? '图1' : '自有真机产品';
    const isTech = /剖面|电机|泵头|芯片|主板|数显|参数|对比|规格|sku|SKU|全家福/.test(`${screen.title} ${screen.kind}`);
    const sceneLine = isTech
        ? (project.customStyleNote.trim() || preset.techCue)
        : (project.customStyleNote.trim() || preset.sceneCue);
    const subjectLine = project.productAnchor.trim()
        || `${leadRef}所展示的产品外观轮廓、比例、材质纹理、铭牌文字、开关与接口位置 100% 保持一致`;

    const segments = [
        `【1. 画幅与美学定调】${screen.ratio} 竖/方构图商业级电商视觉大片，${preset.label}。${project.stylePreset === 'custom' ? '' : preset.paletteCue}严禁将参考图的白框、背景、标注文字或角标带入最终画面。`,
        `【2. 镜头机位与主体占比】专业商业摄影视角，突出本屏主题「${screen.title}」。${screen.kind === 'main' ? '主机占据画面视觉中心 58%–68% 面积，构图饱满有冲击力。' : screen.kind === 'sku' ? '统一亮净棚拍底座与平视微俯角度，机身比例严格准确，切忌拉胖或压扁。' : '低机位/标准商业焦段清晰交代空间透视与主体体量，主体横向跨度醒目，f/2.4 浅景深自然虚化中远景杂物。'}`,
        `【3. 真机硬锁定】${hasRefs ? `严格按 ${refSummary} 锁定自有产品真机身份：` : ''}${subjectLine}。`,
        `【4. 物理因果与空间遮挡】${project.physicsRedlines.trim() || '正面视角中背面接口被机身完全遮挡不可见，严禁从错误侧面穿出管线；通电/工作状态下开关必须压向工作端，手持操作时手指紧握触发扳机。'}`,
        `【5. 场景光影氛围】${sceneLine} 光影自然真实，高光克制、暗部通透，产品边缘轮廓光清晰分离主体与背景。`,
        `【6. 排版层级与后期留白】${screen.copyText.trim() ? `文字信息精炼排版：${screen.copyText.trim()}。主标题粗黑体醒目，副文案细体拉大字重对比，避免臃肿厚框。` : '标题与卖点简洁清晰，主副标题字重对比鲜明。'}${screen.leaveBlankNote.trim() ? ` 后期留白要求：${screen.leaveBlankNote.trim()}。` : ''}`,
        `【7. 画质与防错底线】8K 超清商业摄影质感，结构锐利真实，中文笔画工整无错别字、无乱码、无水印、无竞品 Logo。`,
    ];
    return segments.join('\n');
}

export function buildStage1AuditPrompt(project: DetailWorkflowProject, rawSheetDigest: string): string {
    return `你是资深电商家电视觉总监。请阅读以下从需求表格解包出的全部文案与批注，严格执行全局 5 项排雷并拆解为标准详情页/主图/SKU 规划 JSON。

【全局 5 项排雷清单】
1. 清除竞品品牌名、他厂证书编号或参考图中的第三方水印文字；
2. 剔除截图里“顶部”按钮、滚动条、浏览器 UI、AI 水印提示；
3. 修正错别字、重复词与语病；
4. 纠正明显错位的卖点/图注；
5. 剔除与新款硬件冲突的旧款参数或旧结构描述（拿不准的实测值标注“留白待核实”，绝不编造参数）。

【当前项目信息】
- 产品名：${project.name}
- 已知真机锚点：${project.productAnchor || '（尚未填写，请从表格中提炼）'}
- 现有风格方向：${STYLE_PRESET_META[project.stylePreset].label}

【表格原文摘要】
${rawSheetDigest}

【输出要求】
只输出一个合法 JSON 对象，不要输出 Markdown 解释文字：
{
  "auditSummary": "不超过 400 字的 5 项排雷结论与缺口提醒",
  "productAnchor": "不超过 200 字的真机外观硬锁定要点",
  "physicsRedlines": "不超过 200 字的物理连接/开关/禁止项红线",
  "styleSuggestion": "不超过 120 字的整体视觉基调建议",
  "screens": [
    {
      "code": "01",
      "kind": "detail",
      "title": "模块短标题",
      "copyText": "清洗后的精确文案与卖点",
      "leaveBlankNote": "后期需留白/待贴 Logo/待填参数处（无则填空字符串）",
      "ratio": "9:16"
    }
  ]
}
注意：kind 只能是 "detail" | "main" | "sku"；ratio 只能是 "9:16" | "3:4" | "1:1" | "4:5" | "16:9"；详情屏用 "01".."18"，主图用 "M1".."M7"，SKU 用 "S1".."S8"。`;
}

export function buildBatchInitialPromptsInstruction(
    project: DetailWorkflowProject,
    targetScreens: DetailScreenItem[],
): string {
    const screenSpecs = targetScreens.map((screen) => {
        const cards = resolveScreenCards(project, screen);
        return [
            `---`,
            `screenId: ${screen.id}`,
            `屏序与主题: ${screen.code} | ${screen.title}（类型: ${screen.kind}, 画幅: ${screen.ratio}）`,
            `本屏可用设定卡（只能引用这里列出的 图N 编号，严禁引用未列出的图号）:`,
            describeScreenRefTable(cards, screen.extraRefs.length),
            `文案/卖点: ${screen.copyText.trim() || '（无特定文案，围绕标题精炼撰写）'}`,
            `后期留白要求: ${screen.leaveBlankNote.trim() || '（无）'}`,
        ].join('\n');
    }).join('\n');

    return `你是资深电商详情页商业摄影与 AI 生图提示词专家。请严格遵循 7 段式高保真骨架，为下方每一屏生成可直接用于生图的**完整纯中文提示词**。

【全局美学系统】
${describeStyleBlock(project)}

【真机硬锁定锚点】
${project.productAnchor.trim() || '严格锁定每一屏绑定设定卡的机身轮廓、比例、材质、铭牌、开关与接口细节。'}

【全局物理因果与防错红线】
${project.physicsRedlines.trim() || '正面视角背面接口被遮挡不可见；工作态开关压平至通电端；严禁将参考图白框/标注字/竞品标带入画面；未核实参数与检测报告框保持留白。'}

【7 段式必含骨架（每一屏提示词都要自然完整覆盖，纯中文）】
1. 画幅与美学定调（明确比例、商业质感、禁止参考图白框与角标文字带入）
2. 镜头机位与主体占比（焦段、俯仰角、主机占比与景深）
3. 绝对主体硬锁定（只引用本屏实际绑定的 图1/图2.. 编号）
4. 物理因果与空间遮挡逻辑（接口遮挡、开关工作态、手指握扳机才出水等）
5. 场景、人物与光影氛围（统一场地材质与光线方向）
6. 文字排版或后期留白区（精确文案层级与字重对比，留白要求显式写出面积和位置）
7. 画质与防错底线（8K 商业摄影质感、中文工整无错别字、零水印）

【待生成屏清单】
${screenSpecs}

【输出要求】
只输出一个合法 JSON 对象，键名固定为 items：
{
  "items": [
    {
      "screenId": "对应上面传入的 screenId",
      "prompt": "完整可直接复制生图的 7 段式纯中文提示词"
    }
  ]
}`;
}

export function buildSingleRewritePrompt(
    project: DetailWorkflowProject,
    screen: DetailScreenItem,
    currentPrompt: string,
    userInstruction: string,
): string {
    const cards = resolveScreenCards(project, screen);
    return `你是资深电商详情视觉提示词总监。用户对当前屏的提示词不满意，需要你输出**完整可独立生图的整屏重写提示词**（7 段式骨架）。

【全局美学系统】
${describeStyleBlock(project)}

【真机硬锁定锚点】
${project.productAnchor.trim() || '严格锁定设定卡外观、比例、材质、铭牌与接口。'}

【全局物理与防错红线】
${project.physicsRedlines.trim() || '正面视角背面接口被遮挡不可见；工作态开关压平至通电端；严禁参考图白框/标注字/竞品标进入画面。'}

【当前屏信息】
- 屏序与主题：${screen.code}｜${screen.title}（类型：${screen.kind}，画幅：${screen.ratio}）
- 文案/卖点：${screen.copyText.trim() || '（无）'}
- 后期留白：${screen.leaveBlankNote.trim() || '（无）'}
- 本屏实际按序上传的参考图（正文**只能**使用以下编号）：
${describeScreenRefTable(cards, screen.extraRefs.length)}

【原提示词】
${currentPrompt || '（原提示词为空）'}

【用户本轮修改指令】
${userInstruction.trim() || '请按 7 段式高保真骨架优化主体占比、物理因果真实度、排版层级对比与画面商业质感。'}

【输出要求】
只输出一个合法 JSON 对象：
{
  "changeSummary": "不超过 40 字概括本轮核心改动",
  "prompt": "全新的完整 7 段式纯中文生图提示词"
}`;
}

export function buildDiagnoseAndRewritePrompt(
    project: DetailWorkflowProject,
    screen: DetailScreenItem,
    currentPrompt: string,
    userInstruction: string,
    hasCardImages: boolean,
): string {
    const cards = resolveScreenCards(project, screen);
    const orderNote = hasCardImages
        ? `你收到的第 1 张图片是【待检成图】；其后的图片按顺序对应本屏设定卡：\n${describeScreenRefTable(cards, screen.extraRefs.length)}`
        : '你收到的第 1 张图片是【待检成图】（当前未附带设定卡图片，请依据文字锚点审查）。';
    return `你是资深电商详情页 AI 视觉质检总监。请先对照真机设定卡严格审查【待检成图】，列出全部肉眼可见的穿帮与可优化项，再直接给出**整屏完整重写提示词**。

【图片说明】
${orderNote}

【6 维 / 10 类高频穿帮核查矩阵】
1. 主体体量与比例（是否过小、拉胖或压扁）；
2. 物理因果与空间遮挡（进出水管/线缆是否从错误侧面穿出、开关未开却工作、手未握扳机就出水）；
3. 硬件结构真实度（泵头/散热口/芯片/短枪长度/压力表朝向是否失真）；
4. 版式与字级（卡片臃肿、字体全加粗、错别字、该留白处被乱填）；
5. 参考图污染（是否带入参考图白框、标注字、竞品标、水印）；
6. 光影氛围与贴标清晰度。

【当前项目与屏信息】
- 屏序与主题：${screen.code}｜${screen.title}（画幅：${screen.ratio}）
- 文案/卖点：${screen.copyText.trim() || '（无）'}
- 后期留白：${screen.leaveBlankNote.trim() || '（无）'}
- 真机锚点：${project.productAnchor.trim() || '严格锁定设定卡真机外观'}
- 物理红线：${project.physicsRedlines.trim() || '正面遮挡背面接口、工作态开关压平'}
- 风格系统：${STYLE_PRESET_META[project.stylePreset].label}

【原提示词】
${currentPrompt || '（无）'}

【用户补充意见】
${userInstruction.trim() || '请主动找出全部穿帮与不足并整屏优化重写。'}

【输出要求】
只输出一个合法 JSON 对象：
{
  "diagnosis": "用条目清晰列出【待检成图】中发现的全部具体问题（物理/结构/比例/排版/文字/光影）",
  "changeSummary": "不超过 40 字概括本轮重写修正了哪几个硬约束",
  "prompt": "修复上述全部问题后的完整 7 段式纯中文生图提示词（正文中 图1/图2 仍按本屏设定卡编号指代，不要把待检成图写进正文）"
}`;
}

export function buildSinglePointEditPrompt(
    project: DetailWorkflowProject,
    screen: DetailScreenItem,
    currentPrompt: string,
    userInstruction: string,
): string {
    const cards = resolveScreenCards(project, screen);
    const shiftedRefs = cards.length || screen.extraRefs.length
        ? [
            '图1：当前满意的底图（锁死其余 95% 像素、构图、人物、背景与光影完全不变）',
            ...cards.map((card, idx) => `图${idx + 2}：${card.title}${card.anchorNote ? `（局部参照：${card.anchorNote}）` : ''}`),
            ...screen.extraRefs.map((_, idx) => `图${cards.length + idx + 2}：本屏临时补挂细节图 ${idx + 1}`),
        ].join('\n')
        : '图1：当前满意的底图（锁死其余 95% 像素、构图、人物、背景与光影完全不变）';
    return `你是资深电商修图提示词专家。用户明确表示当前成图主体构图与大部分画面已满意，**只要求修改某一个局部细节**。请编写强约束的**单点局部精修提示词**。

【本次单点精修传图顺序】
${shiftedRefs}

【当前屏信息】
- 屏序与主题：${screen.code}｜${screen.title}（画幅：${screen.ratio}）
- 原提示词摘要：${currentPrompt.slice(0, 600)}
- 真机红线：${project.physicsRedlines.trim() || '遵循真实工业结构与光影一致性'}

【用户指定的局部修改点】
${userInstruction.trim() || '仅优化局部细节清晰度与真实感'}

【输出要求】
生成的提示词必须明确开头声明“严格以图1作为编辑底图，仅针对以下单一局部进行精准修改，画面其余全部像素、主体构图、人物姿态、背景、光线、色调与已有文字 100% 保持原样不变”，并在结尾强调无接缝融合、无水印、无新增畸变。
只输出一个合法 JSON 对象：
{
  "changeSummary": "不超过 35 字说明这次局部精修只改哪里",
  "prompt": "强约束单点局部精修中文提示词"
}`;
}

export function parseStage1AuditResult(text: string): Stage1AuditResult {
    const parsed = parseJsonObjectFromLlm(text);
    if (!parsed) throw new Error('分析模型未返回有效的排雷拆屏 JSON，请重试或更换分析模型。');
    const validKinds = new Set<string>(['detail', 'main', 'sku']);
    const validRatios = new Set<string>(['9:16', '3:4', '1:1', '4:5', '16:9']);
    const rawScreens = Array.isArray(parsed.screens) ? parsed.screens : [];
    const screens: Stage1AuditScreenDraft[] = rawScreens
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .map((s, idx) => {
            const kind = validKinds.has(String(s.kind)) ? (s.kind as DetailScreenKind) : 'detail';
            const ratio = validRatios.has(String(s.ratio))
                ? (s.ratio as DetailScreenRatio)
                : kind === 'detail' ? '9:16' : '1:1';
            return {
                code: typeof s.code === 'string' && s.code.trim() ? s.code.trim() : String(idx + 1).padStart(2, '0'),
                kind,
                title: typeof s.title === 'string' && s.title.trim() ? s.title.trim() : `第 ${idx + 1} 屏`,
                copyText: typeof s.copyText === 'string' ? s.copyText.trim() : '',
                leaveBlankNote: typeof s.leaveBlankNote === 'string' ? s.leaveBlankNote.trim() : '',
                ratio,
            };
        });
    return {
        auditSummary: typeof parsed.auditSummary === 'string' ? parsed.auditSummary.trim() : '已完成排雷拆屏。',
        productAnchor: typeof parsed.productAnchor === 'string' ? parsed.productAnchor.trim() : undefined,
        physicsRedlines: typeof parsed.physicsRedlines === 'string' ? parsed.physicsRedlines.trim() : undefined,
        styleSuggestion: typeof parsed.styleSuggestion === 'string' ? parsed.styleSuggestion.trim() : undefined,
        screens,
    };
}

export function parseRewritePromptResult(text: string): RewritePromptResult {
    const parsed = parseJsonObjectFromLlm(text);
    if (parsed && typeof parsed.prompt === 'string' && parsed.prompt.trim()) {
        return {
            prompt: parsed.prompt.trim(),
            changeSummary: typeof parsed.changeSummary === 'string' && parsed.changeSummary.trim()
                ? parsed.changeSummary.trim()
                : 'AI 重写优化',
            diagnosis: typeof parsed.diagnosis === 'string' && parsed.diagnosis.trim()
                ? parsed.diagnosis.trim()
                : undefined,
        };
    }
    const clean = text.trim();
    if (!clean || clean.startsWith('{') || clean.startsWith('[')) {
        throw new Error('模型未返回有效提示词，请重试或更换分析模型。');
    }
    return { prompt: clean, changeSummary: 'AI 重写优化' };
}

export function parseBatchPromptsResult(text: string): Map<string, string> {
    const parsed = parseJsonObjectFromLlm(text);
    const map = new Map<string, string>();
    const items = parsed && Array.isArray(parsed.items) ? parsed.items : [];
    for (const entry of items) {
        if (!entry || typeof entry !== 'object') continue;
        const record = entry as Record<string, unknown>;
        if (typeof record.screenId === 'string' && typeof record.prompt === 'string' && record.prompt.trim()) {
            map.set(record.screenId, record.prompt.trim());
        }
    }
    return map;
}
