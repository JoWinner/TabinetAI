import { useEffect, useState } from 'react';
import { isChecksumOperation } from '../../shared/creator/checksum';
import type { CreatorJobStatus, CreatorReport } from './types';

const labels: Record<CreatorJobStatus['status'], string> = {
  queued: 'Queued for Creator',
  authoring: 'Creator is drafting a scoped patch',
  checking: 'Building and checking the candidate',
  ready: 'Ready for review in Proposals',
  blocked: 'Creator could not produce a verified build',
  interrupted: 'The build service restarted',
};

const buildStages: Record<NonNullable<CreatorJobStatus['stage']>, string> = {
  'starting-sandbox': 'Starting Windows Sandbox',
  'preparing-inputs': 'Checking and unpacking the pinned source and build tools',
  'verifying-archive': 'Opening the exact archive in a fresh verification session',
  packaging: 'Packaging the candidate in Windows Sandbox',
  verifying: 'Running independent acceptance checks',
};

const blockedReasons: Record<string, string> = {
  'source-unavailable': 'The pinned source commit could not be opened.',
  'candidate-check-failed': 'The candidate did not pass the build or source checks.',
  'private-change-unavailable': 'An approved change could not be read or its checksum changed.',
  'unknown-release': 'The official release record could not be found.',
  'windows-sandbox-unavailable': 'Enable Windows Sandbox and open it from Start to finish setting it up.',
  'windows-sandbox-start-failed': 'Windows Sandbox could not start. Close any other sandbox session before retrying.',
  'build-inputs-unpinned': 'This official release has no matching pinned build inputs.',
  'build-seed-unavailable': 'The pinned Windows build seed is missing or its checksum changed.',
  'sandbox-packaging-failed': 'The Windows runner failed while preparing or packaging the candidate.',
  'sandbox-blocked-esbuild': 'Windows App Control blocked esbuild while compiling the app. This PC needs a compatible isolated runner.',
  'sandbox-blocked-app-builder': 'Windows App Control blocked app-builder while packaging the app. This PC needs a compatible isolated runner.',
  'sandbox-blocked-electron': 'Windows App Control blocked the app from starting in the isolated session.',
  'sandbox-app-control-blocked': 'Windows security blocked a program Creator needs inside the sandbox. This update needs a compatible build environment.',
  'acceptance-check-failed': 'The candidate failed an independent acceptance check.',
  'sandbox-result-invalid': 'The runner returned an invalid package or checksum.',
  'sandbox-build-interrupted': 'The runner stopped responding before it returned a result.',
  'patch-conflict-or-policy': 'A personal patch conflicts with the official base or falls outside its editable scope.',
  'creator-edit-rejected': 'The model could not produce a valid edit within the approved scope.',
  'official-release-changed': 'The official base changed during the build. Retry against the current release.',
};

export function buildStatusLabel(job: CreatorJobStatus) {
  if (job.superseded) return 'Superseded by a newer proposal or official base';
  return job.status === 'checking' && job.stage ? buildStages[job.stage] : labels[job.status];
}

export function buildFailureLabel(job: CreatorJobStatus) {
  if (job.status !== 'blocked' || !job.reason) return undefined;
  const reason = blockedReasons[job.reason] ?? 'Build stopped (' + job.reason + ').';
  return job.stage ? buildStages[job.stage] + '. ' + reason : reason;
}

export default function PrivateBuildReport({ report, showProposals }: { report: CreatorReport; showProposals: () => void }) {
  const [job, setJob] = useState<CreatorJobStatus | null>();
  const [loaded, setLoaded] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [transferring, setTransferring] = useState(false);
  const [transferNotice, setTransferNotice] = useState('');
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function load() {
      try {
        const next = await window.creatorYard.getPrivateJob(report.id);
        if (!active) return;
        setJob(next);
        setLoaded(true);
        setError('');
        if (next && ['queued', 'authoring', 'checking'].includes(next.status)) {
          timer = setTimeout(() => void load(), 2000);
        }
      } catch {
        if (active) setError('The private build service could not be reached.');
      }
    }
    setLoaded(false);
    void load();
    return () => { active = false; clearTimeout(timer); };
  }, [report.id, refresh]);

  async function request() {
    setSubmitting(true);
    setError('');
    try {
      setJob(await window.creatorYard.requestPrivateBuild(report.id));
      setRefresh((value) => value + 1);
    } catch {
      setError('The private build service could not accept this report.');
    } finally {
      setSubmitting(false);
    }
  }

  async function transfer() {
    setTransferring(true);
    setError('');
    setTransferNotice('');
    try {
      await window.creatorYard.transferToBuild(report.id);
      setTransferNotice('Checkpoint opened in the personal version. Review it in Creator’s Yard and choose Resume Minion.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message.split("': ").at(-1)! : 'The checkpoint could not be transferred.');
    } finally {
      setTransferring(false);
    }
  }

  if (!loaded && !error) return <p role="status">Checking local build setup…</p>;
  if (job === undefined && !error) return <section className="yard-block"><h3>Private app build</h3>
    <p>Set up local builds in Proposals to send this report to Creator.</p>
    <button className="yard-link yard-refresh" onClick={showProposals}>Open Proposals</button></section>;
  return (
    <section className="yard-block">
      <h3>Private app build</h3>
      {job && <p role="status">{buildStatusLabel(job)}</p>}
      {job && buildFailureLabel(job) && <p>{buildFailureLabel(job)}</p>}
      {job?.status === 'blocked' && job.reason === 'windows-sandbox-unavailable' && (
        <button className="yard-link yard-refresh" onClick={showProposals}>See Windows Sandbox setup</button>
      )}
      {error && <p role="alert">{error}</p>}
      {job === null && report.state === 'reported' && (
        <p>The request sends the operation and expected result to the private build service. Saved files stay in TabinetAI.</p>
      )}
      {(job === null || job?.status === 'interrupted' || job?.status === 'blocked') && report.state === 'reported' && (
        <button className="yard-link yard-refresh" disabled={submitting} onClick={() => void request()}>
          {submitting ? 'Submitting…' : job ? 'Retry private build' : 'Request private build'}
        </button>
      )}
      {job?.status === 'ready' && <>
        <button className="yard-link yard-refresh" onClick={showProposals}>
          {job.superseded ? 'Review available proposals' : 'View current proposal'}
        </button>
        {report.state === 'reported' && report.fileCount === 1 && (isChecksumOperation(report.operation) || report.operation.trim().toLowerCase() === 'count nonblank lines') && <>
          <p>Transfer sends this goal and its verified download to the active personal version.</p>
          <button className="yard-link yard-refresh" disabled={transferring} onClick={() => void transfer()}>
            {transferring ? 'Opening checkpoint…' : 'Open active version with checkpoint'}
          </button>
        </>}
      </>}
      {transferNotice && <p role="status">{transferNotice}</p>}
      {error && <button className="yard-link yard-refresh" onClick={() => setRefresh((value) => value + 1)}>Refresh build status</button>}
    </section>
  );
}
