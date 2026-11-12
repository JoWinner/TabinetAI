import type { CreatorJobStatus, CreatorProposal, CreatorReport } from '../../src/creator/types';

export interface ReleaseClient {
  get(): Promise<CreatorProposal | null>;
  getJob(id: string): Promise<CreatorJobStatus | null>;
  requestJob(report: Pick<CreatorReport, 'id' | 'operation' | 'expectedOutput'>): Promise<CreatorJobStatus>;
  approve(proposal: CreatorProposal): Promise<CreatorProposal>;
}

export function releaseClientFromEnvironment(): ReleaseClient | undefined;
