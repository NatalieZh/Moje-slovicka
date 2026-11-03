import { parseCardFile } from '../../application/card-files.js';
import { createImportPreview, defaultChoice, bulkChoices, type BulkChoice, type ImportPreview, type ImportCounts } from '../../application/import-plan.js';
import type { UiContext } from '../context.js';
import { element, field, escapeHtml } from '../dom.js';
const languageName = { cs: 'Čeština', en: 'English' };

export class AddScreen {
  private preview?: ImportPreview;
  constructor(private readonly ui: UiContext) {}

  async load(file: File, report: (message: string) => Promise<void>): Promise<void> {
    const snapshot = this.ui.snapshot(), language = snapshot.activeLanguage;
    this.cancel();
    const text = await file.text(); await report('Проверяем карточки…');
    this.preview = createImportPreview(parseCardFile(JSON.parse(text)), language, snapshot);
    this.renderPreview();
  }

  cancel(): void { this.preview = undefined; element('importPreview').innerHTML = ''; }

  updateTargetNotice(): void {
    const notice = document.getElementById('importTargetWarning');
    if (!notice || !this.preview) return;
    const mismatch = this.ui.snapshot().activeLanguage !== this.preview.language;
    notice.classList.toggle('hidden', !mismatch);
    notice.textContent = mismatch ? `Этот предпросмотр относится к словарю ${languageName[this.preview.language]}. Для импорта вернитесь к нему или загрузите файл в текущий словарь.` : '';
  }

  private renderPreview(): void {
    const preview = this.preview;
    if (!preview?.rows.length) { element('importPreview').innerHTML = ''; return; }
    const count = preview.rows.filter(row => row.candidates.length).length;
    element('importPreview').innerHTML = '<div class="panel"><h3>Предпросмотр импорта (' + preview.rows.length + ')</h3>' +
      `<p class="notice">Словарь: ${languageName[preview.language]}. Отсутствующие поля сохранят прежние значения; пустая строка очистит поле.</p><p id="importTargetWarning" class="warning hidden" aria-live="polite"></p>` +
      '<p class="notice">Массовое обновление выбирает однозначные совпадения. Проверьте выбранные карточки перед подтверждением. Если вариантов несколько, выберите нужный вручную. Повторы внутри файла по умолчанию пропускаются.</p><div class="field"><label for="bulkChoice">Применить действие ко всем</label><div class="flex"><select id="bulkChoice" style="flex:1;min-width:170px"><option value="update">Обновить совпадения, новые добавить</option><option value="add">Все создать как новые</option><option value="skip">Все пропустить</option></select><button class="secondary" data-click="applyBulkImport">Применить ко всем</button></div></div><p id="importBulkResult" class="notice" aria-live="polite"></p><p class="notice">Найдено совпадений: ' + count + '</p>' +
      preview.rows.map((row, index) => {
        const card = row.fields, choice = defaultChoice(row);
        const warnings: string[] = [];
        if (row.repeatOf !== undefined) warnings.push(`Повтор внутри файла: строка ${row.repeatOf + 1}. Пропустите или явно выберите действие.`);
        if (row.candidates.length) warnings.push(row.exactId ? 'Карточка уже существует. Прогресс при обновлении сохранится.' : 'Есть похожие карточки.');
        const options = row.candidates.map((candidate, candidateIndex) => `<option value="update:${escapeHtml(candidate.id)}">Обновить карточку${row.candidates.length > 1 ? ` №${candidateIndex + 1}` : ''}</option>`).join('');
        return `<div class="word import-entry ${index === preview.rows.length - 1 ? 'import-entry-last' : ''}" style="display:block"><strong>${escapeHtml(card.word)}</strong> <span class="count">${escapeHtml(card.translation)}</span><div class="count">${escapeHtml(card.context)}</div><div class="count">${escapeHtml(card.book === undefined ? 'Книга не указана — при обновлении сохранится' : card.book || 'Без книги')}</div>${warnings.map(text => `<div class="warning">${text}</div>`).join('') || '<div class="count">Новая карточка</div>'}<div class="field"><label for="import-choice-${index}">Действие</label><select id="import-choice-${index}" class="import-choice" data-change="importChoice" data-choice="${index}"><option value="skip" ${choice === 'skip' ? 'selected' : ''}>Пропустить</option>${options}<option value="add" ${choice === 'add' ? 'selected' : ''}>Создать новую карточку</option></select><div id="import-match-${index}" class="count import-match" aria-live="polite"></div></div></div>`;
      }).join('') + '<div class="flex"><button class="btn" data-click="commitImport">Подтвердить импорт</button><button class="secondary" data-click="cancelImport">Отмена</button></div></div>';
    preview.rows.forEach((_, index) => this.showChoice(index));
    this.updateTargetNotice();
  }

  showChoice(index: number): void {
    const bulkResult = document.getElementById('importBulkResult');
    if (bulkResult) bulkResult.textContent = '';
    const row = this.preview?.rows[index];
    const select = document.querySelector<HTMLSelectElement>(`[data-choice="${index}"]`);
    const summary = document.getElementById(`import-match-${index}`);
    if (!row || !select || !summary) return;
    const updating = select.value.startsWith('update:');
    const candidate = updating ? row.candidates.find(card => card.id === select.value.slice(7)) : row.candidates.length === 1 ? row.candidates[0] : undefined;
    summary.innerHTML = candidate ? `<div class="import-match-title">${updating ? 'Будет обновлена карточка' : 'Похожая карточка в словаре'}</div><div>${escapeHtml(candidate.word)} · ${escapeHtml(candidate.book || 'Без книги')}</div><div>${escapeHtml(candidate.context)}</div>` : '';
  }

  applyBulk(): void {
    if (!this.preview) return;
    const choice = field('bulkChoice').value as BulkChoice;
    const choices = bulkChoices(this.preview, choice);
    choices.forEach((value, index) => {
      const select = document.querySelector<HTMLSelectElement>(`[data-choice="${index}"]`);
      if (select) { select.value = value; this.showChoice(index); }
    });
    const updated = choices.filter(value => value.startsWith('update:')).length;
    const added = choices.filter(value => value === 'add').length;
    const skipped = choices.filter(value => value === 'skip').length;
    element('importBulkResult').textContent = `Выбрано: обновить ${updated} · добавить ${added} · пропустить ${skipped}.` +
      (choice === 'update' && skipped ? ' Проверьте пропущенные строки: для похожих вариантов и повторов может потребоваться ручной выбор.' : '');
  }

  async commit(): Promise<void> {
    const preview = this.preview;
    if (!preview) return;
    if (this.ui.snapshot().activeLanguage !== preview.language) {
      alert(`Предпросмотр относится к словарю ${languageName[preview.language]}. Вернитесь к нему перед импортом.`); return;
    }
    const choices = preview.rows.map((_, index) => document.querySelector<HTMLSelectElement>(`[data-choice="${index}"]`)?.value || 'skip');
    const counts: ImportCounts = { created: 0, updated: 0, skipped: 0 };
    if (!await this.ui.commit(() => this.ui.commands().importCards(preview, choices, counts))) return;
    this.preview = undefined;
    element('importPreview').innerHTML = `<div class="panel"><strong>Импорт завершён</strong><p>Добавлено: ${counts.created} · Обновлено: ${counts.updated} · Пропущено: ${counts.skipped}</p></div>`;
  }
}
