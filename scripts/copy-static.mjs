import { copyFile, cp, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = resolve(root, 'dist');
await mkdir(output, { recursive: true });
// Explicit allowlist: never copy the workspace or personal exports wholesale.
await copyFile(resolve(root, 'index.html'), resolve(output, 'index.html'));
await cp(resolve(root, 'styles'), resolve(output, 'styles'), { recursive: true });
await mkdir(resolve(output, 'ai-skills'), { recursive: true });
for (const file of [
  'moje_slovicka_AI_Skill_v0_7.zip',
  'moje_slovicka_AI_Illustration_Generator_v0_1.zip'
]) {
  await copyFile(resolve(root, file), resolve(output, 'ai-skills', file));
}
await copyFile(resolve(root, '.nojekyll'), resolve(output, '.nojekyll'));
