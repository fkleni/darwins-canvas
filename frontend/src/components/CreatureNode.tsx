import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import type { Status } from "../api/types";
import { NODE_HEIGHT, NODE_WIDTH } from "../tree";

export type CreatureNodeData = {
  name: string;
  depth: number;
  status: Status;
  imageUrl: string;
  onPath: boolean; // on the way from the founder to the selected creature
  selected: boolean;
  storyPending: boolean;
};

export type CreatureNode = Node<CreatureNodeData, "creature">;

export function CreatureNodeView({ data }: NodeProps<CreatureNode>) {
  const extinct = data.status === "extinct";
  const classes = ["tree-node"];
  if (data.selected) classes.push("selected");
  else if (data.onPath) classes.push("on-path");
  else classes.push("faded");
  if (extinct) classes.push("extinct");

  return (
    <>
      <Handle className="tree-handle" type="target" position={Position.Left} isConnectable={false} />
      <button
        className={classes.join(" ")}
        style={{ width: NODE_WIDTH, height: NODE_HEIGHT }}
        aria-pressed={data.selected}
        aria-label={`Generation ${data.depth}: ${data.name}${extinct ? " (extinct)" : ""}${data.storyPending ? " (story pending)" : ""}`}
      >
        <img src={data.imageUrl} alt="" draggable={false} />
        <span className="tree-node-gen">
          Gen {data.depth}
          {extinct ? " ☠" : ""}
          {data.storyPending ? " …" : ""}
          {extinct ? " ☠" : ""}
        </span>
        <span className="tree-node-name">{data.name}</span>
      </button>
      <Handle className="tree-handle" type="source" position={Position.Right} isConnectable={false} />
    </>
  );
}