import type { ManagedLaunchContext } from './managed.cjs';
export function createSandboxLauncher(config: { sandboxCli: string; root: string }): {
  available(): boolean;
  probe(context: ManagedLaunchContext): Promise<boolean>;
  open(context: ManagedLaunchContext): Promise<void>;
  isOpen(): Promise<boolean>;
  close(): Promise<void>;
};
