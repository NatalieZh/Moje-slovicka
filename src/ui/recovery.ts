import { escapeHtml, errorMessage } from './dom.js';
import { runWithActivity } from './activity.js';
export function showRecovery(message: string, readOriginal: () => string | null, retryLoad: (source: HTMLElement) => unknown, restore: (input: HTMLInputElement) => unknown): void {
  document.getElementById('storageRecovery')?.remove();
  const panel = document.createElement('dialog'); panel.id = 'storageRecovery'; panel.className = 'modal recovery-dialog';
  panel.setAttribute('aria-labelledby', 'storageRecoveryTitle'); panel.setAttribute('aria-describedby', 'storageRecoveryDescription');
  panel.setAttribute('aria-modal', 'true'); panel.addEventListener('cancel', event => event.preventDefault());
  panel.innerHTML = '<h2 id="storageRecoveryTitle">Не удалось загрузить словарь</h2><p id="storageRecoveryDescription">Сохранённые данные не заменены. Можно сохранить исходное содержимое в файл, повторить загрузку или восстановить проверенную резервную копию.</p><p class="notice">' + escapeHtml(message) + '</p>';
  const raw = document.createElement('button'); raw.className = 'secondary'; raw.textContent = 'Сохранить исходные данные';
  raw.addEventListener('click', () => runWithActivity('Готовим исходные данные…', () => {
    try {
      const value = readOriginal(); if (value === null) { alert('Сохранённых данных нет'); return; }
      const url = URL.createObjectURL(new Blob([value], { type: 'text/plain;charset=utf-8' }));
      const link = document.createElement('a'); link.href = url; link.download = 'moje-slovicka-recovery.txt'; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (error) { alert('Не удалось прочитать данные: ' + errorMessage(error)); }
  }, raw));
  const retry = document.createElement('button'); retry.className = 'secondary'; retry.textContent = 'Повторить загрузку'; retry.addEventListener('click', () => retryLoad(retry));
  const label = document.createElement('label'); label.className = 'file'; label.textContent = 'Восстановить резервную копию ';
  label.tabIndex = 0; label.setAttribute('role', 'button');
  const input = document.createElement('input'); input.type = 'file'; input.accept = '.json,application/json';
  input.addEventListener('change', () => restore(input)); label.append(input);
  label.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); input.click(); } });
  const actions = document.createElement('div'); actions.className = 'flex'; actions.append(raw, retry, label); panel.append(actions); document.body.append(panel);
  panel.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const controls: Element[] = [raw, retry, label], index = controls.indexOf(document.activeElement!);
    if (event.shiftKey && index <= 0) { event.preventDefault(); label.focus(); }
    else if (!event.shiftKey && (index === controls.length - 1 || index === -1)) { event.preventDefault(); raw.focus(); }
  });
  panel.showModal(); retry.focus();
}
export function closeRecovery(): void {
  const panel = document.getElementById('storageRecovery') as HTMLDialogElement | null;
  panel?.close(); panel?.remove();
}
