interface HeaderProps {
  busy: boolean;
  onNewUniverse: () => void;
}

export function Header({ busy, onNewUniverse }: HeaderProps) {
  return (
    <header className="header">
      <div>
        <h1 className="title">Darwin's Canvas</h1>
        <p className="subtitle">Field notes on a speculative lineage</p>
      </div>
      <button className="button" onClick={onNewUniverse} disabled={busy}>
        {busy ? "Opening…" : "New universe"}
      </button>
    </header>
  );
}