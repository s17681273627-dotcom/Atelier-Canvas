import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { useMemo } from 'react';
import { tUi, useUiLanguage } from '../../i18n/uiLanguage';
import { openStudioHomeChat } from './studioHomeChat';
import { openStudioHomeLocalSkillRoot, useStudioHomeLocalSkillNavigation } from './studioHomeLocalSkill';
import { setStudioHomeProductMode } from './studioHomeMode';
import { useStudioHomeThreads, type StudioHomeThread } from './studioHomeThreads';
import { selectHomeSidebarThreads } from './studioConversationListState';
import { STUDIO_SEARCH_OPEN_EVENT } from './studioSearchState';
import { STUDIO_NAV_ITEMS, type StudioNavId } from './studioSidebarNavStore';
import { goStudioHome, setStudioView } from './studioShellStore';
import { openStudioToolboxHome } from './studioToolboxSession';

function formatCompactAge(timestamp: number): string {
    const diffMs = Math.max(0, Date.now() - timestamp);
    const minutes = Math.floor(diffMs / 60000);
    if (minutes < 1) return tUi('刚刚');
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days}d`;
    const date = new Date(timestamp);
    return `${date.getMonth() + 1}/${date.getDate()}`;
}

function openStudioToolNav(id: StudioNavId): void {
    if (id === 'toolbox') openStudioToolboxHome();
    else if (id === 'generation' || id === 'detail-workflow' || id === 'bots' || id === 'photocraft' || id === 'workspace' || id === 'materials') {
        setStudioView(id);
    }
}

function openThread(thread: StudioHomeThread): void {
    setStudioHomeProductMode(thread.kind);
    if (thread.kind === 'chat') openStudioHomeChat(thread.id);
    else if (thread.rootPath) openStudioHomeLocalSkillRoot(thread.rootPath, thread.id);
    goStudioHome(false);
}

export function StudioHomeIndex() {
    useUiLanguage();
    const threads = useStudioHomeThreads();
    const navigation = useStudioHomeLocalSkillNavigation();
    const recentThreads = useMemo(
        () => selectHomeSidebarThreads(threads, navigation.workspaces).filter(item => !item.archived).slice(0, 3),
        [threads, navigation.workspaces],
    );
    const workbenchItems = useMemo(
        () => STUDIO_NAV_ITEMS.filter(item => item.group === 'tools'),
        [],
    );

    const openSearch = () => {
        window.dispatchEvent(new Event(STUDIO_SEARCH_OPEN_EVENT));
    };

    return (
        <section className="studio-home-index" aria-label={tUi('首页索引台')}>
            <div className="studio-home-index__rule" aria-hidden="true" />
            <div className="studio-home-index__grid">
                <div className="studio-home-index__col is-threads">
                    <div className="studio-home-index__heading">{tUi('最近对话')}</div>
                    {recentThreads.length > 0 ? (
                        <div className="studio-home-index__list">
                            {recentThreads.map((thread, index) => (
                                <button
                                    key={thread.id}
                                    type="button"
                                    className="studio-home-index__row"
                                    title={thread.title}
                                    onClick={() => openThread(thread)}
                                >
                                    <span className="studio-home-index__row-main">
                                        <span className="studio-home-index__num">{String(index + 1).padStart(2, '0')}</span>
                                        <span className="studio-home-index__title">{thread.title}</span>
                                    </span>
                                    <span className="studio-home-index__meta">
                                        <span className="studio-home-index__age">{formatCompactAge(thread.updatedAt)}</span>
                                        <ArrowRight size={12} strokeWidth={1.75} className="studio-home-index__arrow" aria-hidden="true" />
                                    </span>
                                </button>
                            ))}
                        </div>
                    ) : (
                        <div className="studio-home-index__empty">{tUi('暂无最近对话')}</div>
                    )}
                </div>

                <div className="studio-home-index__col is-tools">
                    <div className="studio-home-index__heading">{tUi('工作台')}</div>
                    <div className="studio-home-index__tools">
                        {workbenchItems.map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                className="studio-home-index__row"
                                title={tUi(item.desc)}
                                onClick={() => openStudioToolNav(item.id)}
                            >
                                <span>{tUi(item.label)}</span>
                                <ArrowUpRight size={12} strokeWidth={1.7} className="studio-home-index__arrow" aria-hidden="true" />
                            </button>
                        ))}
                    </div>
                </div>

                <div className="studio-home-index__col is-keys">
                    <div className="studio-home-index__heading">{tUi('快捷键')}</div>
                    <div className="studio-home-index__keys">
                        <button type="button" className="studio-home-index__keyrow" onClick={openSearch}>
                            <kbd className="studio-home-index__kbd">Ctrl K</kbd>
                            <span>{tUi('搜索')}</span>
                        </button>
                        <div className="studio-home-index__keyrow is-static">
                            <kbd className="studio-home-index__kbd">@</kbd>
                            <span>{tUi('引用')}</span>
                        </div>
                        <div className="studio-home-index__keyrow is-static">
                            <kbd className="studio-home-index__kbd">Ctrl P</kbd>
                            <span>{tUi('文件')}</span>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
