import { app, BrowserWindow, dialog, ipcMain, shell, type IpcMainInvokeEvent } from 'electron';
import { lstat, readFile, writeFile } from 'node:fs/promises';
import { createPublicKey } from 'node:crypto';
import path from 'node:path';
import { releaseClientFromEnvironment } from './release-client.cjs';
import { createPackageStaging } from '../../tools/personal-launcher/staging.cjs';
import { openSandboxTrial, sandboxAvailable } from '../../tools/personal-launcher/windows-sandbox.cjs';
import { createManagedInstallation } from '../../tools/personal-launcher/managed.cjs';
import { createSandboxLauncher } from '../../tools/personal-launcher/sandbox-managed.cjs';
import { validateHandoff, type GoalHandoff } from './handoff';
import { checkpointProtectionAvailable, checkpointSizeLimit, protectCheckpoint } from './checkpoint-protection';
import { configureCreatorPilot, creatorPilotClient, creatorPilotError, creatorPilotManagedConfig } from './pilot';
import { sealSandboxHandoff } from './sandbox-handoff';
import { buildCapabilityUpdate, capabilityStatus, changeCapability } from './capability-updates';
import { isChecksumOperation } from '../../shared/creator/checksum';
import { lineCountOperation } from './personal-text';
import type { CreatorProposal, CreatorReport, CreatorYardSnapshot } from '../../src/creator/types';
import type { MasterState } from '../../src/master/types';

interface YardOptions {
  getReports: () => CreatorReport[];
  openGoal: (reportId: string) => void;
  applyLocalCapability?: (reportId: string, digest: string, textUpdate?: boolean) => Promise<void>;
  exportCheckpoint?: (reportId: string) => Promise<GoalHandoff>;
  importCheckpoint?: (goal: MasterState) => void;
  resumeCheckpoint?: (reportId: string) => Promise<void>;
}

const checkpointFile = { name: 'TabinetAI checkpoint', extensions: ['tabinet-checkpoint'] };

export function registerCreatorYard(owner: BrowserWindow, options: YardOptions) {
  const { getReports, openGoal, applyLocalCapability, exportCheckpoint, importCheckpoint } = options;
  let yard: BrowserWindow | undefined;
  let selectedReportId: string | undefined;
  let lastSnapshot = '';
  let selectionVersion = 0;
  const stagingRoot = path.join(app.getPath('userData'), 'personal-releases');
  let managed: ReturnType<typeof loadManagedLauncher> | undefined;

  function getManagedLauncher() {
    return managed ??= loadManagedLauncher();
  }

  async function loadManagedLauncher() {
    const config = creatorPilotManagedConfig();
    if (!config) return;
    const sandbox = createSandboxLauncher(config);
    const launcher = createManagedInstallation({
      ...config, staging: stagingRoot, publicKey: createPublicKey(await readFile(config.publicKeyFile)),
      probe: sandbox.probe, open: sandbox.open,
    });
    return { launcher, sandbox, status: async () => ({
      ...await launcher.status(), available: sandbox.available(), ...await sandbox.status(),
    }) };
  }

  function snapshot(): CreatorYardSnapshot {
    return { reports: getReports(), selectedReportId, selectionVersion, handoffAvailable: handoffAvailable() };
  }

  function handoffAvailable() {
    return !!exportCheckpoint && !!importCheckpoint && checkpointProtectionAvailable();
  }

  function changed() {
    if (!yard || yard.isDestroyed() || yard.webContents.isLoadingMainFrame()) return;
    const next = snapshot();
    const serialized = JSON.stringify(next);
    if (serialized !== lastSnapshot) {
      lastSnapshot = serialized;
      yard.webContents.send('creator-yard:change', next);
    }
  }

  function checkSender(event: IpcMainInvokeEvent, window: BrowserWindow | undefined) {
    if (!window || window.isDestroyed() || event.sender !== window.webContents
        || event.senderFrame !== window.webContents.mainFrame) {
      throw new Error('Untrusted Creator’s Yard request.');
    }
  }

  async function open(event: IpcMainInvokeEvent, reportId?: unknown) {
    checkSender(event, owner);
    selectedReportId = typeof reportId === 'string' && getReports().some((report) => report.id === reportId)
      ? reportId : undefined;
    selectionVersion++;
    if (yard && !yard.isDestroyed()) {
      if (yard.isMinimized()) yard.restore();
      yard.show();
      yard.focus();
      changed();
      return;
    }

    const window = new BrowserWindow({
      title: 'TabinetAI · Creator’s Yard',
      width: 1360, height: 900, minWidth: 560, minHeight: 480,
      show: false, backgroundColor: '#f6f8fc',
      webPreferences: {
        preload: path.join(__dirname, 'creator-preload.js'),
        sandbox: true, contextIsolation: true, nodeIntegration: false,
      },
    });
    yard = window;
    lastSnapshot = '';
    window.setMenu(null);
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', (navigation) => navigation.preventDefault());
    window.once('ready-to-show', () => { if (!window.isDestroyed()) window.show(); });
    window.on('closed', () => { if (yard === window) yard = undefined; });

    try {
      const devUrl = process.env.VITE_DEV_SERVER_URL;
      if (devUrl) await window.loadURL(new URL('creator-yard.html', devUrl).href);
      else await window.loadFile(path.join(__dirname, '../dist/creator-yard.html'));
      changed();
    } catch {
      if (!window.isDestroyed()) window.destroy();
      throw new Error('Creator’s Yard could not open.');
    }
  }

  ipcMain.handle('creator-yard:open', open);
  function reportForJob(reportId: unknown) {
    if (typeof reportId !== 'string') throw new Error('Choose a Creator report.');
    const report = getReports().find((entry) => entry.id === reportId);
    if (!report) throw new Error('That Creator report is unavailable.');
    return report;
  }
  function releaseClient() {
    const error = creatorPilotError();
    if (error) throw new Error(error);
    return creatorPilotClient() ?? releaseClientFromEnvironment();
  }
  function textReport(id: unknown) {
    const report = reportForJob(id);
    if (report.state !== 'reported' || report.transferred || report.fileCount !== 1 ||
        report.operation.trim().toLowerCase() !== lineCountOperation.toLowerCase()) throw Error('Choose a current line-count report.');
    return report;
  }
  ipcMain.handle('creator-yard:capability-status', event => {
    checkSender(event, yard);
    return capabilityStatus();
  });
  ipcMain.handle('creator-yard:capability-build', async (event, id: unknown) => {
    checkSender(event, yard);
    textReport(id);
    return buildCapabilityUpdate();
  });
  ipcMain.handle('creator-yard:capability-change', (event, action: unknown, digest: unknown) => {
    checkSender(event, yard);
    if ((action !== 'activate' && action !== 'rollback') || typeof digest !== 'string') throw Error('Invalid capability update action.');
    return changeCapability(action,digest);
  });
  ipcMain.handle('creator-yard:capability-resume', (event, id: unknown, digest: unknown) => {
    checkSender(event, yard);
    const report = textReport(id);
    if (!applyLocalCapability || typeof digest !== 'string') throw Error('Choose the active capability.');
    return applyLocalCapability(report.id,digest,true);
  });
  ipcMain.handle('creator-yard:get-private-job', (event, reportId: unknown) => {
    checkSender(event, yard);
    return releaseClient()?.getJob(reportForJob(reportId).id);
  });
  ipcMain.handle('creator-yard:request-private-build', (event, reportId: unknown) => {
    checkSender(event, yard);
    const report = reportForJob(reportId);
    const client = releaseClient();
    if (!client || report.state !== 'reported' || report.localProposal) {
      throw new Error('This report cannot request a private build.');
    }
    return client.requestJob(report);
  });
  ipcMain.handle('creator-yard:get-proposal', (event) => {
    checkSender(event, yard);
    return releaseClient()?.get();
  });
  ipcMain.handle('creator-yard:rebuild-job', (event, action: unknown) => {
    checkSender(event, yard);
    if (action !== undefined && action !== 'retry' && action !== 'repair') throw new Error('Invalid rebuild action.');
    return releaseClient()?.rebuildJob(action);
  });
  ipcMain.handle('creator-yard:approve-proposal', (event, proposal: CreatorProposal) => {
    checkSender(event, yard);
    const client = releaseClient();
    if (!client) throw new Error('The personal release service is unavailable.');
    return client.approve(proposal);
  });
  function packageStaging() {
    const client = releaseClient();
    if (!client) throw new Error('The personal release service is unavailable.');
    return createPackageStaging({ root: stagingRoot, client });
  }
  ipcMain.handle('creator-yard:managed-status', async (event) => {
    checkSender(event, yard);
    return (await getManagedLauncher())?.status();
  });
  ipcMain.handle('creator-yard:configure-local-builds', async event => {
    checkSender(event, yard);
    if (process.env.TABINETAI_MANAGED_INSTANCE === '1') throw Error('Use the official installation for setup.');
    const selected = await dialog.showOpenDialog(yard!, { title: 'Choose the official TabinetAI source folder', properties: ['openDirectory'] });
    if (selected.canceled) return false;
    await configureCreatorPilot(selected.filePaths[0]);
    managed = undefined;
    return true;
  });
  ipcMain.handle('creator-yard:open-sandbox-setup', (event) => {
    checkSender(event, yard);
    if (process.platform !== 'win32') throw new Error('Windows Sandbox setup is available on Windows.');
    return shell.openExternal('ms-settings:optionalfeatures');
  });
  async function useManagedLauncher(event: IpcMainInvokeEvent) {
    checkSender(event, yard);
    const installation = await getManagedLauncher();
    if (!installation || !installation.sandbox.available()) {
      throw new Error('Windows Sandbox must be enabled for the personal launcher.');
    }
    return installation;
  }
  ipcMain.handle('creator-yard:activate-build', async (event, proposal: CreatorProposal) => {
    const installation = await useManagedLauncher(event);
    const staged = await packageStaging().stage(proposal);
    await installation.launcher.activate(staged.candidateId, staged.digest);
    return installation.status();
  });
  ipcMain.handle('creator-yard:launch-build', async (event) => {
    const installation = await useManagedLauncher(event);
    await installation.launcher.launch();
    return installation.status();
  });
  ipcMain.handle('creator-yard:close-build', async (event) => {
    const installation = await useManagedLauncher(event);
    await installation.sandbox.close();
    return installation.status();
  });
  ipcMain.handle('creator-yard:transfer-to-build', async (event, reportId: unknown) => {
    const installation = await useManagedLauncher(event);
    const report = reportForJob(reportId);
    const active = (await installation.status()).active;
    const client = releaseClient();
    const job = await client?.getJob(report.id);
    const current = active && job?.candidateId !== active.id ? await client?.get() : undefined;
    const verifiedRebuild = current?.approved && current.candidateId === active?.id && current.packageDigest === active.digest
      && current.review.checks.includes(isChecksumOperation(report.operation)
        ? 'Verified packaged Adler-32 against an independent checksum' : 'Packaged capability counted nonblank lines in mixed-ending UTF-8 text');
    if (!options.exportCheckpoint || report.state !== 'reported' || !active
        || job?.status !== 'ready' || (job.candidateId !== active.id && !verifiedRebuild)) {
      throw new Error('Activate the verified build for this report first.');
    }
    const handoff = await sealSandboxHandoff(await options.exportCheckpoint(report.id), active.id);
    if (reportForJob(report.id).state !== 'reported') throw new Error('The goal changed before transfer.');
    await installation.launcher.launch(handoff);
  });
  ipcMain.handle('creator-yard:rollback-build', async (event) => {
    const installation = await useManagedLauncher(event);
    await installation.launcher.rollback();
    return installation.status();
  });
  ipcMain.handle('creator-yard:stage-proposal', async (event, proposal: CreatorProposal) => {
    checkSender(event, yard);
    await packageStaging().stage(proposal);
    return { sandboxAvailable: sandboxAvailable() };
  });
  ipcMain.handle('creator-yard:open-trial', async (event, proposal: CreatorProposal) => {
    checkSender(event, yard);
    const staged = await packageStaging().verify(proposal);
    await openSandboxTrial(staged);
  });
  ipcMain.handle('creator-yard:apply-local-capability', (event, reportId: unknown, digest: unknown) => {
    checkSender(event, yard);
    if (!applyLocalCapability || typeof reportId !== 'string' || typeof digest !== 'string' || !/^[a-f0-9]{64}$/.test(digest)) {
      throw new Error('Choose a reviewed Creator proposal.');
    }
    return applyLocalCapability(reportId, digest);
  });
  ipcMain.handle('creator-yard:export-checkpoint', async (event, reportId: unknown) => {
    checkSender(event, yard);
    const report = reportForJob(reportId);
    if (!handoffAvailable() || !exportCheckpoint || report.state !== 'reported') {
      throw new Error('This checkpoint cannot be exported.');
    }
    const { canceled, filePath } = await dialog.showSaveDialog(yard!, {
      title: 'Export goal checkpoint', defaultPath: 'goal.tabinet-checkpoint', filters: [checkpointFile],
    });
    if (canceled || !filePath) return false;
    const bytes = await protectCheckpoint(Buffer.from(JSON.stringify(await exportCheckpoint(report.id))), 'Protect');
    await writeFile(filePath, bytes, { mode: 0o600 });
    return true;
  });
  ipcMain.handle('creator-yard:import-checkpoint', async (event) => {
    checkSender(event, yard);
    if (!handoffAvailable() || !importCheckpoint) throw new Error('Checkpoint import is unavailable.');
    const { canceled, filePaths } = await dialog.showOpenDialog(yard!, {
      title: 'Import goal checkpoint', properties: ['openFile'], filters: [checkpointFile],
    });
    if (canceled || !filePaths[0]) return false;
    const file = await lstat(filePaths[0]);
    if (!file.isFile() || file.size > checkpointSizeLimit) throw new Error('This checkpoint file is invalid.');
    const bytes = await protectCheckpoint(await readFile(filePaths[0]), 'Unprotect');
    const bundle = JSON.parse(bytes.toString('utf8')) as GoalHandoff;
    const goal = await validateHandoff(bundle);
    importCheckpoint(goal);
    selectedReportId = bundle.reportId;
    selectionVersion++;
    changed();
    return true;
  });
  ipcMain.handle('creator-yard:resume-checkpoint', (event, reportId: unknown) => {
    checkSender(event, yard);
    const report = reportForJob(reportId);
    if (!options.resumeCheckpoint || !report.transferred) throw new Error('The imported assignment is unavailable.');
    return options.resumeCheckpoint(report.id);
  });
  ipcMain.handle('creator-yard:snapshot', (event) => {
    checkSender(event, yard);
    return snapshot();
  });
  ipcMain.handle('creator-yard:go-to-goal', (event, reportId: unknown) => {
    checkSender(event, yard);
    if (typeof reportId !== 'string' || !getReports().some((report) => report.id === reportId)) {
      throw new Error('That Creator report is unavailable.');
    }
    openGoal(reportId);
    if (owner.isMinimized()) owner.restore();
    owner.show();
    owner.focus();
  });

  owner.once('closed', () => {
    for (const channel of ['capability-status', 'capability-build', 'capability-change', 'capability-resume', 'open', 'snapshot', 'go-to-goal', 'get-proposal', 'approve-proposal', 'stage-proposal', 'open-trial', 'apply-local-capability', 'get-private-job', 'request-private-build', 'export-checkpoint', 'import-checkpoint', 'resume-checkpoint', 'managed-status', 'configure-local-builds', 'open-sandbox-setup', 'activate-build', 'launch-build', 'close-build', 'rollback-build', 'transfer-to-build', 'rebuild-job']) ipcMain.removeHandler('creator-yard:' + channel);
    if (yard && !yard.isDestroyed()) yard.destroy();
  });

  return { changed };
}
