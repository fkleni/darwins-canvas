import { useCallback, useMemo } from "react";
import "./App.css";
import { ApiClient } from "./api/client";
import { CardPanel } from "./components/CardPanel";
import { EventDock } from "./components/EventDock";
import { Header } from "./components/Header";
import { TreePanel } from "./components/TreePanel";
import { API_URL } from "./config";
import { getSessionId } from "./session";
import { useLineage } from "./useLineage";
import { useEventsInfo } from "./useEventsInfo";

export default function App() {
  const client = useMemo(() => new ApiClient(API_URL, getSessionId()), []);
  const { state, busy, notice, startNew, select, retry, dismissNotice, evolve } = useLineage(client);
  const eventsInfo = useEventsInfo(client);
  const imageUrlFor = useCallback((path: string) => client.imageUrl(path), [client]);

  const creatures = state.phase === "ready" ? state.lineage.creatures : [];
  const selected =
    state.phase === "ready"
      ? (creatures.find((creature) => creature.id === state.selectedId) ?? creatures[0])
      : undefined;
  const parent =
    selected === undefined || selected.parent_id === null
      ? null
      : (creatures.find((creature) => creature.id === selected.parent_id) ?? null);

  return (
    <div className="app">
      <Header busy={busy} onNewUniverse={startNew} />
      {notice !== null && (
        <div className="notice" role="alert">
          <span>{notice}</span>
          <button className="notice-close" onClick={dismissNotice} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}
      <main className="workspace">
        {state.phase === "loading" && <p className="status-line">Opening the archive…</p>}
        {state.phase === "error" && (
          <div className="status-line">
            <p>{state.message}</p>
            <button className="button" onClick={retry}>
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
              onSelect={select}
            />
            <CardPanel
            creature={selected}
            parent={parent}
            parameters={eventsInfo?.parameters ?? []}
            imageUrl={client.imageUrl(selected.image_url)} />
          </>
        )}
      </main>
      <EventDock
        info={eventsInfo}
        target={selected ?? null}
        busy={busy}
        onEvolve={(request) => {
          if (selected !== undefined) void evolve(selected.id, request);
        }}
      />
    </div>
  );
}