import type { Creature } from "../api/types";

interface TreePanelProps {
  creatures: Creature[];
  selectedId: string;
  onSelect: (creatureId: string) => void;
}

export function TreePanel({ creatures, selectedId, onSelect }: TreePanelProps) {
  return (
    <section className="panel" aria-label="Evolution tree">
      <h2 className="panel-title">Lineage</h2>
      <ol className="tree-list">
        {creatures.map((creature) => (
          <li key={creature.id}>
            <button
              className={creature.id === selectedId ? "tree-item selected" : "tree-item"}
              aria-current={creature.id === selectedId}
              onClick={() => onSelect(creature.id)}
            >
              <span className="generation">Gen {creature.depth}</span>
              <span>{creature.name}</span>
              {creature.status === "extinct" && <span className="tag">extinct</span>}
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}