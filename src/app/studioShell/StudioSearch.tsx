import { FolderOpen, LayoutGrid, MessageSquare, Search, Wrench, Zap, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ProjectMeta } from '../../utils/projectStore';
import { privateProjectName, useProjectPrivacy } from '../../utils/projectPrivacy';
import { toastError } from '../../utils/toastStore';
import { creationTools, gameTools } from '../../features/toolbox/toolboxCatalog';
import { patternTools } from '../../features/patternStudio/patternCatalog';
import { DESIGN_TOOLS } from '../../features/interiorDesign/interiorDesign';
import { tUi, useUiLanguage } from '../../i18n/uiLanguage';
import { beginNewStudioHomeChat, openStudioHomeChat } from './studioHomeChat';
import { bindStudioHomeLocalSkillRoot, openStudioHomeLocalSkillRoot, useStudioHomeLocalSkillNavigation } from './studioHomeLocalSkill';
import { setStudioHomeProductMode } from './studioHomeMode';
import { useStudioHomeThreads } from './studioHomeThreads';
import { conversationWorkspaceTitle, selectHomeSidebarThreads, useConversationView } from './studioConversationListState';
import { createStudioCanvas, goStudioCanvas, goStudioHome, goStudioProjects, openStudioProject, setStudioView } from './studioShellStore';
import { readStudioProjectsFile, type StudioProject } from './studioProjectTreeStore';
import { openStudioToolboxHome, openStudioToolboxTool } from './studioToolboxSession';
import { filterStudioSearch, STUDIO_SEARCH_OPEN_EVENT, STUDIO_SEARCH_TABS, type StudioSearchItem, type StudioSearchTab } from './studioSearchState';
import './studioSearch.css';

const icons = { '操作': Zap, '对话': MessageSquare, '画布': LayoutGrid, '工作区': FolderOpen, '工具': Wrench };

function SearchPanel({ projects, onClose }: { projects: ProjectMeta[]; onClose: () => void }) {
    useUiLanguage();
    const dialog = useRef<HTMLDialogElement>(null);
    const input = useRef<HTMLInputElement>(null);
    const list = useRef<HTMLDivElement>(null);
    const revealSelection = useRef(false);
    const [query, setQuery] = useState('');
    const [tab, setTab] = useState<StudioSearchTab>('全部');
    const [selected, setSelected] = useState(0);
    const [folders, setFolders] = useState<StudioProject[]>([]);
    const [folderError, setFolderError] = useState(false);
    const threads = useStudioHomeThreads();
    const navigation = useStudioHomeLocalSkillNavigation();
    const preferences = useConversationView();
    const privacy = useProjectPrivacy();
    useEffect(() => {
        const node = dialog.current;
        const previousFocus = document.activeElement;
        node?.showModal();
        input.current?.focus();
        let current = true;
        void readStudioProjectsFile().then(file => { if (current) setFolders(file.projects); })
            .catch(() => { if (current) setFolderError(true); });
        return () => {
            current = false;
            node?.close();
            if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
        };
    }, []);
    const items = useMemo(() => {
        const result: StudioSearchItem[] = [];
        const action = (id: string, title: string, detail: string, run: StudioSearchItem['run']) => result.push({ id, category: '操作', title: tUi(title), detail: tUi(detail), run });
        action('new-chat', '新建对话', 'Chat', () => { setStudioHomeProductMode('chat'); beginNewStudioHomeChat(); goStudioHome(false); });
        action('new-canvas', '新建画布', '画布', createStudioCanvas);
        action('add-workspace', '打开工作区文件夹', 'Harness', async () => {
            const path = await bindStudioHomeLocalSkillRoot();
            if (path) { setStudioHomeProductMode('local-skill'); goStudioHome(false); }
        });
        action('canvas', '回到画布', '继续当前画布', goStudioCanvas);
        action('projects', '打开项目库', '项目与画布', goStudioProjects);
        action('generation', '打开言绘', '图片、视频与音频创作', () => setStudioView('generation'));
        action('detail-workflow', '打开详情页大师', '表格拆屏、设定卡锁机与整套出图', () => setStudioView('detail-workflow'));
        action('materials', '打开素材管理', '浏览与管理素材', () => setStudioView('materials'));
        action('bots', '打开 Bot', '助手与群聊', () => setStudioView('bots'));
        action('toolbox', '打开工具', '创作与游戏工具', openStudioToolboxHome);
        action('inspiration', '打开灵感库', '创作参考', () => setStudioView('inspiration'));
        selectHomeSidebarThreads(threads, navigation.workspaces).filter(thread => !thread.archived).forEach(thread => {
            const workspace = thread.rootPath ? conversationWorkspaceTitle(thread.rootPath, preferences.workspaceNames) : '';
            result.push({ id: `thread:${thread.id}`, category: '对话', title: thread.title,
                detail: thread.kind === 'chat' ? 'Chat' : `Harness · ${workspace}`, keywords: thread.rootPath, updatedAt: thread.updatedAt,
                run: () => {
                    setStudioHomeProductMode(thread.kind);
                    if (thread.kind === 'chat') openStudioHomeChat(thread.id);
                    else if (thread.rootPath) openStudioHomeLocalSkillRoot(thread.rootPath, thread.id);
                    goStudioHome(false);
                } });
        });
        [...projects].sort((a, b) => b.updatedAt - a.updatedAt).forEach(canvas => {
            const folder = folders.find(item => item.canvasIds.includes(canvas.id));
            result.push({ id: `canvas:${canvas.id}`, category: '画布', title: privateProjectName(canvas.name, privacy, '未命名画布'),
                detail: privateProjectName(folder?.name, privacy, tUi('未归档画布')), updatedAt: canvas.updatedAt,
                run: () => openStudioProject(canvas.id, canvas.name) });
        });
        navigation.workspaces.forEach(path => result.push({ id: `workspace:${path}`, category: '工作区',
            title: conversationWorkspaceTitle(path, preferences.workspaceNames), detail: path,
            run: () => { setStudioHomeProductMode('local-skill'); openStudioHomeLocalSkillRoot(path); goStudioHome(false); } }));
        [...creationTools, ...gameTools, ...patternTools, ...DESIGN_TOOLS].forEach(tool => result.push({ id: `tool:${tool.id}`, category: '工具',
            title: tUi(tool.label), detail: tUi(tool.description), run: () => openStudioToolboxTool(tool.id, tool.label) }));
        return result;
    }, [projects, folders, threads, navigation.workspaces, preferences.workspaceNames, privacy]);
    const visible = useMemo(() => {
        const results = filterStudioSearch(items, tab, query);
        return query.trim() || tab !== '全部' ? results : (['操作', '对话', '画布'] as const)
            .flatMap(category => results.filter(item => item.category === category).slice(0, category === '操作' ? 3 : 6));
    }, [items, tab, query]);
    const active = Math.min(selected, Math.max(0, visible.length - 1));
    useLayoutEffect(() => { if (list.current) list.current.scrollTop = 0; }, [query, tab]);
    useLayoutEffect(() => {
        if (!revealSelection.current) return;
        revealSelection.current = false;
        list.current?.querySelector(`#studio-search-result-${active}`)?.scrollIntoView({ block: 'nearest' });
    }, [active]);
    const choose = (item: StudioSearchItem) => {
        onClose();
        requestAnimationFrame(() => {
            setTimeout(() => {
                void Promise.resolve().then(item.run).catch(error => toastError(error instanceof Error ? error.message : tUi('无法打开搜索结果')));
            }, 0);
        });
    };
    const switchTab = (next: StudioSearchTab) => { setTab(next); setSelected(0); input.current?.focus(); };
    return createPortal(<dialog ref={dialog} className="studio-search-dialog" aria-label={tUi('全局搜索')}
        onCancel={event => { event.preventDefault(); onClose(); }}
        onClick={event => { if (event.target === event.currentTarget) { const rect = event.currentTarget.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose(); } }}
        onKeyDown={event => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return;
            if (event.target === input.current && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) { event.preventDefault(); revealSelection.current = true; setSelected((active + (event.key === 'ArrowDown' ? 1 : -1) + visible.length) % (visible.length || 1)); }
            if (event.key === 'Enter' && event.target === input.current && visible[active]) { event.preventDefault(); choose(visible[active]); }
        }}>
        <div className="studio-search-top">
            <div className="studio-search-tabs" role="tablist" aria-label={tUi('搜索分类')} onKeyDown={event => {
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                event.preventDefault();
                const index = STUDIO_SEARCH_TABS.indexOf(tab);
                const next = event.key === 'Home' ? 0 : event.key === 'End' ? STUDIO_SEARCH_TABS.length - 1
                    : (index + (event.key === 'ArrowRight' ? 1 : -1) + STUDIO_SEARCH_TABS.length) % STUDIO_SEARCH_TABS.length;
                setTab(STUDIO_SEARCH_TABS[next]);
                setSelected(0);
                event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
            }}>{STUDIO_SEARCH_TABS.map(value => <button key={value} type="button" role="tab" aria-selected={tab === value} aria-controls="studio-search-results" tabIndex={tab === value ? 0 : -1} onClick={() => switchTab(value)}>{tUi(value)}</button>)}</div>
            <button className="studio-search-close" type="button" aria-label={tUi('关闭搜索')} onClick={onClose}><X size={18} /></button>
        </div>
        <div className="studio-search-input"><Search size={21} /><input ref={input} role="combobox" aria-expanded="true" aria-controls="studio-search-results" aria-autocomplete="list" aria-activedescendant={visible.length ? `studio-search-result-${active}` : undefined} aria-label={tUi('搜索对话、画布、工作区或工具')} placeholder={tUi('搜索对话、画布，或运行操作…')} maxLength={500} value={query} onChange={event => { setQuery(event.currentTarget.value.replace(/\0/g, '')); setSelected(0); }} /></div>
        <div ref={list} id="studio-search-results" className="studio-search-results" role="listbox" aria-label={tUi('搜索结果')}>
            {visible.map((item, index) => {
                const Icon = icons[item.category];
                const heading = index === 0 || visible[index - 1].category !== item.category;
                return <div key={item.id} role="presentation">
                    {heading && <div className="studio-search-heading">{tUi(!query.trim() && item.category === '操作' ? '快捷操作' : !query.trim() && item.category === '对话' ? '最近对话' : !query.trim() && item.category === '画布' ? '最近画布' : item.category)}</div>}
                    <button type="button" id={`studio-search-result-${index}`} role="option" aria-selected={index === active} tabIndex={-1} className={`studio-search-result${index === active ? ' is-selected' : ''}`} onPointerEnter={() => setSelected(index)} onClick={() => choose(item)} title={`${item.title}\n${item.detail}`}>
                        <Icon size={19} strokeWidth={1.65} /><span className="studio-search-title">{item.title}</span><span className="studio-search-detail">{item.detail}</span>
                    </button>
                </div>;
            })}
            {!visible.length && <div className="studio-search-empty"><Search size={28} /><span>{tUi('没有找到匹配结果')}</span><small>{tUi('试试其他关键词或分类')}</small></div>}
        </div>
        <div className="studio-search-footer"><span><kbd>↑</kbd><kbd>↓</kbd> {tUi('选择')} <kbd>Enter</kbd> {tUi('打开')} <kbd>Esc</kbd> {tUi('关闭')}</span><span aria-live="polite">{folderError ? tUi('项目分组暂不可用') : tUi('共 {0} 项', visible.length)}</span></div>
    </dialog>, document.body);
}

export function StudioSearch({ projects }: { projects: ProjectMeta[] }) {
    const [open, setOpen] = useState(false);
    useEffect(() => {
        const show = () => { if (!document.querySelector('dialog[open]')) setOpen(true); };
        const shortcut = (event: KeyboardEvent) => {
            if (event.defaultPrevented || event.isComposing || event.repeat || event.altKey || event.shiftKey || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
            event.preventDefault();
            show();
        };
        window.addEventListener(STUDIO_SEARCH_OPEN_EVENT, show);
        window.addEventListener('keydown', shortcut);
        return () => { window.removeEventListener(STUDIO_SEARCH_OPEN_EVENT, show); window.removeEventListener('keydown', shortcut); };
    }, []);
    return open ? <SearchPanel projects={projects} onClose={() => setOpen(false)} /> : null;
}
