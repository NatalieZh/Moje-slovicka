import { validateImageUpload, type ImageUse } from '../domain/media.js';

export async function readImage(file: File | undefined, use: ImageUse): Promise<string | null> {
  if (!file) return null;
  validateImageUpload(file, use);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Не удалось прочитать изображение'));
    reader.onabort = () => reject(new Error('Чтение изображения прервано'));
    reader.readAsDataURL(file);
  });
}
