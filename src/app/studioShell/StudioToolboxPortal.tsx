import type { FalToolCanvasSender } from './StudioFalToolWorkspace';
import type { ScriptCanvasSender } from '../../features/scriptWriter/scriptWriterTransfer';
import { lazy, memo, Suspense, useEffect, useState, useSyncExternalStore, type Dispatch, type SetStateAction } from 'react';
import { createPortal } from 'react-dom';
import type { ApiConfig } from '../../config/api.types';
import type { CanvasNode, HistoryItem } from '../../types';
import { useStudioShellValue } from './studioShellStore';
import { getStudioToolboxServerSurface, getStudioToolboxSurface, subscribeStudioToolboxImage } from './studioToolboxSession';

const Workspace = lazy(() => import('./StudioToolboxWorkspace'));
const InspirationPage = lazy(() => import('../../features/inspiration/InspirationPage'));
const DetailWorkflowHost = lazy(() => import('../../features/detailWorkflow/DetailWorkflowHost'));

// 画布每次点按/拖动都会让 App 重渲染；不 memo 时屏幕外的灵感页、工具箱也跟着整棵重算。
export const StudioToolboxPortal = memo(function StudioToolboxPortal({ projectId, apiConfigs, scriptApiConfigs, globalApiKey, history, setHistory, setHistoryFromStorage, getCanvasNodes, onSendScriptToCanvas, onSendMediaToCanvas }: { projectId: string | null; onSendMediaToCanvas?: FalToolCanvasSender; onSendScriptToCanvas: ScriptCanvasSender; getCanvasNodes: () => CanvasNode[]; apiConfigs: ApiConfig[]; scriptApiConfigs: ApiConfig[]; globalApiKey: string; history: HistoryItem[]; setHistory: Dispatch<SetStateAction<HistoryItem[]>>; setHistoryFromStorage: Dispatch<SetStateAction<HistoryItem[]>> }) {
    const view = useStudioShellValue('view');
    const { closed } = useSyncExternalStore(subscribeStudioToolboxImage, getStudioToolboxSurface, getStudioToolboxServerSurface);
    const [started, setStarted] = useState<number | null>(view === 'toolbox' ? closed : null);
    const [host, setHost] = useState<HTMLElement | null>(null);
    const [inspirationStarted, setInspirationStarted] = useState(view === 'inspiration');
    const [inspirationHost, setInspirationHost] = useState<HTMLElement | null>(null);
    const [detailWorkflowStarted, setDetailWorkflowStarted] = useState(view === 'detail-workflow');
    const [detailWorkflowHost, setDetailWorkflowHost] = useState<HTMLElement | null>(null);
    useEffect(() => {
        if (view === 'toolbox') setStarted(closed);
        if (view === 'inspiration') setInspirationStarted(true);
        if (view === 'detail-workflow') setDetailWorkflowStarted(true);
        setHost(document.getElementById('studio-toolbox-host'));
        setInspirationHost(document.getElementById('studio-inspiration-host'));
        setDetailWorkflowHost(document.getElementById('studio-detail-workflow-host'));
    }, [view, closed]);
    return <><Suspense fallback={null}>{started === closed && <Workspace setHistoryFromStorage={setHistoryFromStorage} projectId={projectId} key={closed} onSendMediaToCanvas={onSendMediaToCanvas} onSendScriptToCanvas={onSendScriptToCanvas} getCanvasNodes={getCanvasNodes} host={host} apiConfigs={apiConfigs} scriptApiConfigs={scriptApiConfigs} globalApiKey={globalApiKey} history={history} setHistory={setHistory} />}</Suspense>{inspirationStarted && inspirationHost && createPortal(<Suspense fallback={<div className="tb-home" role="status">正在打开灵感库…</div>}><InspirationPage active={view === 'inspiration'} onSendToCanvas={onSendScriptToCanvas} /></Suspense>, inspirationHost)}{detailWorkflowStarted && <Suspense fallback={detailWorkflowHost && view === 'detail-workflow' ? createPortal(<div className="tb-home" role="status">正在打开详情页工坊…</div>, detailWorkflowHost) : null}><DetailWorkflowHost active={view === 'detail-workflow'} host={view === 'detail-workflow' ? detailWorkflowHost : null} apiConfigs={apiConfigs} globalApiKey={globalApiKey} history={history} setHistory={setHistory} getCanvasNodes={getCanvasNodes} onSendToCanvas={onSendMediaToCanvas} /></Suspense>}</>;
});
