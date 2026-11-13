import type { ManagedLaunchContext } from './managed.cjs';
import type { SandboxSession } from '../../src/creator/types';
export function createSandboxLauncher(config: { sandboxCli: string; root: string }): {
  available(): boolean;
  probe(context: ManagedLaunchContext): Promise<boolean>;
  open(context: ManagedLaunchContext): Promise<void>;
  status(): Promise<{ session: SandboxSession; isOpen: boolean }>;
  close(): Promise<void>;
};
