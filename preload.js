const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('editorBridge', {
  onNewFile: (callback) => ipcRenderer.on('file:new', callback),
  onFileOpened: (callback) => ipcRenderer.on('file:opened', (_, payload) => callback(payload)),
  onFileSaved: (callback) => ipcRenderer.on('file:saved', (_, payload) => callback(payload)),
  saveFromUI: (text) => ipcRenderer.invoke('file:save-from-ui', { text }),
  setDirtyState: (isDirty) => ipcRenderer.send('file:dirty-state', { isDirty }),
  getEditorText: () => {
    const editor = document.getElementById('editor');
    return editor ? editor.value : '';
  }
});
