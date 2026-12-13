import { Background, Controls, ReactFlow, useReactFlow, type Edge } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useEffect, useMemo } from "react";
import type { Creature } from "../api/types";
import { ancestryPath, layoutTree, treeEdges } from "../tree";
import { CreatureNodeView, type CreatureNode } from "./CreatureNode";

// Defined once, outside the component: React Flow would otherwise rebuild every node on each render.
const nodeTypes = { creature: CreatureNodeView };

interface TreePanelProps {
  creatures: Creature[];
  selectedId: string;
  imageUrl: (path: string) => string;
  onSelect: (creatureId: string) => void;
}

/** Re-centres the view whenever a creature is added. Must live inside <ReactFlow>. */
function FitWhenGrowing({ count }: { count: number }) {
  const { fitView } = useReactFlow();
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      void fitView({ padding: 0.25, maxZoom: 1, duration: 250 });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [count, fitView]);
  return null;
}

export function TreePanel({ creatures, selectedId, imageUrl, onSelect }: TreePanelProps) {
  const positions = useMemo(() => layoutTree(creatures), [creatures]);
  const path = useMemo(() => new Set(ancestryPath(creatures, selectedId)), [creatures, selectedId]);

  const nodes = useMemo<CreatureNode[]>(
    () =>
      creatures.map((creature) => ({
        id: creature.id,
        type: "creature",
        position: positions.get(creature.id) ?? { x: 0, y: 0 },
        data: {
          name: creature.name,
          depth: creature.depth,
          status: creature.status,
          imageUrl: imageUrl(creature.image_url),
          onPath: path.has(creature.id),
          selected: creature.id === selectedId,
          storyPending: creature.story_pending,
        },
      })),
    [creatures, positions, path, selectedId, imageUrl],
  );

  const edges = useMemo<Edge[]>(
    () =>
      treeEdges(creatures).map((edge) => ({
        ...edge,
        className: path.has(edge.source) && path.has(edge.target) ? "edge-path" : "edge-faded",
        selectable: false,
        focusable: false,
      })),
    [creatures, path],
  );

  return (
    <section className="panel tree-panel" aria-label="Evolution tree">
      <h2 className="panel-title">Lineage</h2>
      <div className="tree-canvas">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          colorMode="dark"
          fitView
          fitViewOptions={{ padding: 0.25, maxZoom: 1 }}
          minZoom={0.2}
          maxZoom={1.5}
          nodesDraggable={false}
          nodesConnectable={false}
          nodesFocusable={false}
          elementsSelectable={false}
          onNodeClick={(_, node) => onSelect(node.id)}
        >
          <Background gap={28} color="#1d2420" />
          <Controls showInteractive={false} />
          <FitWhenGrowing count={creatures.length} />
        </ReactFlow>
      </div>
    </section>
  );
}