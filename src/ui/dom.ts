import { copy } from '../locales/index.js';

export function element<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error('Missing UI element: ' + id);
  return node as T;
}
export const field = (id: string): HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement => element(id);
export const escapeHtml = (value: unknown): string => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
export function errorMessage(error: unknown): string {
  if (error instanceof SyntaxError) return copy.invalidJson;
  if (error instanceof DOMException) {
    if (error.name === 'QuotaExceededError') return copy.storageFull;
    if (error.name === 'SecurityError') return copy.storageUnavailable;
    return copy.unexpectedError;
  }
  return error instanceof Error ? error.message : copy.unexpectedError;
}

export async function readFileText(file: File): Promise<string> {
  try {
    return await file.text();
  } catch {
    throw new Error(copy.fileUnreadable);
  }
}

export function clearRequiredError(form: HTMLFormElement): void {
  const id = `${form.id}-required-error`;
  document.getElementById(id)?.remove();
  const invalid = form.querySelector(`[aria-describedby="${id}"]`);
  invalid?.removeAttribute('aria-invalid');
  invalid?.removeAttribute('aria-describedby');
}

export function validateRequiredFields(form: HTMLFormElement): boolean {
  clearRequiredError(form);
  const required = form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input[required], textarea[required]');
  const missing = [...required].find(input => !input.value.trim());
  if (!missing) return true;
  const message = document.createElement('small');
  message.id = `${form.id}-required-error`;
  message.className = 'field-error';
  message.setAttribute('role', 'alert');
  message.textContent = copy.requiredField;
  missing.after(message);
  missing.setAttribute('aria-invalid', 'true');
  missing.setAttribute('aria-describedby', message.id);
  missing.focus();
  return false;
}
export type Action = (source: HTMLElement, event: Event) => unknown;

/** Delegation also covers controls rendered after mounting, without window globals. */
export function bindActions(root: HTMLElement | Document, actions: Record<string, Action>): void {
  for (const type of ['click', 'change', 'input', 'submit']) {
    root.addEventListener(type, event => {
      if (!(event.target instanceof Element)) return;
      const source = event.target.closest<HTMLElement>(`[data-${type}]`);
      if (!source || (root instanceof HTMLElement && !root.contains(source))) return;
      const action = actions[source.getAttribute(`data-${type}`) || ''];
      if (!action) return;
      if (type === 'submit') event.preventDefault();
      action(source, event);
    });
  }
}

export function download(name: string, value: unknown): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json;charset=utf-8' }));
  const link = document.createElement('a'); link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
