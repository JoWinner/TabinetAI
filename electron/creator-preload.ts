import { contextBridge, ipcRenderer } from 'electron';
import type { CreatorYardAPI, CreatorYardSnapshot } from '../src/creator/types';

const api: CreatorYardAPI = {
  capabilityStatus: () => ipcRenderer.invoke('creator-yard:capability-status'),
  buildCapability: id => ipcRenderer.invoke('creator-yard:capability-build', id),
  changeCapability: (action,digest) => ipcRenderer.invoke('creator-yard:capability-change',action,digest),
  resumeCapability: (id,digest) => ipcRenderer.invoke('creator-yard:capability-resume',id,digest),
  getPrivateJob: (reportId) => ipcRenderer.invoke('creator-yard:get-private-job', reportId),
  requestPrivateBuild: (reportId) => ipcRenderer.invoke('creator-yard:request-private-build', reportId),
  applyLocalCapability: (reportId, digest) => ipcRenderer.invoke('creator-yard:apply-local-capability', reportId, digest),
  getProposal: () => ipcRenderer.invoke('creator-yard:get-proposal'),
  rebuildJob: (action) => ipcRenderer.invoke('creator-yard:rebuild-job', action),
  approveProposal: (proposal) => ipcRenderer.invoke('creator-yard:approve-proposal', proposal),
  stageProposal: (proposal) => ipcRenderer.invoke('creator-yard:stage-proposal', proposal),
  openTrial: (proposal) => ipcRenderer.invoke('creator-yard:open-trial', proposal),
  managedStatus: () => ipcRenderer.invoke('creator-yard:managed-status'),
  configureLocalBuilds: () => ipcRenderer.invoke('creator-yard:configure-local-builds'),
  openSandboxSetup: () => ipcRenderer.invoke('creator-yard:open-sandbox-setup'),
  activateBuild: (proposal) => ipcRenderer.invoke('creator-yard:activate-build', proposal),
  launchBuild: () => ipcRenderer.invoke('creator-yard:launch-build'),
  closeBuild: () => ipcRenderer.invoke('creator-yard:close-build'),
  transferToBuild: (reportId) => ipcRenderer.invoke('creator-yard:transfer-to-build', reportId),
  rollbackBuild: () => ipcRenderer.invoke('creator-yard:rollback-build'),
  exportCheckpoint: (reportId) => ipcRenderer.invoke('creator-yard:export-checkpoint', reportId),
  importCheckpoint: () => ipcRenderer.invoke('creator-yard:import-checkpoint'),
  resumeCheckpoint: (reportId) => ipcRenderer.invoke('creator-yard:resume-checkpoint', reportId),
  snapshot: () => ipcRenderer.invoke('creator-yard:snapshot'),
  goToGoal: (id) => ipcRenderer.invoke('creator-yard:go-to-goal', id),
  onChange: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: CreatorYardSnapshot) => callback(state);
    ipcRenderer.on('creator-yard:change', listener);
    return () => ipcRenderer.removeListener('creator-yard:change', listener);
  },
};

contextBridge.exposeInMainWorld('creatorYard', api);
