interface HeaderProps {
  busy: boolean;
  activity: string | null;
  onNewUniverse: () => void;
}

export function Header({ busy, activity, onNewUniverse }: HeaderProps) {
  return (
    <header className="header-wrap">
      <div className="header">
        <div>
          <h1 className="title">Darwin's Canvas</h1>
          <p className="subtitle">Field notes on a speculative lineage</p>
        </div>
        <button className="button" onClick={onNewUniverse} disabled={busy}>
          New universe
        </button>
      </div>
      {activity !== null && (
        <div className="activity" role="status">
          {activity}
        </div>
      )}
    </header>
  );
}