import { copyFile, cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = resolve(root, 'dist');
await mkdir(output, { recursive: true });
// Explicit allowlist: never copy the workspace or personal exports wholesale.
const { pageText, uiLocale } = await import('../dist/js/locales/index.js');
const { defaultLearningLanguage } = await import('../dist/js/domain/learning-languages.js');
const { renderLanguageButton, renderStudyDirection } = await import('../dist/js/ui/language-button.js');
const page = { ...pageText, locale: uiLocale };
const template = await readFile(resolve(root, 'index.html'), 'utf8');
const html = template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
  if (key === 'initialDictionary') return renderLanguageButton(defaultLearningLanguage);
  if (key === 'studyForwardDirection' || key === 'studyReverseDirection') {
    return renderStudyDirection(key === 'studyReverseDirection', pageText[key]);
  }
  if (!Object.hasOwn(page, key)) throw new Error('Unknown page translation: ' + key);
  return page[key].replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
});
await writeFile(resolve(output, 'index.html'), html);
await cp(resolve(root, 'styles'), resolve(output, 'styles'), { recursive: true });
await mkdir(resolve(output, 'ai-skills'), { recursive: true });
for (const file of [
  'moje_slovicka_AI_Skill_v0_7.zip',
  'moje_slovicka_AI_Illustration_Generator_v0_1.zip'
]) {
  await copyFile(resolve(root, file), resolve(output, 'ai-skills', file));
}
await copyFile(resolve(root, '.nojekyll'), resolve(output, '.nojekyll'));
