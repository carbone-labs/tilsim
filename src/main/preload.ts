import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('desktop', {
  openCameraSettings: () => ipcRenderer.invoke('open-camera-settings'),
});
