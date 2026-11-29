export const BOT_STATUSES = ["idle", "running", "paused", "error"] as const;

export type BotStatus = (typeof BOT_STATUSES)[number];

export type Bot = {
  id: string;
  name: string;
  role: string;
  status: BotStatus;
  task: string;
  heartbeatAt: string;
};

export type FleetState = {
  bots: Bot[];
};

export type FleetAction =
  | { type: "add"; bot: Bot }
  | { type: "start"; id: string; now: string }
  | { type: "pause"; id: string; now: string }
  | { type: "assign"; id: string; task: string; now: string }
  | { type: "remove"; id: string }
  | { type: "reset"; now: string };

export type StatusFilter = BotStatus | "all";

const STATUS_LABELS: Record<BotStatus, string> = {
  idle: "Idle",
  running: "Running",
  paused: "Paused",
  error: "Error",
};

export function statusLabel(status: BotStatus): string {
  return STATUS_LABELS[status];
}

export function isBot(value: unknown): value is Bot {
  if (!value || typeof value !== "object") {
    return false;
  }
  const bot = value as Record<string, unknown>;
  return (
    typeof bot.id === "string" &&
    typeof bot.name === "string" &&
    typeof bot.role === "string" &&
    typeof bot.task === "string" &&
    typeof bot.heartbeatAt === "string" &&
    typeof bot.status === "string" &&
    BOT_STATUSES.includes(bot.status as BotStatus)
  );
}

export function seedFleet(now = new Date()): Bot[] {
  const at = (minutesAgo: number) =>
    new Date(now.getTime() - minutesAgo * 60_000).toISOString();

  return [
    {
      id: "sample-fcn",
      name: "FourCastNet",
      role: "Forecast",
      status: "running",
      task: "10-step deterministic run",
      heartbeatAt: at(1),
    },
    {
      id: "sample-gfs",
      name: "GFS Fetch",
      role: "Data",
      status: "idle",
      task: "Wait for the next cycle",
      heartbeatAt: at(12),
    },
    {
      id: "sample-score",
      name: "Scorecard",
      role: "Eval",
      status: "paused",
      task: "2025 campaign replay",
      heartbeatAt: at(90),
    },
    {
      id: "sample-serve",
      name: "Serve worker",
      role: "Inference",
      status: "error",
      task: "Redis connection lost",
      heartbeatAt: at(240),
    },
  ];
}

export function createBot(
  input: { name: string; role: string; task?: string },
  now = new Date(),
): Bot {
  return {
    id: crypto.randomUUID(),
    name: input.name.trim(),
    role: input.role.trim(),
    task: (input.task ?? "").trim(),
    status: "idle",
    heartbeatAt: now.toISOString(),
  };
}

function updateBot(
  bots: Bot[],
  id: string,
  now: string,
  patch: Partial<Bot>,
): Bot[] {
  return bots.map((bot) =>
    bot.id === id ? { ...bot, ...patch, heartbeatAt: now } : bot,
  );
}

export function reduceFleet(state: FleetState, action: FleetAction): FleetState {
  switch (action.type) {
    case "add":
      return { bots: [action.bot, ...state.bots] };
    case "start":
      return {
        bots: state.bots.map((bot) =>
          bot.id === action.id && bot.status !== "running"
            ? { ...bot, status: "running", heartbeatAt: action.now }
            : bot,
        ),
      };
    case "pause":
      return {
        bots: state.bots.map((bot) =>
          bot.id === action.id && bot.status === "running"
            ? { ...bot, status: "paused", heartbeatAt: action.now }
            : bot,
        ),
      };
    case "assign":
      return {
        bots: updateBot(state.bots, action.id, action.now, {
          task: action.task.trim(),
        }),
      };
    case "remove":
      return { bots: state.bots.filter((bot) => bot.id !== action.id) };
    case "reset":
      return { bots: seedFleet(new Date(action.now)) };
    default:
      return state;
  }
}

export function countByStatus(bots: Bot[]): Record<BotStatus, number> {
  const counts: Record<BotStatus, number> = {
    idle: 0,
    running: 0,
    paused: 0,
    error: 0,
  };
  for (const bot of bots) {
    counts[bot.status] += 1;
  }
  return counts;
}

export function visibleBots(
  bots: Bot[],
  filter: StatusFilter,
  query: string,
): Bot[] {
  const needle = query.trim().toLowerCase();
  return bots.filter((bot) => {
    if (filter !== "all" && bot.status !== filter) {
      return false;
    }
    if (!needle) {
      return true;
    }
    return [bot.name, bot.role, bot.task].some((field) =>
      field.toLowerCase().includes(needle),
    );
  });
}

export function formatHeartbeat(iso: string, now = Date.now()): string {
  const then = Date.parse(iso);
  if (Number.isNaN(then)) {
    return "unknown";
  }
  const seconds = Math.max(0, Math.round((now - then) / 1000));
  if (seconds < 10) {
    return "just now";
  }
  if (seconds < 60) {
    return `${seconds}s ago`;
  }
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) {
    return `${minutes}m ago`;
  }
  const hours = Math.round(minutes / 60);
  if (hours < 48) {
    return `${hours}h ago`;
  }
  return `${Math.round(hours / 24)}d ago`;
}
