import type { CreatorReportEnd, LocalCapabilityProposal } from '../creator/types';

export type DeviceView = 'desktop' | 'laptop' | 'tablet' | 'mobile';
export interface Attachment { id: string; name: string; size: number; mime: string; text?: string; dataUrl?: string }
export interface GeneratedArtifact { id: string; name: string; format: string; mime: string; size: number; createdAt: string; previousId?: string }
export interface BrowserDownload { id?:string; filename:string; source:string; path?:string; status:string; received:number; total:number }
export interface BrowserUpload { downloadId?:string; path:string; destination:string; selector:string; at:string; status:'selected' }
export interface ComposerPageContext { tabId: string }
export type ApprovalMode = 'ask' | 'auto' | 'full';
export interface ModelOption { id: string; name: string }
export interface MasterMessage { id: string; actor: 'You' | 'Master' | 'Leader'; text: string; at: string; attachments?: Attachment[]; artifacts?: GeneratedArtifact[] }
export interface Intent { title: string; instruction: string; url: string; view: DeviceView; tabId?: string; dependsOn?: number[]; workspaceOnly?: boolean; desktopOnly?: boolean; readOnly?: boolean; workflow?: string; inputs?: Record<string,string> }
/** A zero work limit means Unlimited; pricing rates are ordinary nonnegative numbers. */
export interface RunLimits { maxCalls: number; maxSteps: number; maxMinutes: number; maxTokens: number; maxCost: number; inputCostPerMillion: number; outputCostPerMillion: number }
export interface BrowserPolicy { allowedSites: string[]; blockedSites: string[]; allowVisual: boolean; approvalMode?: ApprovalMode; shareSession?: boolean; desktopWindow?: string; desktopTitle?: string }
export interface GoalSummary { id: string; title: string; stage: MasterStage; updatedAt: string; done: number; total: number; preview: string }
export interface SourceEvidence { url: string; capturedAt: string; label: string; value: string; selector?: string; image?: string }
export interface ActionReceipt {
  id: string;
  action: string;
  actionKey?: string;
  startedAt: string;
  finishedAt: string;
  target: { kind: 'browser' | 'desktop' | 'workspace'; webContentsId?: number; url?: string; documentId?: string; selector?: string; sourceSelector?: string; minionId?: string; spaceId?: string; tabId?: string };
  delivery: 'not_delivered' | 'delivery_uncertain' | 'delivered_unverified' | 'delivered_verified';
  retry: 'safe' | 'unsafe';
  verification: { scope: 'none' | 'input_dispatch' | 'element_value' | 'viewport' | 'application_outcome'; satisfied?: boolean; applicationCommit: 'not_verified' | 'verified' };
  error?: string;
}
export interface ObservationCompleteness { complete: boolean; scope: 'page' | 'desktop'; reasons: string[]; framesObserved?: number; framesTotal?: number; controlsObserved?: number }
export interface BrowserProgress { clicks:number; scrolls:number; recent:{action:'click'|'scroll';at:string;url:string;target?:string;destination?:string;fromY?:number;toY?:number}[] }
export interface MasterPlan { title: string; explanation: string; intents: Intent[]; createBoard: boolean }
export interface CapabilityRequest {
  operation: string; expectedOutput: string; downloadIds: string[];
  localCsv?: { normalizeHeaders: boolean; deduplicateRows: boolean };
}
export interface CapabilityCheckpoint {
  version: 1; id: string; createdAt: string; goalId: string; goalRevision: string; minionId: string;
  columnId?: string; steps: number; request: CapabilityRequest; inputs: { id: string; digest: string }[];
  effect: 'none' | 'unknown';
}
export interface SavedCreatorReport {
  checkpoint: CapabilityCheckpoint; goalTitle: string; minionNumber: number;
  closedAt?: string; closeReason?: CreatorReportEnd;
  appliedCapability?: { digest: string; artifactId: string };
  localProposal?: LocalCapabilityProposal; preparationError?: string;
}
export type MinionStatus = 'waiting' | 'opening' | 'working' | 'asking' | 'manual' | 'done' | 'attention' | 'stopped';
export interface VerificationProgress { candidate:string; reason:string; reviewedAt:string; evidenceKey:string; steps:string[]; recheck?:boolean }
export interface Minion { id: string; number: number; intent: Intent; columnId?: string; status: MinionStatus; activity: string; result: string; steps: number; visited: string[]; evidence?: SourceEvidence[]; receipts?:ActionReceipt[]; browserProgress?:BrowserProgress; attempts?: number; downloads?: BrowserDownload[]; uploads?: BrowserUpload[]; verification?: VerificationProgress; creatorCheckpoint?: CapabilityCheckpoint; creatorOutputId?: string; blockedByDependency?: boolean }
export type MasterStage = 'idle' | 'understanding' | 'clarifying' | 'approval' | 'creating' | 'working' | 'summarizing' | 'paused' | 'finished' | 'attention' | 'stopped';
export interface Approval { id: string; minionId: string; description: string; sensitive?: boolean }
export interface MasterState { id: string; creatorRevision?: string; creatorReports?: SavedCreatorReport[]; handoffMinionId?: string; runStartedAt?: number; stage: MasterStage; messages: MasterMessage[]; plan?: MasterPlan; minions: Minion[]; previousFindings?: Minion[]; activity: string; calls: number; sharedDecisions: number; localReuses?: number; usage?: { inputTokens: number; outputTokens: number; cachedInputTokens: number }; approval?: Approval; connection: string; error?: string; streaming?: string; summary?: string; updatedAt?: string; limits?: RunLimits; limitsVersion?: number; policy?: BrowserPolicy; estimatedCost?: number; goals?: GoalSummary[] }
export type BrowserAction =
  | { type: 'capture'; fields: { label: string; selector: string; attribute?: 'text' | 'href' | 'content' }[]; finish: boolean }
  | { type: 'navigate'; url: string }
  | { type: 'page'; tabId: string }
  | { type: 'click'; target: string }
  | { type: 'hover'; target: string }
  | { type: 'drag'; source: string; target: string }
  | { type: 'type'; target: string; text: string; input?: string; submit?: boolean }
  | { type: 'select'; target: string; value: string }
  | { type: 'scroll'; direction: 'up' | 'down' }
  | { type: 'read' }
  | { type: 'wait'; target?: string; milliseconds?: number }
  | ({ type: 'requestCapability' } & CapabilityRequest)
  | { type: 'takeover'; reason: string }
  | { type: 'screenshot' }
  | { type: 'captureImage'; target: string }
  | { type: 'coordinate'; x: number; y: number; button?: 'left' | 'right' }
  | { type: 'upload'; target: string; downloadId?:string }
  | { type: 'workspace'; operation: 'createGroup' | 'renameGroup' | 'moveGroup' | 'deleteGroup' | 'createTab' | 'renameTab' | 'moveTab' | 'closeTab'; id?: string; boardId?: string; title?: string; url?: string; index?: number }
  | { type: 'view'; view: DeviceView }
  | { type: 'resize'; width: number; height: number }
  | { type: 'userAgent'; name: string; value: string }
  | { type: 'task'; id?: string; title?: string; lane: string }
  | { type: 'done'; result: string };
export interface Decision { action: BrowserAction; activity: string }
export interface PageObservation { url: string; title: string; text: string; completeness?: ObservationCompleteness; viewport?: {width:number;height:number;scrollX:number;scrollY:number;scrollWidth:number;scrollHeight:number;previewScale?:number}; dragTargets?: { selector: string; name: string; kind: 'source' | 'destination' }[]; images?: { selector: string; alt: string }[]; facts: { selector: string; text: string }[]; controls: { tag: string; role: string; name: string; selector: string; href: string; inputType: string; options?: {label:string;value:string;disabled:boolean}[]; optionsOmitted?:boolean; reading?:'dismiss'|'disclose'|'tab' }[] }
export interface MasterAPI {
  state(): Promise<MasterState>;
  send(text: string, attachments?: Attachment[], page?: ComposerPageContext): Promise<void>;
  previewArtifact(goalId: string, id: string): Promise<{artifact: GeneratedArtifact; text?: string; dataUrl?: string}>;
  downloadArtifact(goalId: string, id: string): Promise<string | null>;
  prepareAttachment(name: string, bytes: Uint8Array): Promise<Attachment>;
  setApprovalMode(mode: ApprovalMode): Promise<void>;
  models(provider?: string, baseUrl?: string): Promise<{ models: ModelOption[]; current: string; provider: string }>;
  start(): Promise<void>;
  control(action: 'pause' | 'resume' | 'stop'): Promise<void>;
  answer(id: string, allow: boolean): Promise<void>;
  focus(id: string): Promise<void>;
  example(): Promise<void>;
  open(url: string): Promise<void>;
  updatePlan(plan: MasterPlan): Promise<void>;
  retry(ids?: string[]): Promise<void>;
  takeover(id: string, resume: boolean): Promise<void>;
  configure(limits: RunLimits, policy: BrowserPolicy): Promise<void>;
  history(): Promise<GoalSummary[]>;
  selectGoal(id: string): Promise<void>;
  replayGoal(id: string): Promise<void>;
  newGoal(text: string, attachments?: Attachment[]): Promise<void>;
  deleteGoal(id: string): Promise<void>;
  export(format: 'json' | 'csv' | 'markdown'): Promise<string | null>;
  tabs(): Promise<{ id: string; title: string; url: string }[]>;
  desktopWindows(): Promise<{ id: string; title: string; application: string }[]>;
  attach(columnId: string, webContentsId: number, viewport?: { width: number; height: number }): void;
  onState(callback: (state: Partial<MasterState>) => void): () => void;
  onMinions(callback: (minions: Minion[]) => void): () => void;
  onWorkspace(callback: () => void, scope?: 'browser' | 'board'): () => void;
  onFocus(callback: (columnId: string) => void): () => void;
}
declare global { interface Window { master: MasterAPI } }
