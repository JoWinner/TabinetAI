import { useEffect, useState } from 'react';
import type { CreatorJobStatus, CreatorReport } from './types';

const labels: Record<CreatorJobStatus['status'], string> = {
  queued: 'Queued for Creator',
  authoring: 'Creator is drafting a scoped patch',
  checking: 'Building and checking the candidate',
  ready: 'Ready for review in Proposals',
  blocked: 'Creator could not produce a verified build',
  interrupted: 'The build service restarted',
};

export default function PrivateBuildReport({ report, showProposals }: { report: CreatorReport; showProposals: () => void }) {
  const [job, setJob] = useState<CreatorJobStatus | null>();
  const [submitting, setSubmitting] = useState(false);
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
        setError('');
        if (next && ['queued', 'authoring', 'checking'].includes(next.status)) {
          timer = setTimeout(() => void load(), 2000);
        }
      } catch {
        if (active) setError('The private build service could not be reached.');
      }
    }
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

  if (job === undefined && !error) return null;
  return (
    <section className="yard-block">
      <h3>Private app build</h3>
      {job && <p role="status">{labels[job.status]}</p>}
      {error && <p role="alert">{error}</p>}
      {job === null && report.state === 'reported' && (
        <p>The request sends the operation and expected result to the private build service. Saved files stay in TabinetAI.</p>
      )}
      {(job === null || job?.status === 'interrupted') && report.state === 'reported' && (
        <button className="yard-link yard-refresh" disabled={submitting} onClick={() => void request()}>
          {submitting ? 'Submitting…' : job?.status === 'interrupted' ? 'Continue private build' : 'Request private build'}
        </button>
      )}
      {job?.status === 'ready' && <button className="yard-link yard-refresh" onClick={showProposals}>View current proposal</button>}
      {error && <button className="yard-link yard-refresh" onClick={() => setRefresh((value) => value + 1)}>Refresh build status</button>}
    </section>
  );
}
