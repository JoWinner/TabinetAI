import type { KeyObject } from 'node:crypto';
import type { Server } from 'node:http';

export function createCreatorService(config: {
  root: string;
  officialMirror: string;
  releaseRecord: string;
  privateKey: KeyObject;
  enrollments: { installationId: string; tokenDigest: string }[];
  allowedFiles: string[];
  author: (input: {
    request: { operation: string; expectedOutput: string };
    files: { path: string; content: string }[];
  }) => Promise<unknown>;
  sandbox: { root: string; seedRoot: string; sandboxCli: string; acceptanceCheck: string; runnerSource: string };
}): Server;
