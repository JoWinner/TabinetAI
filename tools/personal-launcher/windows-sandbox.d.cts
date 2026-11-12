import type { StagedPersonalBuild } from './staging.cjs';

export function sandboxAvailable(): boolean;
export function openSandboxTrial(staged: StagedPersonalBuild): Promise<void>;
