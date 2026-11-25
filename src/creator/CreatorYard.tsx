import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, ClipboardList, Clock3, FileText, GitPullRequest } from 'lucide-react';
import Proposals from './Proposals';
import CapabilityUpdate from './CapabilityUpdate';
import PrivateBuildReport from './PrivateBuildReport';
import type { CreatorLogEntry, CreatorReport, CreatorYardSnapshot } from './types';

const sections = [
  { id: 'proposals', label: 'Proposals', Icon: GitPullRequest },
  { id: 'reports', label: 'Reports', Icon: ClipboardList },
  { id: 'logs', label: 'Activity log', Icon: Clock3 },
] as const;

type Section = typeof sections[number]['id'];

const eventLabels: Record<CreatorLogEntry['kind'], string> = {
  reported: 'Leader reported a missing capability',
  'goal-revised': 'The goal was revised',
  'goal-stopped': 'The goal was stopped',
  'minion-retried': 'The Minion was retried',
  'capability-proposed': 'Creator verified a local capability',
  'capability-applied': 'Creator saved the output for the waiting Minion',
};

const statusLabels: Record<CreatorReport['state'], string> = {
  reported: 'Reported',
  'needs-verification': 'Needs verification',
  closed: 'Closed',
};

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function EventTime({ at }: { at: string }) {
  return <time dateTime={at}>{dateFormat.format(new Date(at))}</time>;
}

function Timeline({ report }: { report: CreatorReport }) {
  return (
    <ol className="yard-timeline" aria-label="Report timeline">
      {report.events.map((event) => (
        <li key={event.kind} data-event={event.kind}>
          <EventTime at={event.at} />
          <strong>{eventLabels[event.kind]}</strong>
        </li>
      ))}
    </ol>
  );
}

function ReportDetail({ report, showProposals, handoffAvailable }: {
  report: CreatorReport; showProposals: () => void; handoffAvailable: boolean;
}) {
  const [error, setError] = useState('');
  const [applying, setApplying] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState(false);
  const [resuming, setResuming] = useState(false);
  const proposal = report.localProposal;
  const textUpdate = !report.transferred && report.fileCount === 1 && report.operation.trim().toLowerCase() === 'count nonblank lines';
  const applied = report.events.some((event) => event.kind === 'capability-applied');
  async function apply(digest: string) {
    setError('');
    setApplying(true);
    try { await window.creatorYard.applyLocalCapability(report.id, digest); }
    catch { setError('This capability could not be applied. Check that the saved inputs and goal are still current.'); }
    finally { setApplying(false); }
  }
  async function exportGoal() {
    setError('');
    setExporting(true);
    try { setExported(await window.creatorYard.exportCheckpoint(report.id)); }
    catch { setError('The checkpoint could not be exported. Wait for this goal to finish its active work and check the saved inputs.'); }
    finally { setExporting(false); }
  }
  async function resume() {
    setError('');
    setResuming(true);
    try { await window.creatorYard.resumeCheckpoint(report.id); }
    catch { setError('The Minion could not resume. Check that the saved inputs are still available and open the goal for details.'); }
    finally { setResuming(false); }
  }
  return (
    <article className="yard-detail" aria-label="Report detail">
      <header className="yard-detail-heading">
        <p className="yard-overline"><FileText size={15} aria-hidden="true" /> Capability report</p>
        <h2>{report.operation}</h2>
        <p className="yard-context">{report.goalTitle} <span aria-hidden="true">·</span> Minion {report.minionNumber}</p>
      </header>

      <dl className="yard-facts">
        <div><dt>Status</dt><dd className="yard-status" data-state={report.state}>{applied ? 'Applied' : statusLabels[report.state]}</dd></div>
        <div><dt>Saved inputs</dt><dd>{report.fileCount} {report.fileCount === 1 ? 'file' : 'files'}</dd></div>
      </dl>
      {report.state === 'needs-verification' && (
        <p className="yard-notice">Verify the outcome of the previous external action before this work can continue.</p>
      )}
      {report.transferred && <p className="yard-notice">This checkpoint was imported. You may need to sign in again when the Minion opens its page.</p>}

      <section className="yard-block">
        <h3>Expected result</h3>
        <p>{report.expectedOutput}</p>
      </section>

      {report.checkpointIdentity && <details className="yard-build-details">
        <summary>Checkpoint details</summary>
        <p>Goal <code>{report.checkpointIdentity.goalId}</code></p>
        <p>Revision <code>{report.checkpointIdentity.revision}</code></p>
        <p>Minion <code>{report.checkpointIdentity.minionId}</code></p>
        <p>Report <code>{report.id}</code></p>
      </details>}
      {report.preparationError && <p className="yard-notice">{report.preparationError}</p>}
      {proposal && <section className="yard-block">
        <h3>Local capability</h3>
        <ul className="yard-verification">
          {proposal.plan.operations.map((operation) => <li key={operation}>{
            operation === 'normalize-headers' ? 'Normalize column names'
              : operation === 'deduplicate-rows' ? 'Remove identical rows' : 'Combine rows into one CSV'
          }</li>)}
        </ul>
        <p>Checked output has {proposal.dataRows} data rows and {proposal.removedRows} duplicates removed.</p>
      </section>}
      {textUpdate && !proposal && report.state !== 'needs-verification' && <CapabilityUpdate report={report} />}
      {!textUpdate && !proposal && !report.transferred && report.state !== "needs-verification" && <PrivateBuildReport report={report} showProposals={showProposals} />}
      <section className="yard-block">
        <h3>Activity</h3>
        <Timeline report={report} />
      </section>

      <footer className="yard-detail-footer">
        {error && <p role="alert">{error}</p>}
        {exported && <p role="status">Checkpoint saved. Import it from Reports in the receiving version.</p>}
        {proposal && report.state === 'reported' && (
          <button className="yard-primary" disabled={applying} onClick={() => void apply(proposal.plan.digest)}>
            {applying ? 'Applying capability…' : 'Approve and continue'}
          </button>
        )}
        {report.transferred && !proposal && (
          <button className="yard-primary" disabled={resuming} onClick={() => void resume()}>
            {resuming ? 'Resuming…' : 'Resume Minion'}
          </button>
        )}
        <button className={(proposal && report.state === 'reported') || report.transferred ? 'yard-link' : 'yard-primary'} onClick={() => {
          setError('');
          void window.creatorYard.goToGoal(report.id).catch(() => setError('The originating goal could not open.'));
        }}>Go to goal <ArrowUpRight size={16} aria-hidden="true" /></button>
        {handoffAvailable && report.state === 'reported' && !report.transferred && (
          <button className="yard-link" disabled={exporting || applying} onClick={() => void exportGoal()}>
            {exporting ? 'Exporting…' : 'Export checkpoint'}
          </button>
        )}
      </footer>
    </article>
  );
}

function ActivityLog({ reports, select }: { reports: CreatorReport[]; select: (id: string) => void }) {
  const events = reports.flatMap((report) => report.events.map((event) => ({ event, report })))
    .sort((a, b) => b.event.at.localeCompare(a.event.at));
  return (
    <section className="yard-log" aria-labelledby="yard-log-title">
      <header><h2 id="yard-log-title">Activity log</h2><p>Events from Creator reports across your goals.</p></header>
      {events.length ? (
        <ol className="yard-timeline yard-global-timeline">
          {events.map(({ event, report }) => (
            <li key={report.id + ':' + event.kind} data-event={event.kind}>
              <EventTime at={event.at} />
              <strong>{eventLabels[event.kind]}</strong>
              <button className="yard-link" onClick={() => select(report.id)}>
                {report.operation} <ArrowRight size={15} aria-hidden="true" />
              </button>
              <span className="yard-context">{report.goalTitle} · Minion {report.minionNumber}</span>
            </li>
          ))}
        </ol>
      ) : <p className="yard-empty-note">Events will appear when Leader saves a Creator report.</p>}
    </section>
  );
}

export default function CreatorYard() {
  const [section, setSection] = useState<Section>('proposals');
  const [reports, setReports] = useState<CreatorReport[]>();
  const [selectedId, setSelectedId] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [handoffAvailable, setHandoffAvailable] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const lastSelection = useRef(0);

  useEffect(() => {
    const api = window.creatorYard;
    if (!api) { setFailed(true); return; }
    let active = true;
    let receivedUpdate = false;
    const apply = (snapshot: CreatorYardSnapshot) => {
      if (!active) return;
      setFailed(false);
      setReports(snapshot.reports);
      setHandoffAvailable(snapshot.handoffAvailable === true);
      if (snapshot.selectedReportId && snapshot.selectionVersion > lastSelection.current) {
        lastSelection.current = snapshot.selectionVersion;
        setSelectedId(snapshot.selectedReportId);
        setSection('reports');
      }
    };
    const unsubscribe = api.onChange((snapshot) => {
      receivedUpdate = true;
      apply(snapshot);
    });
    void api.snapshot().then((snapshot) => {
      if (!receivedUpdate) apply(snapshot);
    }).catch(() => { if (active && !receivedUpdate) setFailed(true); });
    return () => { active = false; unsubscribe(); };
  }, [attempt]);

  const selected = reports?.find((report) => report.id === selectedId) ?? reports?.[0];
  const select = (id: string) => { setSelectedId(id); setSection('reports'); };
  async function importGoal() {
    setImporting(true);
    setImportError('');
    try { await window.creatorYard.importCheckpoint(); }
    catch (error) { setImportError(error instanceof Error ? error.message.split("': ").at(-1)! : 'The checkpoint could not be imported.'); }
    finally { setImporting(false); }
  }
  const importControl = handoffAvailable && (
    <>
      <button className="yard-link yard-refresh" disabled={importing} onClick={() => void importGoal()}>
        {importing ? 'Importing…' : 'Import checkpoint'}
      </button>
      {importError && <p role="alert">{importError}</p>}
    </>
  );

  return (
    <div className="yard">
      <header className="yard-masthead">
        <span className="yard-brand">TabinetAI</span>
        <h1>Creator’s Yard</h1>
      </header>
      <nav className="yard-nav" aria-label="Creator’s Yard sections">
        {sections.map(({ id, label, Icon }) => (
          <button key={id} aria-current={section === id ? 'page' : undefined} onClick={() => setSection(id)}>
            <Icon size={17} aria-hidden="true" /> {label}
          </button>
        ))}
      </nav>

      {failed ? <main className="yard-empty"><h2>Creator’s Yard could not load</h2><button className="yard-primary" onClick={() => setAttempt((value) => value + 1)}>Try again</button></main>
        : !reports ? <main className="yard-empty" aria-busy="true"><p role="status">Loading Creator’s Yard…</p></main>
        : section === 'proposals' ? <Proposals />
        : section === 'logs' ? <main className="yard-main"><ActivityLog reports={reports} select={select} /></main>
        : section === 'reports' && selected ? (
          <main className="yard-main yard-split">
            <aside className="yard-rail" aria-labelledby="yard-reports-title">
              <div className="yard-rail-heading"><h2 id="yard-reports-title">Reports</h2>{importControl}</div>
              <ul className="yard-reports">
                {reports.map((report) => (
                  <li key={report.id}>
                    <button aria-current={report.id === selected.id ? 'true' : undefined} onClick={() => select(report.id)}>
                      <strong>{report.operation}</strong>
                      <span>{report.goalTitle}</span>
                      <small className="yard-status" data-state={report.state}>{statusLabels[report.state]}</small>
                    </button>
                  </li>
                ))}
              </ul>
            </aside>
            <ReportDetail key={selected.id} report={selected} handoffAvailable={handoffAvailable} showProposals={() => setSection('proposals')} />
          </main>
        ) : (
          <main className="yard-main yard-split">
            <aside className="yard-rail"><div className="yard-rail-heading">
              <h2>Reports</h2>
              <p>Missing capabilities reported by Leader.</p>
              {importControl}
            </div></aside>
            <div className="yard-empty yard-empty-pane">
              <ClipboardList size={30} aria-hidden="true" />
              <h2>No reports yet</h2>
              <p>When a Minion needs a capability TabinetAI is missing, Leader’s report will appear here.</p>
            </div>
          </main>
        )}
    </div>
  );
}
