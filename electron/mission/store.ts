import Store from "electron-store";
import { safeStorage } from "electron";
import type { Mission, Settings, Provider } from "../../src/mission/types";

const storage = new Store({ name: "missions-v1" });
export const defaults: Settings = {
  provider: "none",
  baseUrl: "https://api.openai.com/v1",
  model: "",
  concurrency: 4,
  masterConcurrency: 100,
  timeoutSeconds: 35,
  autoRepair: true,
  hasApiKey: false,
  codexAvailable: false,
};
function credentialId(
  settings: Pick<Settings, "provider" | "baseUrl">,
): string {
  return settings.provider === "compatible"
    ? `compatible:${settings.baseUrl.replace(/\/$/, "")}`
    : settings.provider;
}
export function readSettings(): Settings {
  const settings = {
    ...defaults,
    ...(storage.get("settings", {}) as Partial<Settings>),
  };
  const keys = storage.get("providerKeys", {}) as Record<string, string>;
  return { ...settings, hasApiKey: !!keys[credentialId(settings)] };
}
export function saveSettings(
  raw: Omit<Settings, "hasApiKey" | "codexAvailable"> & { apiKey?: string },
): Settings {
  const providers: Provider[] = [
    "none",
    "codex",
    "openai",
    "anthropic",
    "compatible",
  ];
  if (
    !raw ||
    !providers.includes(raw.provider) ||
    !Number.isInteger(raw.concurrency) ||
    raw.concurrency < 1 ||
    raw.concurrency > 16 ||
    (raw.masterConcurrency !== undefined && raw.masterConcurrency !== null && (!Number.isSafeInteger(raw.masterConcurrency) || raw.masterConcurrency < 1)) ||
    !Number.isFinite(raw.timeoutSeconds) ||
    raw.timeoutSeconds < 10 ||
    raw.timeoutSeconds > 120 ||
    typeof raw.autoRepair !== "boolean" ||
    typeof raw.model !== "string" ||
    raw.model.length > 120
  )
    throw new Error("Invalid AI or worker settings.");
  const base = new URL(raw.baseUrl || defaults.baseUrl);
  if (
    base.username ||
    base.password ||
    (base.protocol !== "https:" &&
      !(
        base.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname)
      ))
  )
    throw new Error("AI endpoints need HTTPS, or localhost for a local model.");
  const settings = {
    provider: raw.provider,
    baseUrl: base.href.replace(/\/$/, ""),
    model: raw.model.trim(),
    concurrency: raw.concurrency,
    masterConcurrency: raw.masterConcurrency === undefined ? (readSettings().masterConcurrency === undefined ? 100 : readSettings().masterConcurrency) : raw.masterConcurrency,
    timeoutSeconds: raw.timeoutSeconds,
    autoRepair: raw.autoRepair,
  };
  if (raw.apiKey !== undefined) {
    const keys = storage.get("providerKeys", {}) as Record<string, string>;
    const id = credentialId(settings);
    if (typeof raw.apiKey !== "string" || raw.apiKey.length > 2000)
      throw new Error("Invalid API key.");
    if (raw.apiKey.trim()) {
      if (!safeStorage.isEncryptionAvailable())
        throw new Error(
          "OS credential encryption is unavailable. API key was not saved.",
        );
      keys[id] = safeStorage
        .encryptString(raw.apiKey.trim())
        .toString("base64");
    } else delete keys[id];
    storage.set("providerKeys", keys);
  }
  storage.set("settings", settings);
  return readSettings();
}
export function readApiKey(settings: Settings): string {
  const encrypted = (storage.get("providerKeys", {}) as Record<string, string>)[
    credentialId(settings)
  ];
  return typeof encrypted === "string"
    ? safeStorage.decryptString(Buffer.from(encrypted, "base64"))
    : "";
}
export function loadMissions(): Mission[] {
  return (storage.get("missions", []) as Mission[]).map((m) => {
    if (["running", "paused", "planning", "summarizing"].includes(m.status)) {
      m.status = "interrupted";
      m.items = m.items.map((i) =>
        ["loading", "extracting", "repairing"].includes(i.status)
          ? { ...i, status: "queued" }
          : i,
      );
      m.events.push({
        at: new Date().toISOString(),
        message:
          "App restarted. Completed results retained; retry unfinished tasks to continue.",
      });
    }
    return m;
  });
}
export function persistMissions(missions: Mission[]): void {
  storage.set("missions", missions);
}
