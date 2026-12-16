import { useEffect, useState, type ReactNode } from 'react';
import { HashRouter, Link, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { JobProvider, useJob } from './store';
import { Footer } from './components/Footer';
import { HelpDialog, helpSeen } from './components/HelpDialog';
import { SaveStatus } from './components/SaveStatus';
import { canSaveToFolder } from './lib/folder';
import { CloseIcon } from './components/Icons';
import { HomePage } from './pages/HomePage';
import { ReviewPage } from './pages/ReviewPage';
import { FlagsPage } from './pages/FlagsPage';
import { DrawingPage } from './pages/DrawingPage';
import { TriagePage } from './pages/TriagePage';
import { TakeoffPage } from './pages/TakeoffPage';
import { RfiPage } from './pages/RfiPage';
import { BuildingPage } from './pages/BuildingPage';

function NeedsJob({ children }: { children: ReactNode }) {
  const { result, loading } = useJob();
  if (loading) return <div className="page-pad">Loading…</div>;
  if (!result)
    return (
      <div className="page-pad">
        <p>
          No job is open. <Link to="/">Open a job folder</Link> first.
        </p>
      </div>
    );
  return <>{children}</>;
}

function Header({ onHelp }: { onHelp: () => void }) {
  const { result, summary } = useJob();
  return (
    <header className="header">
      <Link to="/" className="brand">
        <img className="brand-mark" src={`${import.meta.env.BASE_URL}oakmont-mark.svg`} alt="" width={15} height={17} />
        Oakmont Takeoff Review
      </Link>
      {result && (
        <span className="job-name" title={result.job.name}>
          {result.job.name}
        </span>
      )}
      <nav>
        <NavLink to="/" end>
          Overview
        </NavLink>
        {result && (
          <>
            <NavLink to="/review">Review</NavLink>
            <NavLink to="/flags">Flags</NavLink>
            <NavLink to="/drawings">Drawings</NavLink>
            <NavLink to="/board">Status board</NavLink>
            <NavLink to="/takeoff">Takeoff</NavLink>
            {summary && <NavLink to="/building">Building</NavLink>}
            <NavLink to="/rfis">RFIs</NavLink>
          </>
        )}
      </nav>
      <span className="header-end">
        {result && <SaveStatus />}
        <button className="link help-link" onClick={onHelp}>
          How to use this
        </button>
      </span>
    </header>
  );
}

/** Warns before the tab closes or reloads while the latest changes are not yet in the job folder or a downloaded progress file. */
function LeaveWarning() {
  const { result, unexported } = useJob();
  useEffect(() => {
    if (!result || !unexported) return;
    const onLeave = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, [result, unexported]);
  return null;
}

function Shell() {
  const [help, setHelp] = useState(false);
  // Show the short guide once, on the first visit.
  useEffect(() => {
    if (!helpSeen()) setHelp(true);
  }, []);
  return (
    <div className="app">
      <LeaveWarning />
      <Header onHelp={() => setHelp(true)} />
      <SaveReminder />
      <main className="main">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/review" element={<NeedsJob><ReviewPage /></NeedsJob>} />
          <Route path="/flags" element={<NeedsJob><FlagsPage /></NeedsJob>} />
          <Route path="/drawings" element={<NeedsJob><DrawingPage /></NeedsJob>} />
          <Route path="/board" element={<NeedsJob><TriagePage /></NeedsJob>} />
          <Route path="/takeoff" element={<NeedsJob><TakeoffPage /></NeedsJob>} />
          <Route path="/rfis" element={<NeedsJob><RfiPage /></NeedsJob>} />
          <Route path="/building" element={<NeedsJob><BuildingPage /></NeedsJob>} />
          {/* Old addresses still work. */}
          <Route path="/drawing" element={<Navigate to="/drawings" replace />} />
          <Route path="/triage" element={<Navigate to="/board" replace />} />
          <Route path="/rfi" element={<Navigate to="/rfis" replace />} />
          <Route path="*" element={<div className="page-pad">This page does not exist. <Link to="/">Go to the overview</Link>.</div>} />
        </Routes>
      </main>
      <Footer />
      {help && <HelpDialog onClose={() => setHelp(false)} />}
    </div>
  );
}

/** Closing the reminder hides it until the browser tab is closed. */
const REMINDER_CLOSED = 'oakmont-reminder-closed';
function reminderClosed(): boolean {
  try {
    return sessionStorage.getItem(REMINDER_CLOSED) === '1';
  } catch {
    return false;
  }
}

/** In browsers that cannot save into the job folder, a reminder to download the progress file. */
function SaveReminder() {
  const { result, unexported, save } = useJob();
  const [closed, setClosed] = useState(reminderClosed);
  if (!result || !unexported || save.mode !== 'download') return null;
  // A save error always shows. Only the standing reminder can be closed.
  if (closed && !save.error) return null;
  const close = () => {
    try {
      sessionStorage.setItem(REMINDER_CLOSED, '1');
    } catch {
      // Storage blocked: the reminder still closes for this page view.
    }
    setClosed(true);
  };
  return (
    <div className="reminder" role="status">
      <span>
      {save.error ??
        (canSaveToFolder()
          ? 'This job was not opened from its folder, so your work is only kept in this browser.'
          : 'This browser cannot save into the job folder, so your work is only kept in this browser.')}{' '}
      Click{' '}
      <strong>Download progress file</strong> at the top right and put the file in the job folder. It loads by itself next time.
      </span>
      {!save.error && (
        <button
          className="quiet icon-btn reminder-close"
          onClick={close}
          title="Hide until you close this tab"
          aria-label="Hide this reminder until you close this tab"
        >
          <CloseIcon />
        </button>
      )}
    </div>
  );
}

export function App() {
  return (
    <HashRouter>
      <JobProvider>
        <Shell />
      </JobProvider>
    </HashRouter>
  );
}
