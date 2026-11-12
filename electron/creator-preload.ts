import { contextBridge, ipcRenderer } from 'electron';
import type { CreatorYardAPI, CreatorYardSnapshot } from '../src/creator/types';

const api: CreatorYardAPI = {
  getPrivateJob: (reportId) => ipcRenderer.invoke('creator-yard:get-private-job', reportId),
  requestPrivateBuild: (reportId) => ipcRenderer.invoke('creator-yard:request-private-build', reportId),
  applyLocalCapability: (reportId, digest) => ipcRenderer.invoke('creator-yard:apply-local-capability', reportId, digest),
  getProposal: () => ipcRenderer.invoke('creator-yard:get-proposal'),
  approveProposal: (proposal) => ipcRenderer.invoke('creator-yard:approve-proposal', proposal),
  stageProposal: (proposal) => ipcRenderer.invoke('creator-yard:stage-proposal', proposal),
  openTrial: (proposal) => ipcRenderer.invoke('creator-yard:open-trial', proposal),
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
