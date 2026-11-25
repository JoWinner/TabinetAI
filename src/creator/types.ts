export type CreatorReportEnd = 'goal-revised' | 'goal-stopped' | 'minion-retried' | 'capability-applied';

export type LocalCsvOperation = 'normalize-headers' | 'combine-rows' | 'deduplicate-rows';
export interface CapabilityPackage {
  base: string; revision: number; operation: string; steps: string[]; checkedAt: string; digest: string;
}
export interface CapabilityUpdateStatus {
  active: CapabilityPackage | null; draft: CapabilityPackage | null; previous: CapabilityPackage | null;
}
export interface LocalCsvPlan { version: 1; digest: string; operations: LocalCsvOperation[] }
export interface LocalCapabilityProposal {
  plan: LocalCsvPlan;
  checkedAt: string;
  dataRows: number;
  removedRows: number;
}

export interface CreatorLogEntry {
  kind: 'reported' | 'capability-proposed' | CreatorReportEnd;
  at: string;
}

export interface CreatorReport {
  id: string;
  goalTitle: string;
  checkpointIdentity?: { goalId: string; revision: string; minionId: string };
  minionNumber: number;
  operation: string;
  expectedOutput: string;
  fileCount: number;
  state: 'reported' | 'needs-verification' | 'closed';
  events: CreatorLogEntry[];
  localProposal?: LocalCapabilityProposal;
  preparationError?: string;
  transferred?: boolean;
}

export interface CreatorYardSnapshot {
  reports: CreatorReport[];
  selectedReportId?: string;
  selectionVersion: number;
  handoffAvailable?: boolean;
}

export interface CreatorProposal {
  candidateId: string;
  releaseId: string;
  packageDigest: string;
  approved: boolean;
  review: { title: string; summary: string; checks: string[]; baseCommit?: string };
}

export interface CreatorJobStatus {
  id: string;
  status: 'queued' | 'authoring' | 'checking' | 'ready' | 'blocked' | 'interrupted';
  updatedAt: string;
  stage?: 'starting-sandbox' | 'preparing-inputs' | 'packaging' | 'verifying' | 'verifying-archive';
  reason?: string;
  candidateId?: string;
  superseded?: boolean;
}

export interface ManagedBuild { id: string; digest: string; revision: number; releaseId?: string }
export interface ManagedVersions { active: ManagedBuild | null; previous: ManagedBuild | null }
export type SandboxSession = 'setup' | 'closed' | 'opening' | 'personal' | 'building' | 'checking' | 'closing' | 'other' | 'unknown';
export interface ManagedStatus extends ManagedVersions { available: boolean; isOpen: boolean; session: SandboxSession }

export interface CreatorYardAPI {
  capabilityStatus(): Promise<CapabilityUpdateStatus>;
  buildCapability(reportId: string): Promise<CapabilityUpdateStatus>;
  changeCapability(action: 'activate' | 'rollback', digest: string): Promise<CapabilityUpdateStatus>;
  resumeCapability(reportId: string, digest: string): Promise<void>;
  getPrivateJob(reportId: string): Promise<CreatorJobStatus | null | undefined>;
  requestPrivateBuild(reportId: string): Promise<CreatorJobStatus>;
  getProposal(): Promise<CreatorProposal | null | undefined>;
  rebuildJob(action?: 'retry' | 'repair'): Promise<CreatorJobStatus | null | undefined>;
  approveProposal(proposal: CreatorProposal): Promise<CreatorProposal>;
  stageProposal(proposal: CreatorProposal): Promise<{ sandboxAvailable: boolean }>;
  openTrial(proposal: CreatorProposal): Promise<void>;
  managedStatus(): Promise<ManagedStatus | undefined>;
  configureLocalBuilds(): Promise<boolean>;
  openSandboxSetup(): Promise<void>;
  activateBuild(proposal: CreatorProposal): Promise<ManagedStatus>;
  launchBuild(): Promise<ManagedStatus>;
  closeBuild(): Promise<ManagedStatus>;
  transferToBuild(reportId: string): Promise<void>;
  rollbackBuild(): Promise<ManagedStatus>;
  snapshot(): Promise<CreatorYardSnapshot>;
  onChange(listener: (snapshot: CreatorYardSnapshot) => void): () => void;
  goToGoal(reportId: string): Promise<void>;
  applyLocalCapability(reportId: string, digest: string): Promise<void>;
  exportCheckpoint(reportId: string): Promise<boolean>;
  importCheckpoint(): Promise<boolean>;
  resumeCheckpoint(reportId: string): Promise<void>;
}

declare global {
  interface Window {
    creatorYard: CreatorYardAPI;
    creatorBrowser: { openYard(reportId?: string): Promise<void> };
  }
}
