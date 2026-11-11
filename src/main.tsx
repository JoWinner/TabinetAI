import React from "react";
import ReactDOM from "react-dom/client";
import { HashRouter, Route, Routes } from "react-router-dom";

import "./index.css";
import App from "./App.tsx";

import LicenseKeyEntry from "./components/license-key-entry.tsx";
import { LicenseKeyProvider } from "./components/license-key-provider.tsx";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/toaster";


function WorkspaceRoutes() {
  return <Routes>
    <Route path="/" element={<App />} />
    <Route path="/app" element={<App />} />
    <Route path="/license" Component={LicenseKeyEntry} />
  </Routes>;
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <HashRouter>
      <LicenseKeyProvider>
        <ThemeProvider defaultTheme="dark" storageKey="vite-ui-theme">
          <WorkspaceRoutes />
          <Toaster />
        </ThemeProvider>
      </LicenseKeyProvider>
    </HashRouter>
  </React.StrictMode>,
);

// Remove Preload scripts loading
postMessage({ payload: "removeLoading" }, "*");

// Use contextBridge
// window.ipcRenderer.on("main-process-message", (_event, message) => {
//   console.log(message);
// });
