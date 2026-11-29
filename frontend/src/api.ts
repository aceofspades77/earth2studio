import type { FleetState } from "./fleet";

async function readError(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (body && typeof body === "object" && "detail" in body) {
      const detail = (body as { detail: unknown }).detail;
      if (typeof detail === "string") {
        return detail;
      }
    }
  } catch {
    // The body was not JSON.
  }
  return "The fleet request failed.";
}

export async function loadFleet(): Promise<FleetState> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const response = await fetch("/v1/fleet");
      if (!response.ok) {
        throw new Error(await readError(response));
      }
      return (await response.json()) as FleetState;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error("Could not load the fleet.");
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
  throw lastError ?? new Error("Could not load the fleet.");
}

export async function mutateFleet(path: string, init?: RequestInit): Promise<FleetState> {
  const response = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  return (await response.json()) as FleetState;
}
