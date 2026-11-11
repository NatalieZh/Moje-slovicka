const coverTypes = ['image/png', 'image/jpeg', 'image/webp'];
const types = { cover: coverTypes, card: [...coverTypes, 'image/svg+xml'] };

export type ImageUse = keyof typeof types;
export const maxImageBytes = 350_000;

export function imageAccept(use: ImageUse): string {
  return types[use].join(',');
}

export function imageStatus(value: string | undefined, use: ImageUse): 'empty' | 'supported' | 'unsupported' {
  if (!value) return 'empty';
  if (use === 'card' && /^https:\/\//i.test(value)) return 'supported';
  const mime = /^data:(image\/[\w+.-]+);base64,/i.exec(value)?.[1].toLowerCase();
  return mime && types[use].includes(mime) ? 'supported' : 'unsupported';
}

export function validateImageUpload(file: { type: string; size: number }, use: ImageUse): void {
  if (!types[use].includes(file.type.toLowerCase())) {
    throw new Error(use === 'cover' ? 'Допустимы только PNG, JPG и WebP' : 'Допустимы только PNG, JPG, WebP и SVG');
  }
  if (file.size > maxImageBytes) throw new Error('Максимальный размер иллюстрации 350 КБ');
}
