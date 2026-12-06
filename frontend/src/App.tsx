import { useMemo, useState } from "react";
import { ApiClient } from "./api/client";
import type { Lineage } from "./api/types";
import { API_URL } from "./config";
import { getSessionId } from "./session";

export default function App() {
  const sessionId = useMemo(() => getSessionId(), []);
  const client = useMemo(() => new ApiClient(API_URL, sessionId), [sessionId]);
  const [lineage, setLineage] = useState<Lineage | null>(null);
  const [message, setMessage] = useState("Not connected yet.");

  async function connect() {
    try {
      const events = await client.events();
      setMessage(`Connected: ${events.presets.length} preset events, ${events.parameters.length} sliders.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Something went wrong.");
    }
  }

  async function start() {
    try {
      setLineage(await client.startLineage());
      setMessage("Lineage started.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Something went wrong.");
    }
  }

  const founder = lineage?.creatures[0];
  return (
    <main style={{ fontFamily: "system-ui", padding: "1rem", color: "#ddd", background: "#111", minHeight: "100vh" }}>
      <h1>Darwin's Canvas: connection check</h1>
      <p>Session: {sessionId}</p>
      <button onClick={connect}>Check the server</button> <button onClick={start}>Start a lineage</button>
      <p>{message}</p>
      {founder && (
        <figure>
          <img src={client.imageUrl(founder.image_url)} alt={founder.name} width={256} />
          <figcaption>{founder.name}</figcaption>
        </figure>
      )}
    </main>
  );
}