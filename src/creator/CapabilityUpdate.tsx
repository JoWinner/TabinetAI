import { useEffect, useState } from 'react';
import type { CapabilityUpdateStatus, CreatorReport } from './types';

export default function CapabilityUpdate({ report }: { report?: CreatorReport }) {
  const [status, setStatus] = useState<CapabilityUpdateStatus>();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    window.creatorYard
      .capabilityStatus()
      .then((value) => {
        if (live) setStatus(value);
      })
      .catch(() => {
        if (live && report) setError('The capability update store could not be opened.');
      });
    return () => {
      live = false;
    };
  }, [report?.id]);
  async function act(label: string, action: () => Promise<CapabilityUpdateStatus | void>) {
    setError('');
    setBusy(label);
    try {
      const next = await action();
      if (next) setStatus(next);
    } catch (e) {
      setError(e instanceof Error ? e.message.split("': ").at(-1)! : 'The update action failed.');
    } finally {
      setBusy('');
    }
  }
  const draft = status?.draft,
    active = status?.active;
  if (!report && !draft && !active) return null;
  return (
    <section className="yard-block" aria-label="Capability update">
      <h3>Capability update</h3>
      {busy && <p role="status">{busy}</p>}
      {error && <p role="alert">{error}</p>}
      {draft && (
        <>
          <p>
            <strong>{draft.operation}</strong> · Ready for review
          </p>
          <p>
            Split one saved UTF-8 file into lines, skip blank lines, and count the rest. Checked with mixed
            line endings and blank input.
          </p>
          <p>
            Personal revision {draft.revision} · Official base {draft.base.slice(0, 8)}
          </p>
          <button
            className="yard-primary"
            disabled={!!busy}
            onClick={() =>
              void act('Activating update…', () =>
                window.creatorYard.changeCapability('activate', draft.digest),
              )
            }
          >
            Approve and activate update
          </button>
        </>
      )}
      {active && (
        <>
          <p role="status">
            <strong>{active.operation}</strong> · Active on this installation
          </p>
          <p>
            Personal revision {active.revision} · Official base {active.base.slice(0, 8)}
          </p>
          {report?.state === 'reported' && (
            <button
              className="yard-primary"
              disabled={!!busy}
              onClick={() =>
                void act('Resuming Minion…', () =>
                  window.creatorYard.resumeCapability(report.id, active.digest),
                )
              }
            >
              Resume Minion {report.minionNumber}
            </button>
          )}
          <button
            className="yard-link"
            disabled={!!busy}
            onClick={() =>
              void act('Rolling back update…', () =>
                window.creatorYard.changeCapability('rollback', active.digest),
              )
            }
          >
            {status?.previous ? 'Restore previous capability revision' : 'Roll back to official capabilities'}
          </button>
        </>
      )}
      {!active && !draft && status && report && (
        <>
          <p>Count nonblank lines is not active on this installation.</p>
          {report.state === 'reported' && (
            <button
              className="yard-primary"
              disabled={!!busy}
              onClick={() =>
                void act('Creator is preparing and checking the update…', () =>
                  window.creatorYard.buildCapability(report.id),
                )
              }
            >
              Build capability update
            </button>
          )}
        </>
      )}
    </section>
  );
}
