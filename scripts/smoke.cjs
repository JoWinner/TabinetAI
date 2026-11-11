const { buildSync } = require("esbuild");
const { spawn } = require("node:child_process");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
buildSync({
  entryPoints: ["scripts/smoke.ts"],
  bundle: true,
  platform: "node",
  target: "node18",
  external: ["electron"],
  outfile: "dist-electron/smoke.cjs",
  logLevel: "warning",
});
const profile = mkdtempSync(path.join(tmpdir(), "tabinet-smoke-"));
const env = { ...process.env, TABINET_PROFILE: profile };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(require("electron"), ["dist-electron/smoke.cjs"], {
  env,
  stdio: "inherit",
  windowsHide: true,
});
child.on("exit", (code) => {
  rmSync(profile, {
    recursive: true,
    force: true,
    maxRetries: 3,
    retryDelay: 200,
  });
  process.exit(code ?? 1);
});
