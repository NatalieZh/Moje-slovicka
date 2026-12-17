import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { resolve, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
async function files(directory) {
  const result = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    assert.ok(!entry.isSymbolicLink(), 'Deployment files cannot be symbolic links: ' + path);
    if (entry.isDirectory()) result.push(...await files(path));
    else result.push(path);
  }
  return result;
}

const source = resolve(root, 'src');
const output = resolve(root, 'dist');
const allowed = new Set([
  'index.html', '.nojekyll', 'styles/app.css',
  'assets/app-icon.webp', 'assets/favicon.ico',
  'ai-skills/moje_slovicka_AI_Skill_v0_8.zip',
  'ai-skills/moje_slovicka_AI_Illustration_Generator_v0_1.zip'
]);
for (const path of await files(source)) {
  if (path.endsWith('.ts')) allowed.add('js/' + relative(source, path).replaceAll('\\', '/').replace(/\.ts$/, '.js'));
}
const actual = (await files(output)).map(path => relative(output, path).replaceAll('\\', '/'));
assert.deepEqual(actual.sort(), [...allowed].sort(), 'Deployment output must contain only the static app and bundled skills');
console.log('Verified ' + actual.length + ' deployment files.');
