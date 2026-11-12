export type CreatorReportEnd = 'goal-revised' | 'goal-stopped' | 'minion-retried';

export interface CreatorLogEntry {
  kind: 'reported' | CreatorReportEnd;
  at: string;
}

export interface CreatorReport {
  id: string;
  goalTitle: string;
  minionNumber: number;
  operation: string;
  expectedOutput: string;
  fileCount: number;
  state: 'reported' | 'needs-verification' | 'closed';
  events: CreatorLogEntry[];
}

export interface CreatorYardSnapshot {
  reports: CreatorReport[];
  selectedReportId?: string;
  selectionVersion: number;
}

export interface CreatorYardAPI {
  snapshot(): Promise<CreatorYardSnapshot>;
  onChange(listener: (snapshot: CreatorYardSnapshot) => void): () => void;
  goToGoal(reportId: string): Promise<void>;
}

declare global {
  interface Window {
    creatorYard: CreatorYardAPI;
    creatorBrowser: { openYard(reportId?: string): Promise<void> };
  }
}
