import { useState } from "react";
import { formatHeartbeat, statusLabel, type Bot } from "./fleet";

type BotCardProps = {
  bot: Bot;
  onStart: () => void;
  onPause: () => void;
  onAssign: (task: string) => void;
  onRemove: () => void;
};

export function BotCard({
  bot,
  onStart,
  onPause,
  onAssign,
  onRemove,
}: BotCardProps) {
  const [assigning, setAssigning] = useState(false);
  const [draft, setDraft] = useState(bot.task);
  const startLabel = bot.status === "error" ? "Retry" : "Start";

  return (
    <article className="card" aria-label={bot.name}>
      <header className="card-head">
        <div>
          <h2>{bot.name}</h2>
          <p className="role">{bot.role}</p>
        </div>
        <p className="status" data-status={bot.status}>
          {statusLabel(bot.status)}
        </p>
      </header>
      <p className="task">{bot.task || "No task assigned"}</p>
      <p className="meta">Last check {formatHeartbeat(bot.heartbeatAt)}</p>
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
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
            />
          </label>
          <div className="actions">
            <button type="submit">Save task</button>
            <button
              type="button"
              onClick={() => {
                setDraft(bot.task);
                setAssigning(false);
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="actions">
          <button type="button" onClick={onStart} disabled={bot.status === "running"}>
            {startLabel}
          </button>
          <button type="button" onClick={onPause} disabled={bot.status !== "running"}>
            Pause
          </button>
          <button
            type="button"
            onClick={() => {
              setDraft(bot.task);
              setAssigning(true);
            }}
          >
            Assign task
          </button>
          <button type="button" className="danger" onClick={onRemove}>
            Remove
          </button>
        </div>
      )}
    </article>
  );
}
