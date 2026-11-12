import type { KeyObject } from 'node:crypto';
import type { ManagedBuild, ManagedVersions } from '../../src/creator/types';

export interface SandboxHandoff { buildId: string; key: string; checkpoint: Buffer }
export interface ManagedLaunchContext { build: ManagedBuild; archive: string; profile?: string; handoff?: SandboxHandoff }
export function createManagedInstallation(config: {
  root: string; staging: string; installationId: string; publicKey: KeyObject;
  probe(context: ManagedLaunchContext): Promise<boolean>;
  open(context: ManagedLaunchContext): Promise<void>;
}): {
  status(): Promise<ManagedVersions>;
  activate(id: string, digest: string): Promise<ManagedBuild>;
  launch(handoff?: SandboxHandoff): Promise<void>;
  rollback(): Promise<ManagedBuild>;
};
