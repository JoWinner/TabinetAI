export type Provider = "none" | "codex" | "openai" | "anthropic" | "compatible";
export interface Settings {
  provider: Provider;
  baseUrl: string;
  model: string;
  concurrency: number;
  masterConcurrency?: number | null;
  timeoutSeconds: number;
  autoRepair: boolean;
  hasApiKey: boolean;
  codexAvailable: boolean;
}
export interface Field {
  key: string;
  label: string;
  selector: string;
  attribute: string;
  required: boolean;
}
export interface Plan {
  title: string;
  explanation: string;
  fields: Field[];
}
export interface Usage {
  modelCalls: number;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
}
export interface Evidence {
  field: string;
  selector: string;
  value: string;
  url: string;
  capturedAt: string;
}
export type ItemStatus =
  | "queued"
  | "loading"
  | "extracting"
  | "repairing"
  | "completed"
  | "needs-review"
  | "failed"
  | "cancelled";
export interface Item {
  id: string;
  url: string;
  tabId?: number;
  status: ItemStatus;
  attempts: number;
  title: string;
  values: Record<string, string>;
  evidence: Evidence[];
  error?: string;
  durationMs?: number;
}
export type MissionStatus =
  | "draft"
  | "planning"
  | "summarizing"
  | "ready"
  | "running"
  | "paused"
  | "completed"
  | "needs-review"
  | "cancelled"
  | "failed"
  | "interrupted";
export interface Mission {
  id: string;
  goal: string;
  createdAt: string;
  status: MissionStatus;
  plan: Plan;
  items: Item[];
  usage: Usage;
  executions: number;
  planReuses: number;
  repairs: number;
  events: { at: string; message: string }[];
  summary?: string;
}
export interface MissionInput {
  goal: string;
  urls: string[];
  tabIds?: number[];
}
export interface TabInfo {
  id: number;
  title: string;
  url: string;
}
export interface MissionAPI {
  list(): Promise<Mission[]>;
  create(input: MissionInput): Promise<Mission>;
  plan(id: string): Promise<Mission>;
  updatePlan(id: string, plan: Plan): Promise<Mission>;
  run(id: string): Promise<Mission>;
  control(
    id: string,
    action: "pause" | "resume" | "cancel" | "retry",
  ): Promise<Mission>;
  summarize(id: string): Promise<Mission>;
  settings(): Promise<Settings>;
  saveSettings(
    settings: Omit<Settings, "hasApiKey" | "codexAvailable"> & {
      apiKey?: string;
    },
  ): Promise<Settings>;
  tabs(): Promise<TabInfo[]>;
  inspect(missionId: string, itemId: string): Promise<void>;
  export(id: string, format: "csv" | "json"): Promise<string | null>;
  example(): Promise<Mission>;
  onUpdate(callback: (mission: Mission) => void): () => void;
}
declare global {
  interface Window {
    missions: MissionAPI;
  }
}
