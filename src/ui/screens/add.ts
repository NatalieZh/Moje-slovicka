import { learningLanguages } from '../../domain/learning-languages.js';
import { imageAccept } from '../../domain/media.js';
import { readImage } from '../image-upload.js';
import { copy } from '../../locales/index.js';
import { parseCardFile } from '../../application/card-files.js';
import { createImportPreview, defaultChoice, bulkChoices, type BulkChoice, type ImportPreview, type ImportCounts } from '../../application/import-plan.js';
import type { UiContext } from '../context.js';
import { element, field, escapeHtml, readFileText } from '../dom.js';

export class AddScreen {
  private preview?: ImportPreview;
  private completed?: ImportCounts;
  private bulkResult?: { updated: number; added: number; skipped: number; choice: BulkChoice };
  constructor(private readonly ui: UiContext) {}

  async load(file: File, report: (message: string) => Promise<void>): Promise<void> {
    const snapshot = this.ui.snapshot(), language = snapshot.activeLanguage;
    this.cancel();
    const text = await readFileText(file); await report(copy.checkingCards);
    this.preview = createImportPreview(parseCardFile(JSON.parse(text)), language, snapshot);
    this.renderPreview();
  }

  cancel(): void {
    this.preview = undefined;
    this.completed = undefined;
    this.bulkResult = undefined;
    element('importPreview').replaceChildren();
  }

  localize(): void {
    if (this.completed) this.renderResult();
    if (!this.preview?.rows.length) return;
    const choices = this.preview.rows.map((_, index) => field(`import-choice-${index}`).value);
    const bulkChoice = field('bulkChoice').value;
    this.renderPreview(choices);
    field('bulkChoice').value = bulkChoice;
    this.renderBulkResult();
  }

  updateTargetNotice(): void {
    const { activeLanguage } = this.ui.snapshot();
    element('importDictionary').textContent = copy.importTarget(copy.dictionaryNames[learningLanguages[activeLanguage].pair]);
    const notice = document.getElementById('importTargetWarning');
    if (!notice || !this.preview) return;
    const mismatch = activeLanguage !== this.preview.language;
    notice.classList.toggle('hidden', !mismatch);
    notice.textContent = mismatch ? copy.previewLanguageMismatch(copy.dictionaryNames[learningLanguages[this.preview.language].pair]) : '';
  }

  private imageControls(index: number, image?: string): string {
    return `
      ${image ? `<img class="import-thumbnail" src="${escapeHtml(image)}" alt="${copy.importImagePreview}">` : ''}
      <button type="button" class="secondary" data-click="chooseImportImage" data-row="${index}">${image ? copy.importImageReplace : copy.importImageAdd}</button>
      ${image
        ? `<button type="button" class="secondary" data-click="removeImportImage" data-row="${index}">${copy.importImageRemove}</button>`
        : `<span class="count">${copy.importImageOptional}</span>`}
      <input type="file" id="import-image-file-${index}" hidden accept="${imageAccept('card')}" data-change="readImportImage" data-row="${index}">
    `;
  }

  chooseImage(index: number): void {
    element<HTMLInputElement>(`import-image-file-${index}`).click();
  }

  async attachImage(index: number, file: File | undefined): Promise<void> {
    const row = this.preview?.rows[index];
    if (!row || !file) return;
    const image = await readImage(file, 'card');
    if (!image || this.preview?.rows[index] !== row) return;
    row.attachment = image;
    this.refreshImageControls(index, image);
  }

  removeImage(index: number): void {
    const row = this.preview?.rows[index];
    if (!row) return;
    delete row.attachment;
    this.refreshImageControls(index);
  }

  private refreshImageControls(index: number, image?: string): void {
    const controls = element(`import-image-${index}`);
    controls.innerHTML = this.imageControls(index, image);
    controls.querySelector('button')?.focus();
  }

  private renderPreview(choices?: string[]): void {
    const preview = this.preview;
    if (!preview?.rows.length) { element('importPreview').innerHTML = ''; return; }
    const count = preview.rows.filter(row => row.candidates.length).length;
    element('importPreview').innerHTML = `<div class="panel"><h3>${copy.previewTitle(preview.rows.length)}</h3>` +
      `<p class="notice">${copy.previewDictionary(copy.dictionaryNames[learningLanguages[preview.language].pair])}</p><p id="importTargetWarning" class="warning hidden" aria-live="polite"></p>` +
      `<p class="notice">${copy.importBulkHint}</p><div class="field"><label for="bulkChoice">${copy.importBulkLabel}</label><div class="flex"><select id="bulkChoice" style="flex:1;min-width:170px"><option value="update">${copy.importBulkUpdate}</option><option value="add">${copy.importBulkAdd}</option><option value="skip">${copy.importBulkSkip}</option></select><button class="secondary" data-click="applyBulkImport">${copy.importBulkApply}</button></div></div><p id="importBulkResult" class="notice" aria-live="polite"></p><p class="notice">${copy.importMatches(count)}</p>` +
      preview.rows.map((row, index) => {
        const card = row.fields, choice = defaultChoice(row);
        const warnings: string[] = [];
        if (row.repeatOf !== undefined) warnings.push(copy.importRepeat(row.repeatOf + 1));
        if (row.candidates.length) warnings.push(row.exactId ? copy.importExactMatch : copy.importSimilarMatch);
        const options = row.candidates.map((candidate, candidateIndex) => `<option value="update:${escapeHtml(candidate.id)}">${row.candidates.length > 1 ? copy.importUpdateNumbered(candidateIndex + 1) : copy.importUpdate}</option>`).join('');
        return `<div class="word import-entry ${index === preview.rows.length - 1 ? 'import-entry-last' : ''}" style="display:block"><strong>${escapeHtml(card.word)}</strong> <span class="count">${escapeHtml(card.translation)}</span><div class="count">${escapeHtml(card.context)}</div><div class="count">${escapeHtml(card.book === undefined ? copy.importBookOmitted : card.book || copy.noBook)}</div>${warnings.map(text => `<div class="warning">${text}</div>`).join('') || `<div class="count">${copy.createCard}</div>`}<div class="flex import-image-controls" id="import-image-${index}">${this.imageControls(index, row.attachment)}</div><div class="field"><label for="import-choice-${index}">${copy.importAction}</label><select id="import-choice-${index}" class="import-choice" data-change="importChoice" data-choice="${index}"><option value="skip" ${choice === 'skip' ? 'selected' : ''}>${copy.importSkip}</option>${options}<option value="add" ${choice === 'add' ? 'selected' : ''}>${copy.importAdd}</option></select><div id="import-match-${index}" class="count import-match" aria-live="polite"></div></div></div>`;
      }).join('') + `<div class="flex"><button class="btn" data-click="commitImport">${copy.importConfirm}</button><button class="secondary" data-click="cancelImport">${copy.cancel}</button></div></div>`;
    preview.rows.forEach((_, index) => {
      if (choices) field(`import-choice-${index}`).value = choices[index];
      this.updateMatch(index);
    });
    this.updateTargetNotice();
  }

  showChoice(index: number): void {
    this.bulkResult = undefined;
    this.renderBulkResult();
    this.updateMatch(index);
  }

  private updateMatch(index: number): void {
    const row = this.preview?.rows[index];
    const select = document.querySelector<HTMLSelectElement>(`[data-choice="${index}"]`);
    const summary = document.getElementById(`import-match-${index}`);
    if (!row || !select || !summary) return;
    const updating = select.value.startsWith('update:');
    const candidate = updating ? row.candidates.find(card => card.id === select.value.slice(7)) : row.candidates.length === 1 ? row.candidates[0] : undefined;
    summary.innerHTML = candidate ? `<div class="import-match-title">${updating ? copy.importSelectedTarget : copy.importSimilarTarget}</div><div>${escapeHtml(candidate.word)} · ${escapeHtml(candidate.book || copy.noBook)}</div><div>${escapeHtml(candidate.context)}</div>` : '';
  }

  applyBulk(): void {
    if (!this.preview) return;
    const choice = field('bulkChoice').value as BulkChoice;
    const choices = bulkChoices(this.preview, choice);
    choices.forEach((value, index) => {
      const select = document.querySelector<HTMLSelectElement>(`[data-choice="${index}"]`);
      if (select) { select.value = value; this.updateMatch(index); }
    });
    const updated = choices.filter(value => value.startsWith('update:')).length;
    const added = choices.filter(value => value === 'add').length;
    const skipped = choices.filter(value => value === 'skip').length;
    this.bulkResult = { updated, added, skipped, choice };
    this.renderBulkResult();
  }

  private renderBulkResult(): void {
    const result = document.getElementById('importBulkResult');
    if (!result) return;
    const summary = this.bulkResult;
    result.textContent = summary
      ? copy.importBulkResult(summary.updated, summary.added, summary.skipped) +
        (summary.choice === 'update' && summary.skipped ? copy.importBulkSkipped : '')
      : '';
  }

  async commit(): Promise<void> {
    const preview = this.preview;
    if (!preview) return;
    if (this.ui.snapshot().activeLanguage !== preview.language) {
      alert(copy.importSwitchBack(copy.dictionaryNames[learningLanguages[preview.language].pair])); return;
    }
    const choices = preview.rows.map((_, index) => document.querySelector<HTMLSelectElement>(`[data-choice="${index}"]`)?.value || 'skip');
    const counts: ImportCounts = { created: 0, updated: 0, skipped: 0 };
    if (!await this.ui.commit(() => this.ui.commands().importCards(preview, choices, counts))) return;
    this.preview = undefined;
    this.completed = counts;
    this.renderResult();
  }

  private renderResult(): void {
    if (!this.completed) return;
    const { created, updated, skipped } = this.completed;
    element('importPreview').innerHTML = `<div class="panel"><strong>${copy.importDone}</strong><p>${copy.importResult(created, updated, skipped)}</p></div>`;
  }
}
