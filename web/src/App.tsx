import { Suspense, lazy, useEffect, useState } from 'react';
import { isCardSubjectId, isCardTopicId } from '@lp/shared';
import { NotePage, NotesPage, findNote } from './notes';
import { CardsRoute } from './routes/CardsRoute';
import { HistoryRoute } from './routes/HistoryRoute';
import { HomeRoute } from './routes/HomeRoute';
import { ReportRoute } from './routes/ReportRoute';
import { cardsHash, historyHash, homeHash, notesHash } from './routes/navigate';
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
  if (path === '/cards') return <CardsRoute />;

  if (path.startsWith('/cards/')) {
    const [, mode, scope] = /^\/cards\/([^/]+)\/([^/]+)$/.exec(path) ?? [];
    if (
      (mode === 'study' || mode === 'quiz') &&
      (scope === 'all' || scope === 'missed' || isCardTopicId(scope) || isCardSubjectId(scope))
    ) {
      return <CardsRoute key={`${mode}/${scope}`} mode={mode} scope={scope} />;
    }
    if (mode === 'timed' && (scope === 'all' || isCardSubjectId(scope))) {
      return <CardsRoute key={`timed/${scope}`} mode="timed" scope={scope} />;
    }
    return <NotFound />;
  }

  if (path === '/notes') return <NotesPage />;

  const noteMatch = /^\/notes\/([^/]+)$/.exec(path);
  if (noteMatch?.[1]) {
    const id = decodeURIComponent(noteMatch[1]);
    const note = findNote(id);
    return note ? <NotePage key={id} note={note} /> : <NotFound />;
  }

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
          <a
            href={cardsHash}
            className="app-nav-link"
            aria-current={path === '/cards' || path.startsWith('/cards/') ? 'page' : undefined}
          >
            Cards
          </a>
          <a
            href={notesHash}
            className="app-nav-link"
            aria-current={path === '/notes' || path.startsWith('/notes/') ? 'page' : undefined}
          >
            Design notes
          </a>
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
