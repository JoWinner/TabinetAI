import type { CreatorProposal } from '../../src/creator/types';

export interface ReleaseClient {
  get(): Promise<CreatorProposal | null>;
  approve(proposal: CreatorProposal): Promise<CreatorProposal>;
}

export function releaseClientFromEnvironment(): ReleaseClient | undefined;
