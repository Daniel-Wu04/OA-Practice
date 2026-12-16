import { Suspense, lazy, useEffect, useState } from 'react';
import { HistoryRoute } from './routes/HistoryRoute';
import { HomeRoute } from './routes/HomeRoute';
import { ReportRoute } from './routes/ReportRoute';
import { historyHash, homeHash } from './routes/navigate';
import { Loading, NotFound } from './ui/LoadState';

// Lazy so Monaco (pulled in by the Workspace) stays out of the home bundle.
const SessionRoute = lazy(() => import('./routes/SessionRoute'));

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

function Route({ path }: { path: string }) {
  if (path === '/') return <HomeRoute />;
  if (path === '/history') return <HistoryRoute />;

  const session = /^\/session\/([^/]+)$/.exec(path);
  if (session?.[1]) {
    const id = decodeURIComponent(session[1]);
    return (
      <Suspense fallback={<Loading />}>
        <SessionRoute key={id} sessionId={id} />
      </Suspense>
    );
  }

  const report = /^\/report\/([^/]+)$/.exec(path);
  if (report?.[1]) {
    const id = decodeURIComponent(report[1]);
    return <ReportRoute key={id} sessionId={id} />;
  }

  return <NotFound />;
}

export default function App() {
  const hash = useHash();
  const path = hash.replace(/^#/, '') || '/';

  return (
    <div className="app">
      <header className="app-bar">
        <h1 className="app-title">
          <a href={homeHash}>Local Practice</a>
        </h1>
        <nav aria-label="Main" className="app-nav">
          <a href={historyHash} className="app-nav-link" aria-current={path === '/history' ? 'page' : undefined}>
            History
          </a>
        </nav>
      </header>
      <main className="app-main">
        <Route path={path} />
      </main>
    </div>
  );
}
