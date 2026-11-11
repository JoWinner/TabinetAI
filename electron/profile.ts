import { app, protocol } from "electron";
import path from "node:path";

// This module must execute before any module constructs an electron-store instance.
app.setName("TabinetAI");
app.setPath(
  "userData",
  process.env.TABINET_PROFILE ||
    path.join(
      app.getPath("appData"),
      app.isPackaged ? "TabinetAI" : "TabinetAI Development",
    ),
);
protocol.registerSchemesAsPrivileged([
  {
    scheme: "tabinet-example",
    privileges: { standard: true, secure: true, supportFetchAPI: true },
  },
]);
