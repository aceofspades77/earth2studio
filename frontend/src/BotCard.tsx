import { useState } from "react";
import { formatHeartbeat, kindLabel, roleLabel, statusLabel, type Worker } from "./fleet";

type WorkerCardProps = {
  worker: Worker;
  onStart: () => void;
  onPause: () => void;
  onPing: () => void;
  onAssign: (task: string) => void;
  onRemove: () => void;
};

export function WorkerCard({
  worker,
  onStart,
  onPause,
  onPing,
  onAssign,
  onRemove,
}: WorkerCardProps) {
  const [assigning, setAssigning] = useState(false);
  const [draft, setDraft] = useState(worker.task);
  const startLabel = worker.status === "error" ? "Retry" : "Start";
  const shownStatus = worker.stale ? "stale" : worker.status;

  return (
    <article className="card" aria-label={worker.name}>
      <header className="card-head">
        <div>
          <h2>{worker.name}</h2>
          <p className="role">
            {roleLabel(worker.role)} · {kindLabel(worker.kind)}
          </p>
        </div>
        <p className="status" data-status={shownStatus}>
          {statusLabel(shownStatus)}
        </p>
      </header>
      <p className="task">{worker.task || "No job assigned"}</p>
      <p className="meta">Last heartbeat {formatHeartbeat(worker.heartbeatAt)}</p>
      {worker.jobId ? <p className="meta">Job {worker.jobId}</p> : null}
      {assigning ? (
        <form
          className="assign"
          onSubmit={(event) => {
            event.preventDefault();
            onAssign(draft);
            setAssigning(false);
          }}
        >
          <label>
            Task
            <input value={draft} onChange={(event) => setDraft(event.target.value)} />
          </label>
          <div className="actions">
            <button type="submit">Save task</button>
            <button
              type="button"
              onClick={() => {
                setDraft(worker.task);
                setAssigning(false);
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="actions">
          <button type="button" onClick={onStart} disabled={worker.status === "running"}>
            {startLabel}
          </button>
          <button type="button" onClick={onPause} disabled={worker.status !== "running"}>
            Pause
          </button>
          <button type="button" onClick={onPing}>
            Ping
          </button>
          <button
            type="button"
            onClick={() => {
              setDraft(worker.task);
              setAssigning(true);
            }}
          >
            Assign job
          </button>
          <button type="button" className="danger" onClick={onRemove}>
            Remove
          </button>
        </div>
      )}
    </article>
  );
}
