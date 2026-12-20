// CausalGraph.jsx — animated horizontal Causal Fault-Timeline Graph
// Renders rca.causal_chain (Trigger -> Cascade -> Root Cause -> Impact) with
// @xyflow/react, color-coded per stage.

import { memo, useMemo } from "react";
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  Position,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

const STAGE_ORDER = ["trigger", "cascade", "root cause", "impact"];

const stageClass = (stage = "") => {
  const s = String(stage).toLowerCase();
  if (s.includes("root")) return "rootcause";
  if (s.includes("impact")) return "impact";
  if (s.includes("cascade") || s.includes("spread")) return "cascade";
  if (s.includes("trigger")) return "trigger";
  // Unknown stage labels still get a timeline slot + neutral styling.
  const idx = STAGE_ORDER.findIndex((k) => s.includes(k));
  return idx === -1 ? "cascade" : STAGE_ORDER[idx].replace(" ", "");
};

const STEP = 290;
const NODE_WIDTH = 250;

function ChainNode({ data }) {
  return (
    <div className={`cg-node cg-${data.stageClass}`}>
      <div className="cg-stage">{data.stage}</div>
      <div className="cg-label">{data.label}</div>
      <div className="cg-detail">{data.detail}</div>
      <Handle type="target" position={Position.Left} className="cg-handle" />
      <Handle type="source" position={Position.Right} className="cg-handle" />
    </div>
  );
}

const nodeTypes = { chain: ChainNode };

function CausalGraph({ chain }) {
  const { nodes, edges } = useMemo(() => {
    const items = Array.isArray(chain) && chain.length ? chain : [];
    const nodes = items.map((n, i) => ({
      id: String(n?.id ?? i),
      type: "chain",
      position: { x: i * STEP, y: 0 },
      draggable: true,
      data: {
        stage: n?.stage ?? `Step ${i + 1}`,
        label: n?.label ?? "Untitled",
        detail: n?.detail ?? "",
        stageClass: stageClass(n?.stage),
      },
    }));
    const edges = items.slice(1).map((n, i) => ({
      id: `e-${i}-${String(n?.id ?? i + 1)}`,
      source: String(items[i]?.id ?? i),
      target: String(n?.id ?? i + 1),
      animated: true,
      style: { strokeWidth: 2.2 },
      markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18 },
    }));
    return { nodes, edges };
  }, [chain]);

  if (!nodes.length) {
    return (
      <div className="cg-empty">
        Run an analysis (or pick a winter outage preset) to render the causal fault
        timeline here.
      </div>
    );
  }

  return (
    <div className="cg-flow" style={{ minWidth: nodes.length * NODE_WIDTH }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.22, maxZoom: 1 }}
        nodesConnectable={false}
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={22} size={1.4} />
        <Controls showInteractive={false} position="bottom-right" />
      </ReactFlow>
    </div>
  );
}

export default memo(CausalGraph);
