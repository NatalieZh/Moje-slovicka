import { copy, uiLocale } from '../locales/index.js';
import { learningLanguages } from '../domain/learning-languages.js';
import { imageAccept, imageStatus } from '../domain/media.js';
import { CardPartPicker } from './card-part-picker.js';
import { readImage } from './image-upload.js';
import type { CardFields } from '../application/vocabulary-commands.js';
import type { UiContext } from './context.js';
import { element, field, errorMessage, clearRequiredError } from './dom.js';
const fields = { word: 'eWord', lemma: 'eLemma', translation: 'eTranslation', context: 'eContext', gender: 'eGender', book: 'eBook', note: 'eNote' } as const;

type ImageDraft = { src: string; name: string; bytes?: number };

function storedImageDraft(src: string): ImageDraft {
  let bytes: number | undefined;
  try { bytes = atob(src.slice(src.indexOf(',') + 1)).length; }
  catch { /* Older imports can lack a usable size. */ }
  return { src, name: copy.storedCardImage, bytes };
}

export class CardEditor {
  private readonly part = new CardPartPicker();
  private readonly file = element<HTMLInputElement>('imageUpload');
  private readonly imageUrl = field('eImage');
  private readonly upload = element<HTMLButtonElement>('cardImageUpload');
  private readonly replace = element<HTMLButtonElement>('cardImageReplace');
  private readonly imageError = element('cardImageError');
  private initialPart = '';
  private initialImage = '';
  private initialImageInput = '';
  private hadEmbeddedImage = false;
  private draftImage?: ImageDraft;
  private imageRead?: Promise<void>;

  constructor(private readonly ui: UiContext) {
    this.file.accept = imageAccept('card');
    this.upload.addEventListener('click', () => this.file.click());
    this.replace.addEventListener('click', () => this.file.click());
    this.file.addEventListener('change', () => {
      const file = this.file.files?.[0];
      this.file.value = '';
      if (file) this.selectImage(file);
    });
    this.imageUrl.addEventListener('input', () => {
      this.clearImageDraft();
      this.renderImage();
    });
    element('cardImageRemove').addEventListener('click', () => {
      this.clearImageDraft();
      this.renderImage();
      this.upload.focus();
    });
  }

  private clearImageDraft(): void {
    this.imageRead = undefined;
    this.draftImage = undefined;
    this.imageError.textContent = '';
  }

  private selectImage(file: File): void {
    this.imageError.textContent = '';
    const request = readImage(file, 'card').then(src => {
      if (!src || this.imageRead !== request) return;
      this.draftImage = { src, name: file.name, bytes: file.size };
      this.imageUrl.value = '';
      const uploadWasFocused = document.activeElement === this.upload;
      this.renderImage();
      if (uploadWasFocused) this.replace.focus({ preventScroll: true });
    }).catch(error => {
      if (this.imageRead === request) this.imageError.textContent = errorMessage(error) + '. ' + copy.cardImageRetry;
    });
    this.imageRead = request;
  }

  private renderImage(): void {
    const draft = this.draftImage;
    element('cardImageEmpty').hidden = Boolean(draft);
    element('cardImagePreview').hidden = !draft;
    const showsUnsupportedImage = !draft && this.imageUrl.value === this.initialImageInput
      && imageStatus(this.initialImage, 'card') === 'unsupported';
    element('storedImageNotice').classList.toggle('hidden', !showsUnsupportedImage);
    const thumbnail = element<HTMLImageElement>('cardImageThumbnail');
    if (!draft) {
      thumbnail.removeAttribute('src');
      return;
    }
    thumbnail.src = draft.src;
    const name = element('cardImageName');
    name.textContent = draft.name;
    name.title = draft.name;
    const bytes = draft.bytes;
    const sizeFormat = new Intl.NumberFormat(uiLocale, { maximumFractionDigits: 1 });
    element('cardImageSize').textContent = bytes === undefined ? '' : bytes < 1000
      ? copy.cardImageBytes(sizeFormat.format(bytes)) : copy.cardImageKilobytes(sizeFormat.format(bytes / 1000));
  }

  private fill(card: Partial<CardFields>): void {
    clearRequiredError(element<HTMLFormElement>('editForm'));
    const { locale, translation } = learningLanguages[this.ui.snapshot().activeLanguage];
    for (const id of ['eWord', 'eLemma', 'eContext']) element(id).lang = locale;
    element('eTranslation').lang = translation;
    for (const [key, id] of Object.entries(fields)) field(id).value = card[key as keyof typeof fields] || '';
    this.initialPart = card.partOfSpeech ?? '';
    this.part.reset(this.initialPart);
    this.initialImage = card.image ?? '';
    this.clearImageDraft();
    this.file.value = '';
    this.hadEmbeddedImage = /^data:/i.test(this.initialImage) && imageStatus(this.initialImage, 'card') === 'supported';
    this.draftImage = this.hadEmbeddedImage ? storedImageDraft(this.initialImage) : undefined;
    this.imageUrl.value = this.hadEmbeddedImage ? '' : this.initialImage;
    this.initialImageInput = this.imageUrl.value;
    this.renderImage();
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
  close(): void {
    this.part.close();
    this.clearImageDraft();
    element('modalBg').classList.remove('open');
  }

  async save(): Promise<void> {
    await this.imageRead;
    const language = this.ui.snapshot().activeLanguage;
    const data: CardFields = { word: field('eWord').value.trim(), translation: field('eTranslation').value.trim(), context: field('eContext').value.trim() };
    for (const [key, id] of Object.entries(fields)) data[key as keyof typeof fields] = field(id).value.trim();
    if (!data.word || !data.translation || !data.context) return;
    const id = field('editId').value;
    if (this.part.value !== this.initialPart) data.partOfSpeech = this.part.value;
    if (this.draftImage && this.draftImage.src !== this.initialImage) data.image = this.draftImage.src;
    if (!this.draftImage && (this.hadEmbeddedImage || this.imageUrl.value !== this.initialImageInput)) {
      data.image = this.imageUrl.value.trim();
    }
    if (await this.ui.commit(() => this.ui.commands().saveCard(language, id, data))) this.close();
  }
  async delete(): Promise<void> {
    const snapshot = this.ui.snapshot(), language = snapshot.activeLanguage, id = field('editId').value;
    const card = snapshot.languages[language].cards.find(card => card.id === id);
    if (!card || !confirm(copy.confirmCardDelete(card.word))) return;
    if (await this.ui.commit(() => this.ui.commands().deleteCard(language, id))) this.close();
  }
}
