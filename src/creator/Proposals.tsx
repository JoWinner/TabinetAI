import { useEffect, useState } from 'react';
import { Check, GitPullRequest, RefreshCw } from 'lucide-react';
import CapabilityUpdate from './CapabilityUpdate';
import { buildFailureLabel, buildStatusLabel } from './PrivateBuildReport';
import type { CreatorJobStatus, CreatorProposal, ManagedBuild, ManagedStatus, SandboxSession } from './types';

const sessionLabels: Record<SandboxSession, string> = {
  setup: 'Setup needed',
  closed: 'Closed',
  opening: 'Opening personal version…',
  personal: 'Open · Personal version running',
  building: 'In use by a Creator build',
  checking: 'Checking a personal version…',
  closing: 'Closing personal version…',
  other: 'In use by another session',
  unknown: 'Windows could not confirm the session status',
};

function versionLabel(build: ManagedBuild) {
  return 'Personal revision ' + build.revision + (build.releaseId ? ' · ' + build.releaseId : '');
}

export default function Proposals() {
  const [proposal, setProposal] = useState<CreatorProposal | null>();
  const [state, setState] = useState<'loading' | 'ready' | 'unconfigured' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [approving, setApproving] = useState(false);
  const [staged, setStaged] = useState<{ sandboxAvailable: boolean }>();
  const [busyAction, setBusyAction] = useState<'stage' | 'trial' | 'activate' | 'launch' | 'close' | 'rollback'>();
  const [trialRequested, setTrialRequested] = useState(false);
  const [managed, setManaged] = useState<ManagedStatus>();
  const [rebuild, setRebuild] = useState<CreatorJobStatus | null>();
  const [configuring, setConfiguring] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [versionNotice, setVersionNotice] = useState('');
  const sessionBusy = managed && ['opening', 'building', 'checking', 'closing', 'other'].includes(managed.session);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function loadRebuild() {
      try {
        const job = await window.creatorYard.rebuildJob();
        if (!active) return;
        setRebuild(job);
        if (job && ['queued', 'authoring', 'checking'].includes(job.status)) {
          timer = setTimeout(() => void loadRebuild(), 2000);
        } else if (job?.status === 'ready') {
          const result = await window.creatorYard.getProposal();
          if (active) setProposal(result);
        }
      } catch {
        if (active) setVersionNotice('Could not check the status of the official update.');
      }
    }
    void loadRebuild();
    void window.creatorYard.getProposal().then((result) => {
      if (!active) return;
      setProposal(result);
      setState(result === undefined ? 'unconfigured' : 'ready');
    }).catch(() => {
      if (active) setState('failed');
    });
    return () => { active = false; clearTimeout(timer); };
  }, [attempt]);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function checkStatus() {
      try {
        const status = await window.creatorYard.managedStatus();
        if (!active) return;
        setManaged(status);
        if (!status) return;
      } catch {
        if (!active) return;
        setVersionNotice('The personal launcher status could not be read.');
      }
      timer = setTimeout(() => void checkStatus(), 4000);
    }
    void checkStatus();
    return () => { active = false; clearTimeout(timer); };
  }, [attempt]);

  const refresh = () => {
    setError('');
    setState('loading');
    setStaged(undefined);
    setTrialRequested(false);
    setAttempt((current) => current + 1);
  };

  async function approve(current: CreatorProposal) {
    setApproving(true);
    setError('');
    try {
      setProposal(await window.creatorYard.approveProposal(current));
    } catch {
      setError('Approval could not be verified. Refresh and review the current build.');
    } finally {
      setApproving(false);
    }
  }

  async function prepare(current: CreatorProposal) {
    setBusyAction('stage');
    setError('');
    try {
      setStaged(await window.creatorYard.stageProposal(current));
    } catch {
      setError('The approved package could not be verified and staged. Refresh to check the current build.');
    } finally {
      setBusyAction(undefined);
    }
  }

  async function trial(current: CreatorProposal) {
    setBusyAction('trial');
    setError('');
    try {
      await window.creatorYard.openTrial(current);
      setTrialRequested(true);
    } catch {
      setError('The isolated trial could not open. Check Windows Sandbox and the staged build.');
    } finally {
      setBusyAction(undefined);
    }
  }

  async function useVersion(action: 'activate' | 'launch' | 'close' | 'rollback', current?: CreatorProposal) {
    setBusyAction(action);
    setVersionNotice('');
    setError('');
    try {
      const api = window.creatorYard;
      let status: ManagedStatus;
      if (action === 'activate' && current) status = await api.activateBuild(current);
      else if (action === 'rollback') status = await api.rollbackBuild();
      else if (action === 'close') status = await api.closeBuild();
      else status = await api.launchBuild();
      setManaged(status);
      if (action === 'close') setVersionNotice('Closed the personal version.');
      else if (action === 'launch') setVersionNotice('Opened the personal version in Windows Sandbox.');
      else if (action === 'rollback') setVersionNotice('Selected the previous verified build and its profile.');
      else setVersionNotice('The verified personal build is active.');
    } catch (failure) {
      setVersionNotice(failure instanceof Error ? failure.message.split("': ").at(-1)!
        : 'The personal launcher could not complete the request.');
    } finally {
      setBusyAction(undefined);
    }
  }

  async function retryRebuild(action: 'retry' | 'repair') {
    setRetrying(true);
    setVersionNotice('');
    try {
      setRebuild(await window.creatorYard.rebuildJob(action));
      setAttempt(current => current + 1);
    } catch {
      setVersionNotice('Creator could not restart the rebuild.');
    } finally {
      setRetrying(false);
    }
  }

  return (
    <main className="yard-main yard-split">
      <aside className="yard-rail" aria-labelledby="yard-proposals-title">
        <div className="yard-rail-heading">
          <h2 id="yard-proposals-title">Proposals</h2>
          <p>Personal updates for this installation.</p>
          {state !== 'unconfigured' && (
            <button className="yard-link yard-refresh" onClick={refresh} disabled={state === 'loading' || approving || !!busyAction}>
              <RefreshCw size={15} aria-hidden="true" /> Refresh
            </button>
          )}
        </div>
        <CapabilityUpdate />
        {state === 'ready' && proposal && (
          <div className="yard-proposal-row">
            <strong>{proposal.review.title}</strong>
            <small className="yard-status">{proposal.approved ? 'Approved' : 'Ready for review'}</small>
          </div>
        )}
        {managed && <section className="yard-rail-heading" aria-label="Personal versions">
          <h3>Active version</h3>
          <p>{managed.active ? versionLabel(managed.active) : 'Official installation'}</p>
          <h3 className="yard-sandbox-heading">Windows Sandbox status</h3>
          <p role="status">{sessionLabels[managed.session]}</p>
          {managed.session === 'setup' && <>
            <p>In Settings, choose <strong>More Windows features</strong>, select <strong>Windows Sandbox</strong>, then choose <strong>OK</strong>. Restart if Windows asks. Open Windows Sandbox once from Start, then return here.</p>
            <button className="yard-link yard-refresh" onClick={() => {
              void window.creatorYard.openSandboxSetup().catch(() => setVersionNotice(
                'Open Start and search for “Turn Windows features on or off” to continue setup.',
              ));
            }}>Open Windows optional features</button>
          </>}
          {managed.session === 'other' && <p>Close the other Windows Sandbox session before using a personal version.</p>}
          {managed.active && <button className="yard-link yard-refresh" disabled={!!busyAction || !managed.available || sessionBusy}
            onClick={() => void useVersion('launch')}>{busyAction === 'launch' ? 'Opening…'
              : managed.session === 'personal' ? 'Return to active version' : 'Open active version'}</button>}
          {managed.isOpen && <>
            <p>Save your work in the personal version before closing its Sandbox.</p>
            <button className="yard-link yard-refresh" disabled={!!busyAction}
              onClick={() => void useVersion('close')}>{busyAction === 'close' ? 'Closing…' : 'Close personal version'}</button>
          </>}
          {managed.previous && <>
            <p>Rollback restores {versionLabel(managed.previous)} and its separate profile.</p>
            <button className="yard-link yard-refresh" disabled={!!busyAction || !managed.available || managed.isOpen || sessionBusy}
              onClick={() => void useVersion('rollback')}>{busyAction === 'rollback' ? 'Checking previous build…' : 'Roll back'}</button>
          </>}
        </section>}
        {rebuild && <section className="yard-rail-heading" aria-label="Official update rebuild">
          <h3>Official update</h3>
          <p role="status">{buildStatusLabel(rebuild)}</p>
          {buildFailureLabel(rebuild) && <p>{buildFailureLabel(rebuild)}</p>}
          {(rebuild.status === 'blocked' || rebuild.status === 'interrupted') && (
            <button className="yard-link yard-refresh" disabled={retrying} onClick={() => void retryRebuild(
              rebuild.id.endsWith('-repair') || rebuild.reason === 'patch-conflict-or-policy' ? 'repair' : 'retry')}>
              {retrying ? 'Submitting…' : rebuild.reason === 'patch-conflict-or-policy' ? 'Ask Creator to propose a repair'
                : rebuild.id.endsWith('-repair') ? 'Retry repair' : 'Retry rebuild'}
            </button>
          )}
        </section>}
        {versionNotice && <p className="yard-rail-heading" role="status">{versionNotice}</p>}
      </aside>

      {state === 'ready' && proposal ? (
        <article className="yard-detail" aria-label="Proposal detail">
          <header className="yard-detail-heading">
            <p className="yard-overline"><GitPullRequest size={15} aria-hidden="true" /> Personal update</p>
            <h2>{proposal.review.title}</h2>
          </header>
          <dl className="yard-facts">
            <div><dt>Status</dt><dd className="yard-status">{proposal.approved ? 'Approved' : 'Ready for review'}</dd></div>
            <div><dt>Official base</dt><dd>{proposal.releaseId}</dd></div>
            <div><dt>Scope</dt><dd>This installation</dd></div>
          </dl>
          <section className="yard-block"><h3>What changes</h3><p>{proposal.review.summary}</p></section>
          {managed && <section className="yard-block">
            <h3>Access</h3>
            <p>Runs offline in Windows Sandbox. A checkpoint transfer shares the selected saved download and goal with that version.</p>
          </section>}
          <section className="yard-block">
            <h3>Checks</h3>
            <ul className="yard-verification">
              {proposal.review.checks.map((check, index) => (
                <li key={index}><Check size={17} aria-hidden="true" /> {check}</li>
              ))}
            </ul>
            <details className="yard-build-details">
              <summary>Build details</summary>
              {proposal.review.baseCommit && <p>Official commit <code>{proposal.review.baseCommit}</code></p>}
              <p>Candidate <code>{proposal.candidateId}</code></p>
              <p>SHA-256 <code>{proposal.packageDigest}</code></p>
            </details>
          </section>
          <footer className="yard-detail-footer">
            {error && <p role="alert">{error}</p>}
            {proposal.approved ? (
              <>
                <strong role="status">{trialRequested ? "Isolated trial requested." : staged
                  ? "Personal build verified and staged." : "Approval verified for this installation."}</strong>
                {managed && managed.active?.id !== proposal.candidateId && <button className="yard-primary"
                  disabled={!!busyAction || !managed.available || managed.isOpen || sessionBusy} onClick={() => void useVersion('activate', proposal)}>
                  {busyAction === 'activate' ? 'Verifying package and startup…' : 'Activate approved build'}
                </button>}
                {!managed && !staged && <button className="yard-primary" disabled={!!busyAction} onClick={() => void prepare(proposal)}>
                  {busyAction === "stage" ? "Verifying package…" : "Stage approved build"}
                </button>}
                {staged?.sandboxAvailable && <button className="yard-primary" disabled={!!busyAction} onClick={() => void trial(proposal)}>
                  {busyAction === "trial" ? "Opening trial…" : "Open isolated trial"}
                </button>}
                {staged && !staged.sandboxAvailable && <span>Windows Sandbox is required to open the staged build.</span>}
              </>
            ) : (
              <button className="yard-primary" disabled={approving} onClick={() => void approve(proposal)}>
                {approving ? 'Verifying approval…' : 'Approve this build'}
              </button>
            )}
          </footer>
        </article>
      ) : (
        <div className="yard-empty yard-empty-pane">
          <GitPullRequest size={30} aria-hidden="true" />
          {state === 'loading' ? <p role="status">Checking for a personal update…</p> : <>
            <h2>{state === 'failed' ? 'Could not verify proposals' : 'No proposals ready for review'}</h2>
            {state === 'failed' && <p>Refresh to check the release service again.</p>}
            {(state === 'unconfigured' || state === 'failed') && <>
              <p>Choose your official TabinetAI source folder. Creator checks the release tag and prepares the build tools on this PC.</p>
              <button className="yard-primary" disabled={configuring} onClick={async () => {
                setConfiguring(true);
                try { if (await window.creatorYard.configureLocalBuilds()) refresh(); }
                catch (failure) { setVersionNotice(failure instanceof Error ? failure.message.split("': ").at(-1)! : 'Local setup failed.'); }
                finally { setConfiguring(false); }
              }}>{configuring ? 'Preparing local build tools…' : 'Set up local builds'}</button>
            </>}
          </>}
        </div>
      )}
    </main>
  );
}
