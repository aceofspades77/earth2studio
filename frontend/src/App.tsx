import { useEffect, useRef, useState, type FormEvent } from "react";
import { BotCard } from "./BotCard";
import {
  BOT_STATUSES,
  countByStatus,
  createBot,
  reduceFleet,
  statusLabel,
  visibleBots,
  type FleetState,
  type StatusFilter,
} from "./fleet";
import { loadFleet, saveFleet } from "./storage";

const FILTERS: StatusFilter[] = ["all", ...BOT_STATUSES];

type Draft = {
  name: string;
  role: string;
  task: string;
};

const EMPTY_DRAFT: Draft = { name: "", role: "", task: "" };

export function App() {
  const [state, setState] = useState<FleetState>(() => loadFleet());
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [formError, setFormError] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    saveFleet(state);
  }, [state]);

  const counts = countByStatus(state.bots);
  const shown = visibleBots(state.bots, filter, query);

  function dispatch(action: Parameters<typeof reduceFleet>[1]) {
    setState((current) => reduceFleet(current, action));
  }

  function openAdd() {
    setDraft(EMPTY_DRAFT);
    setFormError("");
    dialogRef.current?.showModal();
  }

  function closeAdd() {
    dialogRef.current?.close();
  }

  function submitBot(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.name.trim() || !draft.role.trim()) {
      setFormError("Name and role are required.");
      return;
    }
    dispatch({ type: "add", bot: createBot(draft) });
    closeAdd();
  }

  return (
    <main className="shell">
      <header className="top">
        <div>
          <p className="eyebrow">Earth2Studio</p>
          <h1>Bot fleet</h1>
          <p className="lede">
            Start, pause, and assign the bots on this machine. The list stays
            in this browser.
          </p>
        </div>
        <div className="top-actions">
          <p className="total">{state.bots.length} bots</p>
          <button type="button" className="primary" onClick={openAdd}>
            Add bot
          </button>
        </div>
      </header>

      <section className="stats" aria-label="Fleet summary">
        {BOT_STATUSES.map((status) => (
          <div key={status} role="group" aria-label={statusLabel(status)}>
            <span>{statusLabel(status)}</span>
            <strong>{counts[status]}</strong>
          </div>
        ))}
      </section>

      <div className="toolbar">
        <label className="search">
          Search bots
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Name, role, or task"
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
          onClick={() => dispatch({ type: "reset", now: new Date().toISOString() })}
        >
          Reset sample fleet
        </button>
      </div>

      {state.bots.length === 0 ? (
        <p className="empty" role="status">
          The fleet is empty.
        </p>
      ) : shown.length === 0 ? (
        <p className="empty" role="status">
          No bots match this view.
        </p>
      ) : (
        <section className="grid" aria-label="Bots">
          {shown.map((bot) => (
            <BotCard
              key={bot.id}
              bot={bot}
              onStart={() =>
                dispatch({
                  type: "start",
                  id: bot.id,
                  now: new Date().toISOString(),
                })
              }
              onPause={() =>
                dispatch({
                  type: "pause",
                  id: bot.id,
                  now: new Date().toISOString(),
                })
              }
              onAssign={(task) =>
                dispatch({
                  type: "assign",
                  id: bot.id,
                  task,
                  now: new Date().toISOString(),
                })
              }
              onRemove={() => dispatch({ type: "remove", id: bot.id })}
            />
          ))}
        </section>
      )}

      <dialog ref={dialogRef} aria-labelledby="add-bot-title">
        <form onSubmit={submitBot}>
          <h2 id="add-bot-title">New bot</h2>
          <label>
            Name
            <input
              value={draft.name}
              onChange={(event) =>
                setDraft((current) => ({ ...current, name: event.target.value }))
              }
              aria-invalid={Boolean(formError)}
            />
          </label>
          <label>
            Role
            <input
              value={draft.role}
              onChange={(event) =>
                setDraft((current) => ({ ...current, role: event.target.value }))
              }
              aria-invalid={Boolean(formError)}
            />
          </label>
          <label>
            Task
            <input
              value={draft.task}
              onChange={(event) =>
                setDraft((current) => ({ ...current, task: event.target.value }))
              }
            />
          </label>
          {formError ? (
            <p className="form-error" role="alert">
              {formError}
            </p>
          ) : null}
          <div className="dialog-actions">
            <button type="submit" className="primary">
              Create bot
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
