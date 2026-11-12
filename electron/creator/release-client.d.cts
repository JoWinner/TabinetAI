import type { CreatorJobStatus, CreatorProposal, CreatorReport } from '../../src/creator/types';
import type { KeyObject } from 'node:crypto';

export interface ReleaseClient {
  get(): Promise<CreatorProposal | null>;
  getJob(id: string): Promise<CreatorJobStatus | null>;
  requestJob(report: Pick<CreatorReport, 'id' | 'operation' | 'expectedOutput'>): Promise<CreatorJobStatus>;
  approve(proposal: CreatorProposal): Promise<CreatorProposal>;
  rebuildJob(retry?: 'retry' | 'repair'): Promise<CreatorJobStatus | null>;
}

export function releaseClientFromEnvironment(): ReleaseClient | undefined;
export function createReleaseClient(config: {
  origin: string; token: string; installationId: string; publicKey: KeyObject;
}): ReleaseClient;
