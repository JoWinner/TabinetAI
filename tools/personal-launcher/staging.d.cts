import type { ReleaseClient } from '../../electron/creator/release-client.cjs';
import type { CreatorProposal } from '../../src/creator/types';

export interface StagedPersonalBuild {
  directory: string;
  digest: string;
  candidateId: string;
}

export function createPackageStaging(options: { root: string; client: ReleaseClient }): {
  stage(proposal: CreatorProposal): Promise<StagedPersonalBuild>;
  verify(proposal: CreatorProposal): Promise<StagedPersonalBuild>;
};
