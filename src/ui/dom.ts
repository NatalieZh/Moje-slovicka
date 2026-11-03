export function element<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error('Missing UI element: ' + id);
  return node as T;
}
export const field = (id: string): HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement => element(id);
export const escapeHtml = (value: unknown): string => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
export const errorMessage = (error: unknown): string => error instanceof Error ? error.message : String(error);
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

export function readImage(file?: File): Promise<string | null> {
  return new Promise((resolve, reject) => {
    if (!file) return resolve(null);
    if (file.size > 350000) return reject(new Error('Максимальный размер иллюстрации 350 КБ'));
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Не удалось прочитать изображение'));
    reader.readAsDataURL(file);
  });
}
export function download(name: string, value: unknown): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json;charset=utf-8' }));
  const link = document.createElement('a'); link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
