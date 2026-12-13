import { useCallback, useMemo } from "react";
import "./App.css";
import { ApiClient } from "./api/client";
import { CardPanel } from "./components/CardPanel";
import { EventDock } from "./components/EventDock";
import { Header } from "./components/Header";
import { TreePanel } from "./components/TreePanel";
import { API_URL } from "./config";
import { getSessionId } from "./session";
import { useRemainingSeconds } from "./useCountdown";
import { useEventsInfo } from "./useEventsInfo";
import { useLineage, type Activity } from "./useLineage";

const ACTIVITY_TEXT: Record<Activity, string> = {
  starting: "Opening a new universe…",
  evolving: "Evolving the lineage. The archivist is observing the result…",
  narrating: "The archivist is writing the story…",
};

export default function App() {
  const client = useMemo(() => new ApiClient(API_URL, getSessionId()), []);
  const lineage = useLineage(client);
  const { state, activity, notice, cooldownUntil } = lineage;
  const events = useEventsInfo(client);
  const imageUrlFor = useCallback((path: string) => client.imageUrl(path), [client]);
  const cooldown = useRemainingSeconds(cooldownUntil);
  const busy = activity !== null;

  const creatures = state.phase === "ready" ? state.lineage.creatures : [];
  const selected =
    state.phase === "ready"
      ? (creatures.find((creature) => creature.id === state.selectedId) ?? creatures[0])
      : undefined;
  const parent =
    selected === undefined || selected.parent_id === null
      ? null
      : (creatures.find((creature) => creature.id === selected.parent_id) ?? null);

  let storyAction = null;
  if (selected !== undefined && selected.story_pending) {
    storyAction = {
      label: activity === "narrating" ? "Writing…" : cooldown > 0 ? `Wait ${cooldown}s` : "Record the story",
      disabled: busy || cooldown > 0,
      onClick: () => void lineage.retryStory(selected.id),
    };
  }

  return (
    <div className="app">
      <Header
        busy={busy}
        activity={activity === null ? null : ACTIVITY_TEXT[activity]}
        onNewUniverse={lineage.startNew}
      />
      {notice !== null && (
        <div className={`notice ${notice.tone}`} role={notice.tone === "error" ? "alert" : "status"}>
          <span>{notice.text}</span>
          <button className="notice-close" onClick={lineage.dismissNotice} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}
      <main className="workspace">
        {state.phase === "loading" && <p className="status-line">Opening the archive…</p>}
        {state.phase === "error" && (
          <div className="status-line">
            <p>{state.message}</p>
            <button className="button" onClick={lineage.retry}>
              Try again
            </button>
          </div>
        )}
        {state.phase === "ready" && selected !== undefined && (
          <>
            <TreePanel
              creatures={creatures}
              selectedId={selected.id}
              imageUrl={imageUrlFor}
              onSelect={lineage.select}
            />
            <CardPanel
              creature={selected}
              parent={parent}
              parameters={events.info?.parameters ?? []}
              imageUrl={client.imageUrl(selected.image_url)}
              storyAction={storyAction}
            />
          </>
        )}
      </main>
      <EventDock
        info={events.info}
        error={events.error}
        onReload={events.reload}
        target={selected ?? null}
        busy={busy}
        cooldown={cooldown}
        onEvolve={(request) => {
          if (selected !== undefined) void lineage.evolve(selected.id, request);
        }}
      />
    </div>
  );
}