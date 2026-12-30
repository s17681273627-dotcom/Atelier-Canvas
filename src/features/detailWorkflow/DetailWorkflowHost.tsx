import { useCallback, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import type { ApiConfig } from '../../config/api.types';
import type { CanvasNode, Connection, HistoryItem } from '../../types';
import type { FalToolCanvasSender } from '../../app/studioShell/StudioFalToolWorkspace';
import { createGenerationDocumentSession } from '../../app/generation/generationDocumentSession';
import { useDeferredGeneration } from '../../app/useDeferredGeneration';
import { useCanvasNodeQueryServices } from '../../app/nodeServices/useCanvasNodeQueryServices';
import { mergeGenerationRunningNode } from '../../app/generation/generationNodePatch';
import DetailWorkflowWorkspace from './DetailWorkflowWorkspace';

const DETAIL_WORKFLOW_DOCUMENT_ID = 'studio-detail-workflow';

export interface DetailWorkflowHostProps {
    active: boolean;
    host: HTMLElement | null;
    apiConfigs: ApiConfig[];
    globalApiKey: string;
    history: HistoryItem[];
    setHistory: Dispatch<SetStateAction<HistoryItem[]>>;
    getCanvasNodes: () => CanvasNode[];
    onSendToCanvas?: FalToolCanvasSender;
}

/** 独立文档会话上的详情页工坊宿主，复用画布原生 runEditImage 而不向画布节点写临时状态。 */
export default function DetailWorkflowHost({
    active,
    host,
    apiConfigs,
    globalApiKey,
    history,
    setHistory,
    getCanvasNodes,
    onSendToCanvas,
}: DetailWorkflowHostProps) {
    const [nodes, setNodes] = useState<CanvasNode[]>([]);
    const [connections] = useState<Connection[]>([]);
    const [documentSession] = useState(() => {
        const session = createGenerationDocumentSession();
        session.commit(DETAIL_WORKFLOW_DOCUMENT_ID, false);
        return session;
    });
    useEffect(() => {
        documentSession.activate();
        return () => documentSession.dispose();
    }, [documentSession]);

    const nodesMap = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);
    const queries = useCanvasNodeQueryServices({ connections, nodesMap, dataVersion: 0 });
    const updateNode = useCallback((id: string, patch: Partial<CanvasNode>) => {
        setNodes((previous) =>
            previous.map((node) => (node.id === id ? mergeGenerationRunningNode(node, patch, false) : node)),
        );
    }, []);

    const { runEditImage, generationRunner } = useDeferredGeneration(
        {
            apiConfigs,
            globalApiKey,
            nodes,
            nodesMap,
            connections,
            setNodes,
            setHistory,
            updateNode,
            getConnectedInputImages: queries.connections.getConnectedInputImages,
            getConnectedInputItems: queries.connections.getConnectedInputItems,
            getConnectedImageForInput: queries.connections.getConnectedImageForInput,
            generateId: () => crypto.randomUUID(),
            canvasBackground: false,
        },
        documentSession,
    );

    return (
        <>
            {generationRunner}
            <DetailWorkflowWorkspace
                active={active}
                host={host}
                apiConfigs={apiConfigs}
                runEditImage={runEditImage}
                history={history}
                setHistory={setHistory}
                getCanvasNodes={getCanvasNodes}
                onSendToCanvas={onSendToCanvas}
            />
        </>
    );
}
