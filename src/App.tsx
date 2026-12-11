import { HashRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { JobProvider, useJob } from './store';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import { FlagsPage } from './pages/FlagsPage';
import { DrawingPage } from './pages/DrawingPage';
import { TriagePage } from './pages/TriagePage';
import { TakeoffPage } from './pages/TakeoffPage';
import { RfiPage } from './pages/RfiPage';
import type { ReactNode } from 'react';

function NeedsJob({ children }: { children: ReactNode }) {
  const { result, loading } = useJob();
  if (loading) return <div className="page-pad">Loading…</div>;
  if (!result)
    return (
      <div className="page-pad">
        <p>
          No job is open. <Link to="/">Open a job</Link> first.
        </p>
      </div>
    );
  return <>{children}</>;
}

function Header() {
  const { result, unexported, exportChanges } = useJob();
  // The triage board has its own Export changes button and reminder, so the banner is not shown there.
  const onTriage = useLocation().pathname === '/triage';
  return (
    <>
      <header className="header">
        <Link to="/" className="brand">
          Takeoff review
        </Link>
        {result && <span className="job-name">{result.job.name}</span>}
        <nav>
          <NavLink to="/" end>
            Home
          </NavLink>
          {result && (
            <>
              <NavLink to="/flags">Flags</NavLink>
              <NavLink to="/drawing">Drawing</NavLink>
              <NavLink to="/triage">Triage board</NavLink>
              <NavLink to="/takeoff">Takeoff</NavLink>
              <NavLink to="/rfi">RFI log</NavLink>
            </>
          )}
        </nav>
      </header>
      {unexported && !onTriage && (
        <div className="reminder" role="status">
          You have triage changes that are only saved in this browser. Browser storage can be cleared, so export them now and then.{' '}
          <button onClick={exportChanges}>Export changes</button>
        </div>
      )}
    </>
  );
}

export function App() {
  return (
    <HashRouter>
      <JobProvider>
        <div className="app">
          <Header />
          <main className="main">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/flags" element={<NeedsJob><FlagsPage /></NeedsJob>} />
              <Route path="/drawing" element={<NeedsJob><DrawingPage /></NeedsJob>} />
              <Route path="/triage" element={<NeedsJob><TriagePage /></NeedsJob>} />
              <Route path="/takeoff" element={<NeedsJob><TakeoffPage /></NeedsJob>} />
              <Route path="/rfi" element={<NeedsJob><RfiPage /></NeedsJob>} />
              <Route path="*" element={<div className="page-pad">This page does not exist. <Link to="/">Go home</Link>.</div>} />
            </Routes>
          </main>
          <Footer />
        </div>
      </JobProvider>
    </HashRouter>
  );
}
