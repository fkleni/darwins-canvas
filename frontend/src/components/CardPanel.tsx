import type { Creature, ParameterInfo } from "../api/types";
import { diffAgainstParent, type Direction } from "../diff";
import { formatValue, humanize } from "../format";

export interface StoryAction {
  label: string;
  disabled: boolean;
  onClick: () => void;
}

interface CardPanelProps {
  creature: Creature;
  parent: Creature | null;
  parameters: ParameterInfo[];
  imageUrl: string;
  storyAction: StoryAction | null;
}

function Arrow({ direction, tone }: { direction: Direction; tone?: "neutral" }) {
  return (
    <span className={`arrow ${direction} ${tone ?? ""}`} title={direction === "up" ? "increased" : "decreased"}>
      {direction === "up" ? "▲" : "▼"}
    </span>
  );
}

function storyText(creature: Creature): string {
  if (creature.story !== null) return creature.story;
  if (creature.story_pending) return "The archivist has not recorded this specimen yet.";
  return "The unaltered ancestral form. Choose an event to begin the lineage.";
}

export function CardPanel({ creature, parent, parameters, imageUrl, storyAction }: CardPanelProps) {
  const extinct = creature.status === "extinct";
  const diff = diffAgainstParent(creature, parent, parameters);
  const mutation = creature.mutation;
  const hasDiff = diff.adaptations.length > 0 || diff.physiology.length > 0;

  return (
    <section className={extinct ? "panel card fossil" : "panel card"} aria-label="Specimen card">
      <p className="badge-row">
        {extinct ? (
          <span className="badge extinct">☠ Extinct · Generation {creature.depth}</span>
        ) : (
          <span className="badge">Generation {creature.depth}</span>
        )}
        {creature.status === "critical" && <span className="badge critical">Critical</span>}
      </p>
      <h2 className="specimen-name">{creature.name}</h2>
      <img className="specimen-image" src={imageUrl} alt={creature.name} />

      {creature.score !== null && (
        <div className="score-row">
          <span className="label">Adaptation</span>
          <div
            className="gauge"
            role="meter"
            aria-label="Adaptation score"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(creature.score)}
          >
            <div className="gauge-fill" style={{ width: `${creature.score}%` }} />
          </div>
          <span className="score-value">{Math.round(creature.score)}</span>
          {diff.score !== null && (
            <span className="delta">
              <Arrow direction={diff.score.direction} /> {Math.abs(diff.score.delta).toFixed(1)}
            </span>
          )}
        </div>
      )}

      {creature.event_label !== null && (
        <p className="event-line">
          <span className="label">Event</span> {creature.event_label}
          {creature.event_description !== null && (
            <span className="muted"> · {creature.event_description}</span>
          )}
        </p>
      )}

      {creature.description !== null && <p>{creature.description}</p>}

      {creature.traits.length > 0 && (
        <>
          <h3 className="section-title">{parent === null ? "Starting traits" : "Acquired traits"}</h3>
          <ul className="plain-list">
            {creature.traits.map((trait) => (
              <li key={trait}>{trait}</li>
            ))}
          </ul>
        </>
      )}

      {hasDiff && (
        <>
          <h3 className="section-title">Changed from the parent</h3>
          <ul className="plain-list">
            {diff.adaptations.map((change) => (
              <li key={change.parameter.name}>
                {humanize(change.parameter.name)} tuned {formatValue(change.parameter, change.from)} →{" "}
                {formatValue(change.parameter, change.to)} <Arrow direction={change.direction} tone="neutral" />
              </li>
            ))}
            {diff.physiology.map((change) => (
              <li key={change.trait}>
                {humanize(change.trait)}: {change.from.label} → {change.to.label}{" "}
                <Arrow direction={change.direction} tone="neutral" />
                {mutation !== null && mutation.trait === change.trait && (
                  <span className="muted">
                    {" "}
                    ({mutation.adaptive ? "driven by the event" : "random drift"})
                  </span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {parameters.length > 0 && (
        <>
          <h3 className="section-title">Environment</h3>
          <table className="env-table">
            <thead>
              <tr>
                <th />
                <th>World</th>
                <th>Body tuned for</th>
              </tr>
            </thead>
            <tbody>
              {parameters.map((parameter) => (
                <tr key={parameter.name}>
                  <th scope="row">{humanize(parameter.name)}</th>
                  <td>{formatValue(parameter, (creature.world as unknown as Record<string, number>)[parameter.name])}</td>
                  <td>{formatValue(parameter, (creature.adapted_to as unknown as Record<string, number>)[parameter.name])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <h3 className="section-title">{extinct ? "Fossil record" : "Account"}</h3>
      <p className="story">{storyText(creature)}</p>
      {storyAction !== null && (
        <button className="button story-action" disabled={storyAction.disabled} onClick={storyAction.onClick}>
          {storyAction.label}
        </button>
      )}
    </section>
  );
}