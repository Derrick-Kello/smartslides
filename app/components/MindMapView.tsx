"use client";

import { useCallback, useEffect, useMemo, memo } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Panel,
  Handle,
  Position,
  MarkerType,
  useReactFlow,
  ReactFlowProvider,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import dagre from "dagre";
import { Network, RefreshCw, Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FunLoader } from "./FunLoader";
import { cn } from "@/lib/utils";

interface MindMapNode {
  id: string;
  label: string;
  children: MindMapNode[];
}

interface MindMapData {
  title: string;
  nodes: MindMapNode[];
}

interface Props {
  slideText: string;
  mindmap: MindMapData | null;
  setMindmap: (v: MindMapData | null) => void;
  loading: boolean;
  setLoading: (v: boolean) => void;
}

const ROOT_ID = "mm-root";

type MindNodeData = {
  label: string;
  variant: "root" | "branch" | "leaf";
};

const NODE_W = 200;
const NODE_H = 56;

const MindMapDiagramNode = memo(function MindMapDiagramNode({
  data,
}: NodeProps<Node<MindNodeData>>) {
  const root = data.variant === "root";
  return (
    <div
      className={cn(
        "rounded-[2px] border-2 px-3 py-2.5 shadow-sm",
        root
          ? "min-w-[160px] max-w-[260px] border-[#2563eb] bg-[#eff6ff] dark:border-[#60a5fa] dark:bg-[#172554]"
          : "min-w-[120px] max-w-[220px] border-[#64748b] bg-white dark:border-[#94a3b8] dark:bg-[#0f172a]"
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!size-2.5 !border-2 !border-[#64748b] !bg-white dark:!border-slate-400 dark:!bg-slate-900"
      />
      <div
        className={cn(
          "text-center text-[11px] font-semibold leading-snug text-[#0f172a] dark:text-slate-100",
          root && "text-[#1e40af] dark:text-blue-100"
        )}
      >
        {data.label}
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className="!size-2.5 !border-2 !border-[#64748b] !bg-white dark:!border-slate-400 dark:!bg-slate-900"
      />
    </div>
  );
});

const nodeTypes = { mindmap: MindMapDiagramNode };

function flattenMindMapTree(data: MindMapData): {
  flat: { id: string; label: string; parentId: string | null; depth: number }[];
} {
  const flat: { id: string; label: string; parentId: string | null; depth: number }[] =
    [];
  const seen = new Set<string>();

  function uid(base: string): string {
    let u = base.replace(/[^a-zA-Z0-9_-]/g, "_");
    let n = 0;
    while (seen.has(u)) u = `${base}_${++n}`;
    seen.add(u);
    return u;
  }

  flat.push({
    id: ROOT_ID,
    label: data.title,
    parentId: null,
    depth: 0,
  });
  seen.add(ROOT_ID);

  function walk(parentId: string, nodes: MindMapNode[], depth: number, path: string) {
    nodes.forEach((node, i) => {
      const id = uid(`${path}_${i}_${node.id}`);
      flat.push({ id, label: node.label, parentId, depth });
      walk(id, node.children, depth + 1, id);
    });
  }

  walk(ROOT_ID, data.nodes, 1, "r");
  return { flat };
}

function layoutWithDagre(
  flat: { id: string; label: string; parentId: string | null; depth: number }[]
): { nodes: Node<MindNodeData>[]; edges: Edge[] } {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: "LR",
    nodesep: 36,
    ranksep: 72,
    marginx: 48,
    marginy: 48,
    align: "UL",
  });

  const rfNodes: Node<MindNodeData>[] = flat.map((n) => {
    const variant =
      n.parentId === null ? "root" : n.depth >= 3 ? "leaf" : "branch";
    return {
      id: n.id,
      type: "mindmap",
      position: { x: 0, y: 0 },
      data: { label: n.label, variant },
    };
  });

  const rfEdges: Edge[] = flat
    .filter((n) => n.parentId !== null)
    .map((n) => ({
      id: `${n.parentId}-${n.id}`,
      source: n.parentId!,
      target: n.id,
      type: "smoothstep",
      animated: false,
      style: { stroke: "#64748b", strokeWidth: 2 },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        width: 10,
        height: 10,
        color: "#64748b",
      },
    }));

  rfNodes.forEach((n) => {
    g.setNode(n.id, { width: NODE_W, height: NODE_H });
  });
  rfEdges.forEach((e) => {
    g.setEdge(e.source, e.target);
  });

  dagre.layout(g);

  const laidOut = rfNodes.map((n) => {
    const pos = g.node(n.id);
    return {
      ...n,
      position: {
        x: pos.x - NODE_W / 2,
        y: pos.y - NODE_H / 2,
      },
    };
  });

  return { nodes: laidOut, edges: rfEdges };
}

function MindMapFlowCanvas({ data }: { data: MindMapData }) {
  const { fitView } = useReactFlow();
  const { nodes: initialNodes, edges: initialEdges } = useMemo(() => {
    const { flat } = flattenMindMapTree(data);
    return layoutWithDagre(flat);
  }, [data]);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  useEffect(() => {
    const { flat } = flattenMindMapTree(data);
    const { nodes: n, edges: e } = layoutWithDagre(flat);
    setNodes(n);
    setEdges(e);
  }, [data, setNodes, setEdges]);

  useEffect(() => {
    const t = requestAnimationFrame(() => {
      fitView({ padding: 0.2, duration: 200 });
    });
    return () => cancelAnimationFrame(t);
  }, [data, fitView]);

  const onFit = useCallback(() => {
    fitView({ padding: 0.2, duration: 300 });
  }, [fitView]);

  return (
    <div className="h-[min(calc(100dvh-240px),780px)] min-h-[420px] w-full rounded-lg border border-[#cbd5e1] bg-[#f8fafc] dark:border-slate-600 dark:bg-[#0b1220]">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        nodesDraggable
        nodesConnectable={false}
        elementsSelectable
        panOnScroll
        zoomOnScroll
        zoomOnPinch
        panOnDrag
        minZoom={0.15}
        maxZoom={1.75}
        defaultEdgeOptions={{
          type: "smoothstep",
          style: { stroke: "#64748b", strokeWidth: 2 },
        }}
        proOptions={{ hideAttribution: true }}
        className="!bg-transparent"
      >
        <Background
          gap={18}
          size={1}
          color="#94a3b8"
          className="dark:!opacity-40"
        />
        <Controls
          className="!m-2 !rounded-md !border !border-[#cbd5e1] !bg-white !shadow-md dark:!border-slate-600 dark:!bg-slate-900"
          showInteractive={false}
        />
        <MiniMap
          className="!m-2 !rounded-md !border !border-[#cbd5e1] dark:!border-slate-600"
          nodeColor={(n) =>
            n.id === ROOT_ID ? "#3b82f6" : "#94a3b8"
          }
          maskColor="rgba(15, 23, 42, 0.12)"
        />
        <Panel position="top-right" className="m-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-8 gap-1.5 border border-border bg-card shadow-sm text-xs"
            onClick={onFit}
          >
            <Maximize2 className="h-3.5 w-3.5" />
            Fit
          </Button>
        </Panel>
      </ReactFlow>
    </div>
  );
}

function TreeView({ nodes, depth }: { nodes: MindMapNode[]; depth: number }) {
  return (
    <ul
      className={cn(
        "space-y-1",
        depth > 0 && "ml-3 border-l border-border pl-3"
      )}
    >
      {nodes.map((node) => (
        <li key={node.id}>
          <span className="text-sm font-medium text-foreground">{node.label}</span>
          {node.children.length > 0 && (
            <TreeView nodes={node.children} depth={depth + 1} />
          )}
        </li>
      ))}
    </ul>
  );
}

export function MindMapView({
  slideText,
  mindmap,
  setMindmap,
  loading,
  setLoading,
}: Props) {
  const generate = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/mindmap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: slideText }),
      });
      if (!res.ok) throw new Error("Failed");
      const d = await res.json();
      setMindmap(d);
    } catch {
      setMindmap(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!mindmap && !loading) generate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) {
    return <FunLoader subtitle="Mapping concept relationships" />;
  }

  if (!mindmap) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-20">
        <p className="text-muted-foreground">Failed to generate mind map.</p>
        <Button onClick={generate} variant="outline" size="sm">
          <RefreshCw className="mr-2 h-4 w-4" /> Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Network className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-semibold">Mind Map</h2>
        </div>
        <Button variant="outline" size="sm" onClick={generate}>
          <RefreshCw className="mr-2 h-4 w-4" /> Regenerate
        </Button>
      </div>

      <Card className="overflow-hidden border-muted">
        <CardContent className="p-0">
          <ReactFlowProvider>
            <MindMapFlowCanvas data={mindmap} />
          </ReactFlowProvider>
        </CardContent>
      </Card>

      <details className="rounded-lg border bg-card text-sm">
        <summary className="cursor-pointer px-4 py-3 font-medium text-muted-foreground hover:text-foreground">
          Text outline
        </summary>
        <div className="border-t px-4 py-3">
          <TreeView nodes={mindmap.nodes} depth={0} />
        </div>
      </details>
    </div>
  );
}
