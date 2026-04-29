const { app, BrowserWindow, Menu, dialog, ipcMain } = require('electron');
const fs = require('fs/promises');
const path = require('path');

let mainWindow;
let currentFilePath = null;
let isDirty = false;
let isQuitting = false;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 780,
    minWidth: 760,
    minHeight: 500,
    backgroundColor: '#f5f9ff',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile('index.html');
  createAppMenu();
}

function createAppMenu() {
  const template = [
    {
      label: 'Файл',
      submenu: [
        {
          label: 'Новий',
          accelerator: 'CmdOrCtrl+N',
          click: async () => {
            const canContinue = await confirmSaveIfNeeded();
            if (!canContinue) {
              return;
            }
            currentFilePath = null;
            isDirty = false;
            mainWindow.webContents.send('file:new');
            updateWindowTitle();
          }
        },
        {
          label: 'Відкрити...',
          accelerator: 'CmdOrCtrl+O',
          click: async () => {
            const canContinue = await confirmSaveIfNeeded();
            if (!canContinue) {
              return;
            }

            const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
              properties: ['openFile'],
              filters: [
                { name: 'Text files', extensions: ['txt', 'md', 'log', 'json', 'csv'] },
                { name: 'All files', extensions: ['*'] }
              ]
            });

            if (canceled || !filePaths.length) {
              return;
            }

            const filePath = filePaths[0];
            const text = await fs.readFile(filePath, 'utf8');
            currentFilePath = filePath;
            isDirty = false;
            mainWindow.webContents.send('file:opened', { text, filePath });
            updateWindowTitle();
          }
        },
        {
          label: 'Зберегти',
          accelerator: 'CmdOrCtrl+S',
          click: async () => {
            await saveCurrentDocument();
          }
        },
        {
          label: 'Зберегти як...',
          accelerator: 'CmdOrCtrl+Shift+S',
          click: async () => {
            await saveCurrentDocument(true);
          }
        },
        { type: 'separator' },
        {
          label: 'Закрити програму',
          accelerator: 'Alt+F4',
          click: async () => {
            await attemptAppQuit();
          }
        }
      ]
    },
    {
      label: 'Редагування',
      submenu: [
        { role: 'undo', label: 'Скасувати' },
        { role: 'redo', label: 'Повторити' },
        { type: 'separator' },
        { role: 'cut', label: 'Вирізати' },
        { role: 'copy', label: 'Копіювати' },
        { role: 'paste', label: 'Вставити' },
        { role: 'selectAll', label: 'Виділити все' }
      ]
    },
    {
      label: 'Вигляд',
      submenu: [
        { role: 'reload', label: 'Оновити' },
        { role: 'togglefullscreen', label: 'Повноекранний режим' },
        { role: 'toggleDevTools', label: 'Інструменти розробника' }
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

async function saveCurrentDocument(forceNewPath = false) {
  const text = await mainWindow.webContents.executeJavaScript('window.editorBridge.getEditorText()');
  let targetPath = currentFilePath;

  if (!targetPath || forceNewPath) {
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Зберегти файл',
      defaultPath: currentFilePath || 'new-file.txt',
      filters: [
        { name: 'Text files', extensions: ['txt'] },
        { name: 'All files', extensions: ['*'] }
      ]
    });

    if (canceled || !filePath) {
      return false;
    }

    targetPath = filePath;
  }

  await fs.writeFile(targetPath, text, 'utf8');
  currentFilePath = targetPath;
  isDirty = false;
  mainWindow.webContents.send('file:saved', { filePath: targetPath });
  updateWindowTitle();
  return true;
}

function updateWindowTitle() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }

  const fileName = currentFilePath ? path.basename(currentFilePath) : 'Новий файл';
  const unsavedMark = isDirty ? ' *' : '';
  mainWindow.setTitle(`${fileName}${unsavedMark} - Текстовий редактор`);
}

async function confirmSaveIfNeeded() {
  if (!isDirty) {
    return true;
  }

  const { response } = await dialog.showMessageBox(mainWindow, {
    type: 'warning',
    title: 'Незбережені зміни',
    message: 'Файл було змінено. Зберегти перед продовженням?',
    buttons: ['Зберегти', 'Не зберігати', 'Скасувати'],
    defaultId: 0,
    cancelId: 2,
    noLink: true
  });

  if (response === 2) {
    return false;
  }

  if (response === 1) {
    return true;
  }

  return saveCurrentDocument();
}

async function attemptAppQuit() {
  const canContinue = await confirmSaveIfNeeded();
  if (!canContinue) {
    return;
  }

  isQuitting = true;
  app.quit();
}

ipcMain.handle('file:save-from-ui', async (_, payload) => {
  const text = payload?.text ?? '';

  if (!currentFilePath) {
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Зберегти файл',
      defaultPath: 'new-file.txt',
      filters: [
        { name: 'Text files', extensions: ['txt'] },
        { name: 'All files', extensions: ['*'] }
      ]
    });

    if (canceled || !filePath) {
      return { canceled: true };
    }

    currentFilePath = filePath;
  }

  await fs.writeFile(currentFilePath, text, 'utf8');
  isDirty = false;
  mainWindow.webContents.send('file:saved', { filePath: currentFilePath });
  updateWindowTitle();
  return { canceled: false, filePath: currentFilePath };
});

ipcMain.on('file:dirty-state', (_, payload) => {
  isDirty = Boolean(payload?.isDirty);
  updateWindowTitle();
});

app.whenReady().then(() => {
  createWindow();
  updateWindowTitle();

  mainWindow.on('close', async (event) => {
    if (isQuitting) {
      return;
    }

    event.preventDefault();
    const canContinue = await confirmSaveIfNeeded();
    if (!canContinue) {
      return;
    }

    isQuitting = true;
    mainWindow.destroy();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
      updateWindowTitle();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
