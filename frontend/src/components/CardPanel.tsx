import type { Creature } from "../api/types";

interface CardPanelProps {
  creature: Creature;
  imageUrl: string;
}

export function CardPanel({ creature, imageUrl }: CardPanelProps) {
  return (
    <section className="panel" aria-label="Specimen card">
      <h2 className="panel-title">Specimen</h2>
      <img className="specimen-image" src={imageUrl} alt={creature.name} />
      <h3 className="specimen-name">{creature.name}</h3>
      <p className="muted">
        Generation {creature.depth}
        {creature.score !== null && ` · adaptation ${Math.round(creature.score)}`}
      </p>
    </section>
  );
}