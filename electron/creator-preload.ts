import { contextBridge, ipcRenderer } from 'electron';
import type { CreatorYardAPI, CreatorYardSnapshot } from '../src/creator/types';

const api: CreatorYardAPI = {
  getProposal: () => ipcRenderer.invoke('creator-yard:get-proposal'),
  approveProposal: (proposal) => ipcRenderer.invoke('creator-yard:approve-proposal', proposal),
  snapshot: () => ipcRenderer.invoke('creator-yard:snapshot'),
  goToGoal: (id) => ipcRenderer.invoke('creator-yard:go-to-goal', id),
  onChange: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: CreatorYardSnapshot) => callback(state);
    ipcRenderer.on('creator-yard:change', listener);
    return () => ipcRenderer.removeListener('creator-yard:change', listener);
  },
};

contextBridge.exposeInMainWorld('creatorYard', api);
