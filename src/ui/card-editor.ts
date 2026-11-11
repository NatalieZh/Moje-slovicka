import { copy } from '../locales/index.js';
import { imageAccept, imageStatus } from '../domain/media.js';
import { readImage } from './image-upload.js';
import type { CardFields } from '../application/vocabulary-commands.js';
import type { UiContext } from './context.js';
import { element, field, errorMessage } from './dom.js';
const fields = { word: 'eWord', lemma: 'eLemma', translation: 'eTranslation', context: 'eContext', partOfSpeech: 'ePart', gender: 'eGender', book: 'eBook', note: 'eNote', image: 'eImage' } as const;
export class CardEditor {
  private initialImageInput = '';
  constructor(private readonly ui: UiContext) {
    element<HTMLInputElement>('imageUpload').accept = imageAccept('card');
  }
  private fill(card: Partial<CardFields>): void {
    for (const [key, id] of Object.entries(fields)) field(id).value = card[key as keyof CardFields] || '';
    field('imageUpload').value = '';
    this.initialImageInput = field('eImage').value;
    element('storedImageNotice').classList.toggle('hidden', imageStatus(card.image, 'card') !== 'unsupported');
  }
  open(id: string): void {
    const snapshot = this.ui.snapshot(), card = snapshot.languages[snapshot.activeLanguage].cards.find(card => card.id === id);
    if (!card) return;
    element('modalTitle').textContent = copy.editCard; field('editId').value = id;
    this.fill(card); element('deleteBtn').classList.remove('hidden'); element('modalBg').classList.add('open');
  }
  create(): void {
    this.fill({}); field('editId').value = ''; element('modalTitle').textContent = copy.createCard;
    element('deleteBtn').classList.add('hidden'); element('modalBg').classList.add('open');
  }
  close(): void { element('modalBg').classList.remove('open'); }
  async save(): Promise<void> {
    const language = this.ui.snapshot().activeLanguage;
    const data: CardFields = { word: field('eWord').value.trim(), translation: field('eTranslation').value.trim(), context: field('eContext').value.trim() };
    for (const [key, id] of Object.entries(fields)) data[key as keyof CardFields] = field(id).value.trim();
    const id = field('editId').value;
    if (id && field('eImage').value === this.initialImageInput) delete data.image;
    if (!data.word || !data.translation || !data.context) return;
    try { const image = await readImage(element<HTMLInputElement>('imageUpload').files?.[0], 'card'); if (image) data.image = image; }
    catch (error) { alert(errorMessage(error)); return; }
    if (await this.ui.commit(() => this.ui.commands().saveCard(language, id, data))) this.close();
  }
  async delete(): Promise<void> {
    const snapshot = this.ui.snapshot(), language = snapshot.activeLanguage, id = field('editId').value;
    const card = snapshot.languages[language].cards.find(card => card.id === id);
    if (!card || !confirm(copy.confirmCardDelete(card.word))) return;
    if (await this.ui.commit(() => this.ui.commands().deleteCard(language, id))) this.close();
  }
}
