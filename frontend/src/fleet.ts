export const WORKER_STATUSES = ["idle", "running", "paused", "error"] as const;

export type WorkerStatus = (typeof WORKER_STATUSES)[number];

export type WorkerKind = "gpu" | "cpu";

export type Worker = {
  id: string;
  name: string;
  kind: WorkerKind;
  role: string;
  status: WorkerStatus;
  task: string;
  heartbeatAt: string;
  stale: boolean;
  jobId: string | null;
};

export type FleetCounts = Record<WorkerStatus | "stale", number>;

export type FleetState = {
  workers: Worker[];
  counts: FleetCounts;
};

export type StatusFilter = WorkerStatus | "stale" | "all";

export const WORKER_ROLES: ReadonlyArray<readonly [string, string]> = [
  ["inference", "Inference"],
  ["result_zip", "Result zip"],
  ["object_storage", "Object storage"],
  ["geocatalog_ingestion", "Geocatalog"],
  ["finalize_metadata", "Finalize"],
];

const STATUS_LABELS: Record<WorkerStatus | "stale", string> = {
  idle: "Idle",
  running: "Running",
  paused: "Paused",
  error: "Error",
  stale: "Stale",
};

export function statusLabel(status: WorkerStatus | "stale"): string {
  return STATUS_LABELS[status];
}

export function roleLabel(role: string): string {
  const match = WORKER_ROLES.find(([value]) => value === role);
  return match ? match[1] : role;
}

export function kindLabel(kind: WorkerKind): string {
  return kind === "gpu" ? "GPU" : "CPU";
}

export function visibleWorkers(
  workers: Worker[],
  filter: StatusFilter,
  query: string,
): Worker[] {
  const needle = query.trim().toLowerCase();
  return workers.filter((worker) => {
    if (filter === "stale" && !worker.stale) {
      return false;
    }
    if (filter !== "all" && filter !== "stale" && worker.status !== filter) {
      return false;
    }
    if (!needle) {
      return true;
    }
    return [worker.name, worker.role, worker.task, worker.kind, worker.jobId ?? ""].some(
      (field) => field.toLowerCase().includes(needle),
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
