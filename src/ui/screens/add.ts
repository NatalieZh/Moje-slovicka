import type { Card } from '../../domain/snapshot.js';
import type { CardFields, ImportCounts } from '../../application/vocabulary-commands.js';
import { parseCards, normalized, importMatch } from '../../application/card-files.js';
import type { UiContext } from '../context.js';
import { element, field, escapeHtml } from '../dom.js';
export class AddScreen {
  private pending: CardFields[] = [];
  constructor(private readonly ui: UiContext) {}
  private match(card: CardFields): Card | undefined {
    const snapshot = this.ui.snapshot();
    return importMatch(snapshot.languages[snapshot.activeLanguage].cards, card);
  }
  async load(file: File, report: (message: string) => Promise<void>): Promise<void> {
    const text = await file.text(); await report('Проверяем карточки…');
    this.pending = parseCards(JSON.parse(text)); this.renderPreview();
  }
  cancel(): void { this.pending = []; this.renderPreview(); }
  renderPreview(): void {
    if (!this.pending.length) { element('importPreview').innerHTML = ''; return; }
    const seen = new Set<string>(), count = this.pending.filter(card => this.match(card)).length;
    element('importPreview').innerHTML = '<div class="panel"><h3>Предпросмотр импорта (' + this.pending.length + ')</h3><p class="notice">Массовое действие можно применить ко всем карточкам, а затем поправить отдельные строки. «Обновить» действует только для найденных совпадений; новые слова будут добавлены.</p><div class="field"><label for="bulkChoice">Применить действие ко всем</label><div class="flex"><select id="bulkChoice" style="flex:1;min-width:170px"><option value="update">Обновить совпадения, новые добавить</option><option value="add">Все создать как новые</option><option value="skip">Все пропустить</option></select><button class="secondary" data-click="applyBulkImport">Применить ко всем</button></div></div><p class="notice">Найдено совпадений: ' + count + '</p>' + this.pending.map((card, index) => {
      const duplicate = this.match(card), key = normalized(card), batchDuplicate = seen.has(key); seen.add(key);
      return `<div class="word import-entry ${index === this.pending.length - 1 ? 'import-entry-last' : ''}" style="display:block"><strong>${escapeHtml(card.word)}</strong> <span class="count">${escapeHtml(card.translation)}</span><div class="count">${escapeHtml(card.context)}</div><div class="count">${escapeHtml(card.book || 'Без книги')}</div>${duplicate || batchDuplicate ? `<div class="warning">${batchDuplicate ? 'Повтор внутри файла' : 'Похожая карточка уже существует'}</div>` : '<div class="count">Новая карточка</div>'}<div class="field"><label>Действие</label><select class="import-choice" data-choice="${index}"><option value="skip" ${duplicate ? 'selected' : ''}>Пропустить</option>${duplicate ? `<option value="update:${escapeHtml(duplicate.id)}">Обновить существующую (сохранить прогресс)</option>` : ''}<option value="add" ${duplicate ? '' : 'selected'}>Создать новую карточку</option></select></div></div>`;
    }).join('') + '<div class="flex"><button class="btn" data-click="commitImport">Подтвердить импорт</button><button class="secondary" data-click="cancelImport">Отмена</button></div></div>';
  }
  applyBulk(): void {
    const choice = field('bulkChoice').value || 'update';
    this.pending.forEach((card, index) => {
      const select = document.querySelector<HTMLSelectElement>(`[data-choice="${index}"]`); if (!select) return;
      const match = this.match(card); select.value = choice === 'update' ? (match ? 'update:' + match.id : 'add') : choice;
    });
  }
  async commit(): Promise<void> {
    const language = this.ui.snapshot().activeLanguage, incoming = this.pending;
    const choices = incoming.map((_, index) => document.querySelector<HTMLSelectElement>(`[data-choice="${index}"]`)?.value || 'add');
    const counts: ImportCounts = { created: 0, updated: 0, skipped: 0 };
    if (!await this.ui.commit(() => this.ui.commands().importCards(language, incoming, choices, counts))) return;
    this.pending = [];
    element('importPreview').innerHTML = `<div class="panel"><strong>Импорт завершён</strong><p>Добавлено: ${counts.created} · Обновлено: ${counts.updated} · Пропущено: ${counts.skipped}</p></div>`;
  }
}
