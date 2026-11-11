import { app, protocol } from "electron";
import path from "node:path";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

// This module must execute before any module constructs an electron-store instance.
app.setName("Tabinet");
app.setPath(
  "userData",
  process.env.TABINET_PROFILE ||
    path.join(
      app.getPath("appData"),
      app.isPackaged ? "Tabinet Preview" : "Tabinet Development",
    ),
);
// Bring the owner's workspace into the preview once, without sharing a live
// Chromium profile or changing the installed browser's files.
if (app.isPackaged && !process.env.TABINET_PROFILE) {
  const destination = path.join(app.getPath('userData'), 'config.json');
  const original = path.join(app.getPath('appData'), 'tabinet', 'config.json');
  if (!existsSync(destination) && existsSync(original)) {
    try {
      const saved = JSON.parse(readFileSync(original, 'utf8'));
      const workspace = Object.fromEntries(['tabColumnBoards', 'taskColumns', 'tasks', 'history', 'customUserAgents'].filter(key => key in saved).map(key => [key, saved[key]]));
      mkdirSync(app.getPath('userData'), { recursive: true });
      writeFileSync(destination, JSON.stringify(workspace));
    } catch { console.warn('The original workspace could not be copied into this preview.'); }
  }
}
protocol.registerSchemesAsPrivileged([
  {
    scheme: "tabinet-example",
    privileges: { standard: true, secure: true, supportFetchAPI: true },
  },
]);
