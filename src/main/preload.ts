import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('desktop', {
  openCameraSettings: () => ipcRenderer.invoke('open-camera-settings'),
  saveWav: (name: string, bytes: Uint8Array) => ipcRenderer.invoke('save-wav', name, bytes) as Promise<'saved' | 'cancelled' | 'failed'>,
});
