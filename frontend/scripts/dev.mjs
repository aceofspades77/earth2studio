import { spawn } from "node:child_process";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const python = path.join(frontendRoot, ".venv", "bin", "python");
const port = process.env.FLEET_PORT || "8010";
const children = [];

function shutdown(code = 0) {
  for (const child of children) {
    child.kill("SIGTERM");
  }
  process.exit(code);
}

function waitForFleet(url, timeoutMs) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      const request = http.get(url, (response) => {
        response.resume();
        if (response.statusCode && response.statusCode < 500) {
          resolve();
          return;
        }
        retry();
      });
      request.on("error", retry);
    };
    const retry = () => {
      if (Date.now() - started > timeoutMs) {
        reject(new Error(`Timed out waiting for ${url}`));
        return;
      }
      setTimeout(tick, 200);
    };
    tick();
  });
}

const api = spawn(python, [path.join(frontendRoot, "scripts", "run_fleet_api.py")], {
  stdio: "inherit",
  env: { ...process.env, FLEET_PORT: port },
});
children.push(api);
api.on("error", (error) => {
  console.error(error.message);
  console.error("From the repo root run: npm run fleet:install");
  shutdown(1);
});
api.on("exit", (code) => {
  if (code) {
    console.error(
      "Fleet API stopped. From the repo root run: npm run fleet:install",
    );
    shutdown(code ?? 1);
  }
});

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

try {
  await waitForFleet(`http://127.0.0.1:${port}/v1/fleet`, 30_000);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  shutdown(1);
}

const vite = spawn("npx", ["vite"], {
  cwd: frontendRoot,
  stdio: "inherit",
});
children.push(vite);
vite.on("exit", (code) => shutdown(code ?? 0));
