import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  CircleHelp,
  Columns3,
  FileText,
  Globe2,
  Layers3,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  Square,
  X,
} from "lucide-react";
import type { Item, Mission, Plan, Settings, TabInfo } from "./types";
import "./mission.css";

const api = () => {
  if (!window.missions)
    throw new Error(
      "Open this workspace in the Tabinet desktop app. The browser preview cannot control browser workers.",
    );
  return window.missions;
};
const statusLabel = (s: string) =>
  s.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
const activeStatus = (m?: Mission) =>
  !!m && ["planning", "running", "paused", "summarizing"].includes(m.status);
const fmt = (v: number) => new Intl.NumberFormat().format(v);
const time = (value: string) =>
  new Date(value).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

export default function MissionControl() {
  const [missions, setMissions] = useState<Mission[]>([]);
  const [selectedId, setSelectedId] = useState<string>();
  const [settings, setSettings] = useState<Settings>();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [itemId, setItemId] = useState<string>();
  const [filter, setFilter] = useState("all");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const mission = missions.find((m) => m.id === selectedId);
  const item = mission?.items.find((i) => i.id === itemId);
  const upsert = (m: Mission) =>
    setMissions((ms) =>
      [...ms.filter((x) => x.id !== m.id), m].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      ),
    );
  const perform = async (fn: () => Promise<unknown>, success = "") => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
      if (success) setNotice(success);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message.replace(
              /^Error invoking remote method '[^']+': Error: /,
              "",
            )
          : "Something went wrong.",
      );
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (!window.missions) {
      setError(
        "Desktop connection unavailable. Run npm run dev to open Tabinet.",
      );
      return;
    }
    void Promise.all([api().list(), api().settings()])
      .then(([ms, s]) => {
        setMissions(ms.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
        setSelectedId(ms[0]?.id);
        setSettings(s);
      })
      .catch((e) => setError(String(e)));
    return api().onUpdate(upsert);
  }, []);
  const choose = (id: string) => {
    setSelectedId(id);
    setItemId(undefined);
    setFilter("all");
    setError("");
    setNotice("");
  };
  const completed =
    mission?.items.filter((i) => i.status === "completed").length ?? 0;
  const needsAttention =
    mission?.items.filter((i) =>
      ["failed", "needs-review", "cancelled"].includes(i.status),
    ).length ?? 0;
  const running =
    mission?.items.filter((i) =>
      ["loading", "extracting", "repairing"].includes(i.status),
    ).length ?? 0;
  const visible =
    mission?.items.filter(
      (i) =>
        filter === "all" ||
        (filter === "attention"
          ? ["failed", "needs-review", "cancelled"].includes(i.status)
          : i.status === filter),
    ) ?? [];
  const action = (name: "pause" | "resume" | "cancel" | "retry") =>
    perform(async () => {
      if (mission) upsert(await api().control(mission.id, name));
    });
  const createExample = () =>
    perform(async () => {
      const m = await api().example();
      upsert(m);
      choose(m.id);
      setPlanOpen(true);
    });
  const exportMission = (format: "csv" | "json") =>
    perform(async () => {
      if (mission) {
        const result = await api().export(mission.id, format);
        if (result) setNotice(`Saved to ${result}`);
      }
    });
  return (
    <div className="mc" data-ui>
      <aside className="mc-sidebar">
        <Link className="mc-wordmark" to="/" aria-label="Tabinet home">
          <span className="mc-mark">
            <Columns3 size={21} />
          </span>
          Tabinet<span className="mc-beta">Lab</span>
        </Link>
        <button className="mc-new" onClick={() => setCreating(true)}>
          <Plus size={18} /> New mission
        </button>
        <div className="mc-nav-label">Workspace</div>
        <button className="mc-nav active" onClick={() => setItemId(undefined)}>
          <Layers3 size={17} /> Missions <span>{missions.length}</span>
        </button>
        <Link className="mc-nav" to="/app">
          <Columns3 size={17} /> Browser workspace <ArrowUpRight size={14} />
        </Link>
        <div className="mc-history-title">Recent missions</div>
        <div className="mc-history">
          {missions.length ? (
            missions.map((m) => (
              <button
                key={m.id}
                className={`mc-history-item ${m.id === selectedId ? "selected" : ""}`}
                onClick={() => choose(m.id)}
              >
                <span className={`mc-dot ${m.status}`} />
                <span>
                  {m.plan.title === "Capture page facts"
                    ? m.goal
                    : m.plan.title}
                </span>
                <small>{m.items.length}</small>
              </button>
            ))
          ) : (
            <p>Your goals and results will live here.</p>
          )}
        </div>
        <div className="mc-sidebar-bottom">
          <button className="mc-nav" onClick={() => setSettingsOpen(true)}>
            <Settings2 size={17} /> Settings{" "}
            <span
              className={`mc-connection ${settings?.provider !== "none" && settings ? "connected" : ""}`}
            />
          </button>
          <div className="mc-local">
            <span className="mc-dot completed" /> Runs on your computer
          </div>
        </div>
      </aside>
      <main className="mc-main">
        <header className="mc-topbar">
          <div>
            <span>Workspace</span>
            <ChevronRight size={14} />
            <strong>{mission ? "Mission" : "Overview"}</strong>
          </div>
          <button
            className="mc-text-button"
            onClick={() => setSettingsOpen(true)}
          >
            <span
              className={`mc-dot ${settings && settings.provider !== "none" ? "completed" : ""}`}
            />
            {settings?.provider === "none"
              ? "AI not connected"
              : settings?.provider === "codex"
                ? "Codex CLI"
                : settings?.model || "Connect AI"}
            <Settings2 size={14} />
          </button>
        </header>
        {(error || notice) && (
          <div
            className={`mc-notice ${error ? "error" : ""}`}
            role={error ? "alert" : "status"}
          >
            <span>{error || notice}</span>
            <button
              aria-label="Dismiss message"
              onClick={() => {
                setError("");
                setNotice("");
              }}
            >
              <X size={15} />
            </button>
          </div>
        )}
        {!mission ? (
          <section className="mc-welcome">
            <div className="mc-welcome-copy">
              <span className="mc-welcome-symbol">
                <Layers3 size={36} strokeWidth={1.4} />
              </span>
              <h1>
                One goal.
                <br />
                Many moving parts.
              </h1>
              <p>
                Give your browser a batch of work. Share the method, let each
                worker follow its own source, and bring the results together.
              </p>
              <div className="mc-welcome-actions">
                <button
                  className="mc-primary"
                  onClick={() => setCreating(true)}
                >
                  Create a mission <ArrowRight size={17} />
                </button>
                <button
                  className="mc-secondary"
                  onClick={createExample}
                  disabled={busy}
                >
                  Try 16 real browser workers
                </button>
              </div>
              <p className="mc-small">
                The example runs locally with fictional products. No AI key
                needed.
              </p>
            </div>
            <div className="mc-welcome-flow">
              <div>
                <strong>Your goal</strong>
                <p>A clear outcome and a set of sources.</p>
              </div>
              <span className="mc-flow-connector" />
              <div>
                <strong>One shared plan</strong>
                <p>Learn a method once. Reuse it across the batch.</p>
              </div>
              <span className="mc-flow-connector" />
              <div>
                <strong>Independent evidence</strong>
                <p>Every worker brings back its own facts.</p>
              </div>
            </div>
            <div className="mc-welcome-foot">
              <Globe2 size={17} />
              <span>
                Built for research and structured extraction across public pages
                and your open Tabinet tabs.
              </span>
            </div>
          </section>
        ) : (
          <>
            <section className="mc-mission-heading">
              <div>
                <div className="mc-heading-line">
                  <h1>{mission.plan.title}</h1>
                  <span className={`mc-status ${mission.status}`}>
                    {statusLabel(mission.status)}
                  </span>
                </div>
                <p>{mission.goal}</p>
              </div>
              <button
                className="mc-secondary"
                onClick={() => setCreating(true)}
              >
                <Plus size={16} /> New mission
              </button>
            </section>
            <section className="mc-metrics" aria-label="Mission progress">
              <div>
                <span>Sources captured</span>
                <strong>
                  {completed}
                  <small> / {mission.items.length}</small>
                </strong>
              </div>
              <div>
                <span>Working now</span>
                <strong>
                  {running}
                  <small> workers</small>
                </strong>
              </div>
              <div>
                <span>Plan reuses</span>
                <strong>
                  {mission.planReuses}
                  <small> executions</small>
                </strong>
              </div>
              <div>
                <span>Model usage</span>
                <strong>
                  {fmt(mission.usage.inputTokens + mission.usage.outputTokens)}
                  <small> tokens</small>
                </strong>
                <em>
                  {mission.usage.modelCalls} calls ·{" "}
                  {fmt(mission.usage.cachedInputTokens)} cached input
                </em>
              </div>
            </section>
            <div
              className="mc-progress"
              role="progressbar"
              aria-label="Sources captured"
              aria-valuenow={completed}
              aria-valuemin={0}
              aria-valuemax={mission.items.length}
            >
              <div
                style={{
                  width: `${(completed / mission.items.length) * 100}%`,
                }}
              />
            </div>
            <section className="mc-commandbar">
              <div className="mc-command-left">
                <button
                  className="mc-secondary"
                  disabled={activeStatus(mission) || busy}
                  onClick={() => setPlanOpen(true)}
                >
                  <FileText size={16} /> Review plan{" "}
                  <span>{mission.plan.fields.length} fields</span>
                </button>
                {mission.status === "running" && (
                  <button
                    className="mc-secondary"
                    onClick={() => action("pause")}
                    disabled={busy}
                  >
                    <Pause size={15} /> Pause
                  </button>
                )}
                {mission.status === "paused" && (
                  <button
                    className="mc-primary"
                    onClick={() => action("resume")}
                    disabled={busy}
                  >
                    <Play size={15} /> Resume
                  </button>
                )}
                {!activeStatus(mission) &&
                  mission.items.some((i) => i.status === "queued") && (
                    <button
                      className="mc-primary"
                      disabled={busy}
                      onClick={() =>
                        perform(async () => upsert(await api().run(mission.id)))
                      }
                    >
                      <Play size={15} /> Deploy workers
                    </button>
                  )}
                {!activeStatus(mission) && needsAttention > 0 && (
                  <button
                    className="mc-secondary"
                    disabled={busy}
                    onClick={() => action("retry")}
                  >
                    <RotateCcw size={15} /> Retry unfinished
                  </button>
                )}
                {activeStatus(mission) && (
                  <button className="mc-stop" onClick={() => action("cancel")}>
                    <Square size={13} /> Cancel
                  </button>
                )}
              </div>
              <div className="mc-export">
                <button
                  title="Export results as CSV"
                  onClick={() => exportMission("csv")}
                  disabled={busy}
                >
                  <ArrowDownToLine size={15} /> CSV
                </button>
                <button
                  title="Export results and evidence as JSON"
                  onClick={() => exportMission("json")}
                  disabled={busy}
                >
                  JSON
                </button>
              </div>
            </section>
            <div className={`mc-workarea ${item ? "with-inspector" : ""}`}>
              <section className="mc-task-section">
                <div className="mc-table-top">
                  <div className="mc-filters">
                    {[
                      ["all", "All sources"],
                      ["completed", "Captured"],
                      [
                        "attention",
                        `Needs attention${needsAttention ? ` (${needsAttention})` : ""}`,
                      ],
                    ].map(([value, label]) => (
                      <button
                        key={value}
                        className={filter === value ? "selected" : ""}
                        onClick={() => setFilter(value)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <span>{visible.length} sources</span>
                </div>
                <div className="mc-table-scroll">
                  <table className="mc-table">
                    <thead>
                      <tr>
                        <th>Source</th>
                        <th>Status</th>
                        <th>Result</th>
                        <th>Time</th>
                        <th>
                          <span className="mc-sr-only">Inspect</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {visible.map((i) => (
                        <tr
                          key={i.id}
                          className={itemId === i.id ? "selected" : ""}
                          onClick={() => setItemId(i.id)}
                          tabIndex={0}
                          aria-label={`Inspect ${i.title || i.url}`}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") setItemId(i.id);
                          }}
                        >
                          <td>
                            <div className="mc-source">
                              <span className="mc-source-icon">
                                <Globe2 size={16} />
                              </span>
                              <div>
                                <strong>{i.title || sourceName(i.url)}</strong>
                                <small>{i.url}</small>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className={`mc-status ${i.status}`}>
                              {statusLabel(
                                i.status === "completed"
                                  ? "captured"
                                  : i.status,
                              )}
                            </span>
                          </td>
                          <td className="mc-result-cell">
                            {i.error ||
                              (i.status === "completed"
                                ? Object.values(i.values)
                                    .filter(Boolean)
                                    .slice(1, 3)
                                    .join(" · ") ||
                                  `${i.evidence.length} facts captured`
                                : i.status === "queued"
                                  ? "Waiting for a worker"
                                  : "Reading this source…")}
                          </td>
                          <td className="mc-time">
                            {i.durationMs
                              ? `${(i.durationMs / 1000).toFixed(1)}s`
                              : "—"}
                          </td>
                          <td>
                            <ChevronRight size={15} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!visible.length && (
                    <p className="mc-empty">No sources in this view.</p>
                  )}
                </div>
              </section>
              {item && (
                <Inspector
                  item={item}
                  plan={mission.plan}
                  close={() => setItemId(undefined)}
                  open={() => perform(() => api().inspect(mission.id, item.id))}
                />
              )}
            </div>
            <section className="mc-bottom">
              <div className="mc-activity">
                <h2>Activity</h2>
                {mission.events
                  .slice(-5)
                  .reverse()
                  .map((event, index) => (
                    <p key={`${event.at}-${index}`}>
                      <time>{time(event.at)}</time>
                      <span>{event.message}</span>
                    </p>
                  ))}
              </div>
              <div className="mc-synthesis">
                <div>
                  <h2>Bring the findings together</h2>
                  <button
                    className="mc-text-button"
                    disabled={
                      busy ||
                      activeStatus(mission) ||
                      !completed ||
                      settings?.provider === "none"
                    }
                    onClick={() =>
                      perform(async () =>
                        upsert(await api().summarize(mission.id)),
                      )
                    }
                  >
                    {busy
                      ? "Working…"
                      : mission.summary
                        ? "Regenerate"
                        : "Synthesize with AI"}{" "}
                    <ArrowRight size={15} />
                  </button>
                </div>
                <p className={mission.summary ? "mc-summary" : ""}>
                  {mission.summary ||
                    (settings?.provider === "none"
                      ? "Connect AI in Settings to turn captured facts into an answer to your goal. Your structured results and exports work without AI."
                      : "Synthesize completed sources into a goal-specific answer. This uses an additional model call and sends captured facts to your chosen provider.")}
                </p>
              </div>
            </section>
          </>
        )}
        <footer className="mc-footer">
          <span>Tabinet Lab · Shared methods. Independent results.</span>
          <span>
            <CircleHelp size={13} /> Captured facts are source evidence, not a
            guarantee of factual accuracy.
          </span>
        </footer>
      </main>
      {creating && (
        <Composer
          close={() => setCreating(false)}
          create={(input) =>
            perform(async () => {
              const m = await api().create(input);
              upsert(m);
              choose(m.id);
              setCreating(false);
              setPlanOpen(true);
            })
          }
          busy={busy}
        />
      )}
      {planOpen && mission && (
        <PlanEditor
          cancel={() => action("cancel")}
          mission={mission}
          close={() => setPlanOpen(false)}
          busy={busy}
          provider={settings?.provider || "none"}
          save={(plan) =>
            perform(async () => {
              upsert(await api().updatePlan(mission.id, plan));
              setPlanOpen(false);
            })
          }
          learn={() =>
            perform(async () => {
              upsert(await api().plan(mission.id));
            })
          }
        />
      )}
      {settingsOpen && settings && (
        <SettingsDialog
          settings={settings}
          close={() => setSettingsOpen(false)}
          busy={busy}
          save={(value) =>
            perform(async () => {
              setSettings(await api().saveSettings(value));
              setSettingsOpen(false);
            }, "Settings saved.")
          }
        />
      )}
      {busy && (
        <div className="mc-busy" role="status">
          Working…
        </div>
      )}
    </div>
  );
}

function sourceName(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === "tabinet-example:"
      ? `Example product ${u.pathname.split("/").pop()}`
      : u.hostname;
  } catch {
    return url;
  }
}
function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const element = document.querySelector<HTMLElement>(".mc-dialog");
    const focusable = () => [
      ...(element?.querySelectorAll<HTMLElement>(
        'button:not([disabled]),input,textarea,select,[tabindex="0"]',
      ) ?? []),
    ];
    focusable()[0]?.focus();
    const keydown = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "Tab") {
        const nodes = focusable();
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("keydown", keydown);
      previous?.focus();
    };
  }, []);
  return (
    <div
      className="mc-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section
        className={`mc-dialog ${wide ? "wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header>
          <h2>{title}</h2>
          <button
            className="mc-icon-button"
            onClick={close}
            aria-label="Close dialog"
          >
            <X size={20} />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
function Composer({
  close,
  create,
  busy,
}: {
  close: () => void;
  create: (input: { goal: string; urls: string[]; tabIds: number[] }) => void;
  busy: boolean;
}) {
  const [goal, setGoal] = useState("");
  const [urls, setUrls] = useState("");
  const [tabs, setTabs] = useState<TabInfo[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    void api()
      .tabs()
      .then(setTabs)
      .catch((e) => setError(String(e)));
  }, []);
  const lines = urls
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  return (
    <Modal title="Give Tabinet a goal" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          create({ goal, urls: lines, tabIds: selected });
        }}
      >
        <p className="mc-dialog-intro">
          Describe the outcome, then add the sources. You’ll review one shared
          plan before workers begin.
        </p>
        <label>
          What should we find out?
          <textarea
            autoFocus
            rows={3}
            required
            minLength={8}
            maxLength={6000}
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder="Compare these products. Capture price, availability, weight, and the evidence for each."
          />
        </label>
        <label>
          Source URLs <span>One per line · up to 1,000</span>
          <textarea
            rows={6}
            value={urls}
            onChange={(e) => setUrls(e.target.value)}
            placeholder={
              "https://example.com/product-one\nhttps://example.com/product-two"
            }
          />
        </label>
        {!!tabs.length && (
          <fieldset className="mc-tabs-picker">
            <legend>Or use open Tabinet tabs</legend>
            {tabs.map((t) => (
              <label key={t.id}>
                <input
                  type="checkbox"
                  checked={selected.includes(t.id)}
                  onChange={(e) =>
                    setSelected((ids) =>
                      e.target.checked
                        ? [...ids, t.id]
                        : ids.filter((id) => id !== t.id),
                    )
                  }
                />
                <span>
                  {t.title || t.url}
                  <small>{t.url}</small>
                </span>
              </label>
            ))}
          </fieldset>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="mc-dialog-note">
          Research and extraction only. Existing-tab tasks share that tab’s
          sign-in session; page content may be sent to your selected AI when
          learning or repairing a plan.
        </div>
        <footer>
          <span>{lines.length + selected.length} sources</span>
          <button
            className="mc-primary"
            disabled={
              busy ||
              goal.trim().length < 8 ||
              (!lines.length && !selected.length)
            }
            type="submit"
          >
            Create mission <ArrowRight size={16} />
          </button>
        </footer>
      </form>
    </Modal>
  );
}
function PlanEditor({
  mission,
  close,
  busy,
  provider,
  save,
  learn,
  cancel,
}: {
  cancel: () => void;
  mission: Mission;
  close: () => void;
  busy: boolean;
  provider: string;
  save: (plan: Plan) => void;
  learn: () => void;
}) {
  const [plan, setPlan] = useState<Plan>(structuredClone(mission.plan));
  useEffect(() => setPlan(structuredClone(mission.plan)), [mission.plan]);
  const edit = (index: number, key: string, value: unknown) =>
    setPlan((p) => ({
      ...p,
      fields: p.fields.map((f, i) =>
        i === index ? { ...f, [key]: value } : f,
      ),
    }));
  return (
    <Modal title="Review the shared plan" close={close} wide>
      <div className="mc-plan-intro">
        <p>{mission.goal}</p>
        {mission.status === "planning" && (
          <button className="mc-stop" onClick={cancel}>
            <Square size={13} /> Cancel learning
          </button>
        )}
        <button
          className="mc-secondary"
          disabled={busy || activeStatus(mission) || provider === "none"}
          onClick={learn}
        >
          {mission.status === "planning"
            ? "Leader is learning…"
            : "Learn plan with AI"}
        </button>
      </div>
      <p className="mc-dialog-note">
        {provider === "none"
          ? "You are using the manual capture plan. Connect AI in Settings to learn selectors from a source."
          : "AI observes the first source and proposes a shared extraction method. Review its completion conditions."}
      </p>
      <label>
        Plan name
        <input
          value={plan.title}
          maxLength={160}
          onChange={(e) => setPlan({ ...plan, title: e.target.value })}
        />
      </label>
      <label>
        Method
        <textarea
          rows={2}
          value={plan.explanation}
          onChange={(e) => setPlan({ ...plan, explanation: e.target.value })}
        />
      </label>
      <div className="mc-plan-fields">
        <div className="mc-field-header">
          <span>Field</span>
          <span>CSS selector</span>
          <span>Attribute</span>
          <span>Required</span>
          <span />
        </div>
        {plan.fields.map((f, i) => (
          <div className="mc-field-row" key={i}>
            <div>
              <input
                aria-label={`Field ${i + 1} label`}
                value={f.label}
                onChange={(e) => edit(i, "label", e.target.value)}
              />
              <input
                className="mc-key-input"
                aria-label={`Field ${i + 1} key`}
                value={f.key}
                onChange={(e) => edit(i, "key", e.target.value)}
              />
            </div>
            <textarea
              rows={2}
              aria-label={`${f.label} selector`}
              value={f.selector}
              onChange={(e) => edit(i, "selector", e.target.value)}
            />
            <input
              aria-label={`${f.label} attribute`}
              value={f.attribute}
              placeholder="text"
              onChange={(e) => edit(i, "attribute", e.target.value)}
            />
            <input
              type="checkbox"
              aria-label={`${f.label} required`}
              checked={f.required}
              onChange={(e) => edit(i, "required", e.target.checked)}
            />
            <button
              className="mc-icon-button"
              aria-label={`Remove ${f.label}`}
              disabled={plan.fields.length <= 1}
              onClick={() =>
                setPlan((p) => ({
                  ...p,
                  fields: p.fields.filter((_, index) => index !== i),
                }))
              }
            >
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
      <button
        className="mc-text-button"
        disabled={plan.fields.length >= 12}
        onClick={() =>
          setPlan((p) => ({
            ...p,
            fields: [
              ...p.fields,
              {
                key: `field_${Date.now().toString(36)}`,
                label: "New field",
                selector: "h2",
                attribute: "",
                required: true,
              },
            ],
          }))
        }
      >
        <Plus size={15} /> Add field
      </button>
      <footer>
        <span>Required fields must be present on every completed task.</span>
        <button
          className="mc-primary"
          disabled={busy || activeStatus(mission)}
          onClick={() => save(plan)}
        >
          <Check size={16} /> Save plan
        </button>
      </footer>
    </Modal>
  );
}
function Inspector({
  item,
  plan,
  close,
  open,
}: {
  item: Item;
  plan: Plan;
  close: () => void;
  open: () => void;
}) {
  return (
    <aside className="mc-inspector">
      <header>
        <h2>Source evidence</h2>
        <button
          className="mc-icon-button"
          onClick={close}
          aria-label="Close source evidence"
        >
          <X size={17} />
        </button>
      </header>
      <h3>{item.title || sourceName(item.url)}</h3>
      <p className="mc-source-url">{item.url}</p>
      <button className="mc-secondary" onClick={open}>
        Inspect source <ArrowUpRight size={15} />
      </button>
      {item.error && <p className="mc-item-error">{item.error}</p>}
      <dl>
        {plan.fields.map((f) => {
          const evidence = item.evidence.find((e) => e.field === f.key);
          return (
            <div key={f.key}>
              <dt>
                {f.label}
                {f.required && <span>Required</span>}
              </dt>
              <dd>{item.values[f.key] || "Not captured"}</dd>
              {evidence && (
                <small>
                  Captured {time(evidence.capturedAt)} · {evidence.selector}
                </small>
              )}
            </div>
          );
        })}
      </dl>
      <p className="mc-small">
        Evidence is a snapshot from this run. Opening the source shows its
        current page, which may have changed.
      </p>
    </aside>
  );
}
function SettingsDialog({
  settings,
  close,
  busy,
  save,
}: {
  settings: Settings;
  close: () => void;
  busy: boolean;
  save: (
    value: Omit<Settings, "hasApiKey" | "codexAvailable"> & { apiKey?: string },
  ) => void;
}) {
  const [value, setValue] = useState({ ...settings });
  const [key, setKey] = useState("");
  const [removeKey, setRemoveKey] = useState(false);
  const hasKey =
    settings.hasApiKey &&
    settings.provider === value.provider &&
    (value.provider !== "compatible" || value.baseUrl === settings.baseUrl);
  return (
    <Modal title="Your execution environment" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save({ ...value, ...(key || removeKey ? { apiKey: key } : {}) });
        }}
      >
        <p className="mc-dialog-intro">
          Choose the intelligence. Tabinet manages the browsers and keeps the
          evidence on this computer.
        </p>
        <label>
          AI connection
          <select
            value={value.provider}
            onChange={(e) =>
              setValue({
                ...value,
                provider: e.target.value as Settings["provider"],
              })
            }
          >
            <option value="none">Manual capture · no AI required</option>
            <option value="codex">Existing Codex CLI · your own sign-in</option>
            <option value="openai">OpenAI API</option>
            <option value="anthropic">Anthropic API</option>
            <option value="compatible">
              OpenAI-compatible API / local model
            </option>
          </select>
        </label>
        {value.provider === "codex" ? (
          <p className="mc-dialog-note">
            {settings.codexAvailable
              ? "Codex executable detected. Uses the official CLI’s own credentials and usage limits."
              : "Codex executable not detected. Install the official Codex CLI, add it to PATH, sign in, then restart Tabinet."}{" "}
            Your subscription does not imply unlimited usage.
          </p>
        ) : (
          value.provider !== "none" && (
            <>
              {value.provider === "compatible" && (
                <label>
                  API base URL
                  <input
                    type="url"
                    value={value.baseUrl}
                    onChange={(e) =>
                      setValue({ ...value, baseUrl: e.target.value })
                    }
                    placeholder="http://localhost:1234/v1"
                    required
                  />
                </label>
              )}
              <label>
                Model identifier
                <input
                  value={value.model}
                  onChange={(e) =>
                    setValue({ ...value, model: e.target.value })
                  }
                  placeholder="Enter a model available to your account"
                  required
                />
              </label>
              <label>
                API key{" "}
                <span>
                  {hasKey ? "Encrypted key saved" : "Stored with OS encryption"}
                </span>
                <input
                  type="password"
                  autoComplete="off"
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  placeholder={
                    hasKey
                      ? "Leave empty to keep your saved key"
                      : "Your API key"
                  }
                />
              </label>
              {hasKey && (
                <label className="mc-checkbox">
                  <input
                    type="checkbox"
                    checked={removeKey}
                    onChange={(e) => setRemoveKey(e.target.checked)}
                  />{" "}
                  Remove saved API key
                </label>
              )}
            </>
          )
        )}
        <div className="mc-setting-pair">
          <label>
            Concurrent workers
            <select
              value={value.concurrency}
              onChange={(e) =>
                setValue({ ...value, concurrency: Number(e.target.value) })
              }
            >
              {[1, 2, 4, 8, 12, 16].map((n) => (
                <option key={n} value={n}>
                  {n} workers
                </option>
              ))}
            </select>
          </label>
          <label>
            Page timeout
            <select
              value={value.timeoutSeconds}
              onChange={(e) =>
                setValue({ ...value, timeoutSeconds: Number(e.target.value) })
              }
            >
              {[15, 35, 60, 120].map((n) => (
                <option key={n} value={n}>
                  {n} seconds
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="mc-checkbox">
          <input
            type="checkbox"
            checked={value.autoRepair}
            onChange={(e) =>
              setValue({ ...value, autoRepair: e.target.checked })
            }
          />{" "}
          Let AI repair unmatched page structures
        </label>
        <p className="mc-dialog-note">
          Learning, repair, and synthesis send page observations to your
          selected provider and consume its usage. A repair is shared only with
          matching page structures. No estimated savings are presented as
          measured costs.
        </p>
        <footer>
          <span>Applies to newly started operations.</span>
          <button className="mc-primary" disabled={busy} type="submit">
            Save settings <Check size={16} />
          </button>
        </footer>
      </form>
    </Modal>
  );
}
