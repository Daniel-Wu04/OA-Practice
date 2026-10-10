import { useEffect, useState } from 'react';

function currentHash(): string {
  return window.location.hash;
}

function useHash(): string {
  const [hash, setHash] = useState(currentHash);
  useEffect(() => {
    const onChange = () => setHash(currentHash());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return hash;
}

function Region({ label, className }: { label: string; className: string }) {
  return (
    <section aria-label={label} className={`region ${className}`}>
      <span className="region-label">{label}</span>
    </section>
  );
}

function SessionLayout({ id }: { id: string }) {
  return (
    <div className="session-grid">
      <Region label="Task" className="area-task" />
      <section aria-label="Timer" className="region area-timer">
        <span className="region-label">Timer</span>
        <span className="session-id">Session {id}</span>
      </section>
      <Region label="Files" className="area-files" />
      <Region label="Editor" className="area-editor" />
      <Region label="Junior AI" className="area-junior" />
      <Region label="Tests" className="area-tests" />
      <Region label="Notes" className="area-notes" />
    </div>
  );
}

export default function App() {
  const hash = useHash();
  const path = hash.replace(/^#/, '') || '/';

  if (path === '/') {
    return (
      <main className="page">
        <h1>Local Practice</h1>
        <p>Scenarios and history go here (Wave 1).</p>
      </main>
    );
  }

  const session = /^\/session\/([^/]+)$/.exec(path);
  if (session?.[1]) return <SessionLayout id={decodeURIComponent(session[1])} />;

  const report = /^\/report\/([^/]+)$/.exec(path);
  if (report?.[1]) {
    return (
      <main className="page">
        <h1>Report</h1>
        <p>Report {decodeURIComponent(report[1])}</p>
      </main>
    );
  }

  return (
    <main className="page">
      <h1>Not found</h1>
      <a href="#/">Back to home</a>
    </main>
  );
}
