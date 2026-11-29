import { isBot, seedFleet, type FleetState } from "./fleet";

export const FLEET_STORAGE_KEY = "bot-fleet-v1";

function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadFleet(storage: Storage | null = browserStorage()): FleetState {
  if (!storage) {
    return { bots: seedFleet() };
  }
  const raw = storage.getItem(FLEET_STORAGE_KEY);
  if (!raw) {
    return { bots: seedFleet() };
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || !("bots" in parsed)) {
      return { bots: seedFleet() };
    }
    const bots = (parsed as { bots: unknown }).bots;
    if (!Array.isArray(bots)) {
      return { bots: seedFleet() };
    }
    const valid = bots.filter(isBot);
    if (bots.length > 0 && valid.length === 0) {
      return { bots: seedFleet() };
    }
    return { bots: valid };
  } catch {
    return { bots: seedFleet() };
  }
}

export function saveFleet(
  state: FleetState,
  storage: Storage | null = browserStorage(),
): void {
  storage?.setItem(FLEET_STORAGE_KEY, JSON.stringify(state));
}
