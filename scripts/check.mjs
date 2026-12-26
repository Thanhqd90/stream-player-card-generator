// Quality gate: lint, unit tests and production build (which typechecks), run
// side by side. Usage: npm run check
// Lint may not get worse than LINT_BASELINE. Lower it whenever errors are fixed.
import { spawn } from "node:child_process";

const LINT_BASELINE = 17;

const run = (args) =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, args);
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("close", (code) => resolve({ code, out, err }));
  });

const [lint, test, build] = await Promise.all([
  run(["node_modules/eslint/bin/eslint.js", "-f", "json"]),
  run(["node_modules/vitest/vitest.mjs", "run", "--passWithNoTests"]),
  run(["node_modules/next/dist/bin/next", "build"]),
]);

const failures = [];
const tail = (r) => (r.out + r.err).split("\n").slice(-40).join("\n");

try {
  const files = JSON.parse(lint.out);
  const errors = files.flatMap((f) =>
    f.messages
      .filter((m) => m.severity === 2)
      .map((m) => `${f.filePath}:${m.line} ${m.ruleId}`),
  );
  console.log(`lint: ${errors.length} errors (baseline ${LINT_BASELINE})`);
  if (errors.length > LINT_BASELINE) {
    failures.push("lint");
    console.log(errors.join("\n"));
  }
} catch {
  failures.push("lint");
  console.log(`lint crashed:\n${tail(lint)}`);
}

for (const [name, result] of [
  ["tests", test],
  ["build", build],
]) {
  console.log(`${name}: ${result.code === 0 ? "ok" : "FAILED"}`);
  if (result.code !== 0) {
    failures.push(name);
    console.log(tail(result));
  }
}

console.log(failures.length ? `CHECK FAILED: ${failures.join(", ")}` : "CHECK PASSED");
process.exit(failures.length ? 1 : 0);
