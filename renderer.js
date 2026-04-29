const editor = document.getElementById('editor');
const fileName = document.getElementById('fileName');
const charCount = document.getElementById('charCount');
const saveButton = document.getElementById('saveButton');
let isDirty = false;

function setDirtyState(nextState) {
  if (isDirty === nextState) {
    return;
  }

  isDirty = nextState;
  window.editorBridge.setDirtyState(isDirty);
}

function updateCharCount() {
  charCount.textContent = `Символів: ${editor.value.length}`;
}

function setFileName(pathOrName) {
  if (!pathOrName) {
    fileName.textContent = 'Новий файл';
    return;
  }

  const parts = pathOrName.split(/[/\\]/);
  fileName.textContent = parts[parts.length - 1] || 'Новий файл';
}

editor.addEventListener('input', () => {
  updateCharCount();
  setDirtyState(true);
});

saveButton.addEventListener('click', async () => {
  const result = await window.editorBridge.saveFromUI(editor.value);
  if (!result?.canceled && result.filePath) {
    setFileName(result.filePath);
    setDirtyState(false);
  }
});

window.editorBridge.onNewFile(() => {
  editor.value = '';
  setFileName('');
  updateCharCount();
  setDirtyState(false);
});

window.editorBridge.onFileOpened(({ text, filePath }) => {
  editor.value = text;
  setFileName(filePath);
  updateCharCount();
  setDirtyState(false);
});

window.editorBridge.onFileSaved(({ filePath }) => {
  setFileName(filePath);
  setDirtyState(false);
});

updateCharCount();
setDirtyState(false);
