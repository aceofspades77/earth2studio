import { useEffect, useRef, useState, type FormEvent } from "react";
import { loadFleet, mutateFleet } from "./api";
import {
  WORKER_ROLES,
  WORKER_STATUSES,
  statusLabel,
  visibleWorkers,
  type FleetState,
  type StatusFilter,
  type WorkerKind,
} from "./fleet";
import { WorkerCard } from "./BotCard";

const FILTERS: StatusFilter[] = ["all", ...WORKER_STATUSES, "stale"];

type Draft = {
  name: string;
  kind: WorkerKind;
  role: string;
  task: string;
};

const EMPTY_DRAFT: Draft = {
  name: "",
  kind: "gpu",
  role: "inference",
  task: "",
};

export function App() {
  const [fleet, setFleet] = useState<FleetState | null>(null);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [formError, setFormError] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let cancelled = false;
    loadFleet()
      .then((next) => {
        if (!cancelled) {
          setFleet(next);
          setLoadError("");
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : "Could not load the fleet.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function refreshAfter(path: string, init?: RequestInit) {
    try {
      setFleet(await mutateFleet(path, init));
      setActionError("");
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "The fleet request failed.");
    }
  }

  function openAdd() {
    setDraft(EMPTY_DRAFT);
    setFormError("");
    dialogRef.current?.showModal();
  }

  function closeAdd() {
    dialogRef.current?.close();
  }

  function submitWorker(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.name.trim() || !draft.role.trim()) {
      setFormError("Name and role are required.");
      return;
    }
    void refreshAfter("/v1/fleet/workers", {
      method: "POST",
      body: JSON.stringify(draft),
    }).then(closeAdd);
  }

  const workers = fleet?.workers ?? [];
  const shown = visibleWorkers(workers, filter, query);
  const summary: Array<Exclude<StatusFilter, "all">> = [...WORKER_STATUSES, "stale"];

  return (
    <main className="shell">
      <header className="top">
        <div>
          <p className="eyebrow">Earth2Studio</p>
          <h1>Worker fleet</h1>
          <p className="lede">
            Register GPU and CPU workers, record heartbeats, and assign jobs on
            the inference fleet.
          </p>
        </div>
        <div className="top-actions">
          <p className="total">{fleet ? `${workers.length} workers` : "Loading"}</p>
          <button type="button" className="primary" onClick={openAdd} disabled={!fleet}>
            Add worker
          </button>
        </div>
      </header>

      {loadError ? (
        <p className="form-error" role="alert">
          {loadError}
        </p>
      ) : null}
      {actionError ? (
        <p className="form-error" role="alert">
          {actionError}
        </p>
      ) : null}

      <section className="stats" aria-label="Fleet summary">
        {summary.map((status) => (
          <div key={status} role="group" aria-label={statusLabel(status)}>
            <span>{statusLabel(status)}</span>
            <strong>{fleet ? fleet.counts[status] : "–"}</strong>
          </div>
        ))}
      </section>

      <div className="toolbar">
        <label className="search">
          Search workers
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Name, role, or job"
          />
        </label>
        <div className="filters" role="group" aria-label="Filter by status">
          {FILTERS.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={filter === item}
              onClick={() => setFilter(item)}
            >
              {item === "all" ? "All" : statusLabel(item)}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="ghost"
          onClick={() => void refreshAfter("/v1/fleet/reset", { method: "POST" })}
        >
          Reset sample fleet
        </button>
      </div>

      {!fleet ? (
        <p className="empty" role="status">
          Loading the fleet…
        </p>
      ) : workers.length === 0 ? (
        <p className="empty" role="status">
          The fleet is empty.
        </p>
      ) : shown.length === 0 ? (
        <p className="empty" role="status">
          No workers match this view.
        </p>
      ) : (
        <section className="grid" aria-label="Workers">
          {shown.map((worker) => (
            <WorkerCard
              key={worker.id}
              worker={worker}
              onStart={() => void refreshAfter(`/v1/fleet/workers/${worker.id}/start`, { method: "POST" })}
              onPause={() => void refreshAfter(`/v1/fleet/workers/${worker.id}/pause`, { method: "POST" })}
              onPing={() =>
                void refreshAfter(`/v1/fleet/workers/${worker.id}/heartbeat`, { method: "POST" })
              }
              onAssign={(task) =>
                void refreshAfter(`/v1/fleet/workers/${worker.id}/assign`, {
                  method: "POST",
                  body: JSON.stringify({ task }),
                })
              }
              onRemove={() =>
                void refreshAfter(`/v1/fleet/workers/${worker.id}`, { method: "DELETE" })
              }
            />
          ))}
        </section>
      )}

      <dialog ref={dialogRef} aria-labelledby="add-worker-title">
        <form onSubmit={submitWorker}>
          <h2 id="add-worker-title">New worker</h2>
          <label>
            Name
            <input
              value={draft.name}
              onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
              aria-invalid={Boolean(formError)}
            />
          </label>
          <label>
            Kind
            <select
              value={draft.kind}
              onChange={(event) =>
                setDraft((current) => ({ ...current, kind: event.target.value as WorkerKind }))
              }
            >
              <option value="gpu">GPU</option>
              <option value="cpu">CPU</option>
            </select>
          </label>
          <label>
            Role
            <select
              value={draft.role}
              onChange={(event) => setDraft((current) => ({ ...current, role: event.target.value }))}
            >
              {WORKER_ROLES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Task
            <input
              value={draft.task}
              onChange={(event) => setDraft((current) => ({ ...current, task: event.target.value }))}
            />
          </label>
          {formError ? (
            <p className="form-error" role="alert">
              {formError}
            </p>
          ) : null}
          <div className="dialog-actions">
            <button type="submit" className="primary">
              Create worker
            </button>
            <button type="button" onClick={closeAdd}>
              Cancel
            </button>
          </div>
        </form>
      </dialog>
    </main>
  );
}
