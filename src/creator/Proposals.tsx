import { useEffect, useState } from 'react';
import { Check, GitPullRequest, RefreshCw } from 'lucide-react';
import type { CreatorProposal } from './types';

export default function Proposals() {
  const [proposal, setProposal] = useState<CreatorProposal | null>();
  const [state, setState] = useState<'loading' | 'ready' | 'unconfigured' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [approving, setApproving] = useState(false);
  const [staged, setStaged] = useState<{ sandboxAvailable: boolean }>();
  const [busyAction, setBusyAction] = useState<'stage' | 'trial'>();
  const [trialRequested, setTrialRequested] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void window.creatorYard.getProposal().then((result) => {
      if (!active) return;
      setProposal(result);
      setState(result === undefined ? 'unconfigured' : 'ready');
    }).catch(() => {
      if (active) setState('failed');
    });
    return () => { active = false; };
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
        {state === 'ready' && proposal && (
          <div className="yard-proposal-row">
            <strong>{proposal.review.title}</strong>
            <small className="yard-status">{proposal.approved ? 'Approved' : 'Ready for review'}</small>
          </div>
        )}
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
          <section className="yard-block">
            <h3>Checks</h3>
            <ul className="yard-verification">
              {proposal.review.checks.map((check, index) => (
                <li key={index}><Check size={17} aria-hidden="true" /> {check}</li>
              ))}
            </ul>
            <details className="yard-build-details">
              <summary>Build details</summary>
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
                {!staged && <button className="yard-primary" disabled={!!busyAction} onClick={() => void prepare(proposal)}>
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
            {state === 'unconfigured' && <p>Connect the personal release service to review update candidates here.</p>}
          </>}
        </div>
      )}
    </main>
  );
}
