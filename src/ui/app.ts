import { dictionaryLanguageForPair, learningLanguages, selectableLearningLanguages, type LearningLanguage } from '../domain/learning-languages.js';
import { copy, isUiLocale, pageText, setUiLocale, uiLocale } from '../locales/index.js';
import { VocabularyApplication } from '../application/vocabulary-application.js';
import { openSnapshot, validateSnapshot } from '../domain/snapshot.js';
import type { InterfaceLanguagePreference } from '../infrastructure/interface-language-preference.js';
import type { ThemePreference } from '../infrastructure/theme-preference.js';
import { runWithActivity, paintActivity } from './activity.js';
import { element, field, bindActions, download, errorMessage, readFileText, validateRequiredFields, clearRequiredError, type Action } from './dom.js';
import type { UiContext, Page } from './context.js';
import { HomeScreen } from './screens/home.js';
import { DictionaryScreen } from './screens/dictionary.js';
import { AddScreen } from './screens/add.js';
import { StudyScreen } from './screens/study.js';
import { HelpScreen } from './screens/help.js';
import { CardEditor } from './card-editor.js';
import { BookEditor } from './book-editor.js';
import { showRecovery, closeRecovery } from './recovery.js';
import { renderDictionaryPair } from './study-direction.js';
import { localizePage } from './localize-page.js';

const pages: readonly Page[] = ['home', 'library', 'import', 'study', 'help', 'settings'];
type StudyBook = { id: string; reviewKnown: boolean; language: LearningLanguage };

function pageFromUrl(): Page {
  return pages.find(page => window.location.hash === `#/${page}`) ?? 'home';
}

export function mountApp(
  application: VocabularyApplication,
  theme: ThemePreference,
  languagePreference: InterfaceLanguagePreference
): void {
  setUiLocale(languagePreference.load());
  localizePage();
  const languageSelect = element<HTMLSelectElement>('interfaceLanguage');
  languageSelect.value = uiLocale;
  const ui: UiContext = {
    snapshot: () => application.snapshot,
    commands: () => application.commands,
    commit: async operation => {
      try { await application.commit(operation); }
      catch (error) { alert(copy.saveFailed + errorMessage(error)); return false; }
      render(); return true;
    },
    navigate,
    openCard: id => editor.open(id)
  };
  const home = new HomeScreen(ui), dictionary = new DictionaryScreen(ui), add = new AddScreen(ui);
  const study = new StudyScreen(ui), help = new HelpScreen(ui), editor = new CardEditor(ui), books = new BookEditor(ui);
  let restoring = false;
  const pairSelector = element<HTMLButtonElement>('dictionaryPair');
  const pairValue = element('dictionaryPairValue');
  const pairOptions = element('dictionaryOptions');
  const pairPicker = element('dictionaryPicker');
  function renderPairSelector(): void {
    const activeLanguage = application.snapshot.activeLanguage;
    const pair = selectableLearningLanguages.some(language => language === activeLanguage)
      ? learningLanguages[activeLanguage as typeof selectableLearningLanguages[number]].pair
      : 'cs-ru';
    pairValue.innerHTML = renderDictionaryPair(pair);
    pairSelector.setAttribute('aria-description', copy.dictionaryNames[pair]);
    pairOptions.innerHTML = selectableLearningLanguages.map(language => {
      const optionPair = learningLanguages[language].pair;
      const selected = optionPair === pair;
      return `<button type="button" role="option" id="pair-${optionPair}" class="dictionary-option" data-pair="${optionPair}" aria-selected="${selected}" tabindex="-1" aria-label="${copy.dictionaryNames[optionPair]}">${renderDictionaryPair(optionPair)}</button>`;
    }).join('');
  }
  function closePairOptions(focusTrigger = false): void {
    pairOptions.hidden = true;
    pairSelector.setAttribute('aria-expanded', 'false');
    if (focusTrigger) pairSelector.focus();
  }
  function pairButtons(): HTMLButtonElement[] {
    return [...pairOptions.querySelectorAll<HTMLButtonElement>('button[role=option]:enabled')];
  }
  function openPairOptions(edge?: 'first' | 'last'): void {
    pairOptions.hidden = false;
    pairSelector.setAttribute('aria-expanded', 'true');
    const options = pairButtons();
    const option = edge === 'first' ? options[0] : edge === 'last' ? options.at(-1) :
      options.find(button => button.getAttribute('aria-selected') === 'true') ?? options[0];
    option?.focus();
  }
  async function choosePair(pair: unknown): Promise<void> {
    const language = dictionaryLanguageForPair(pair);
    if (!language || !selectableLearningLanguages.some(choice => choice === language)) return;
    closePairOptions(true);
    if (language === application.snapshot.activeLanguage || document.querySelector('.modalbg.open')) return;
    await runWithActivity(copy.savingDictionary, async () => {
      if (await ui.commit(() => application.commands.changeLanguage(language))) study.reset();
    });
  }
  function render(): void {
    renderPairSelector(); home.render(); dictionary.render(); study.render(); add.updateTargetNotice();
  }
  let currentPage = pageFromUrl();
  function showPage(page: Page): void {
    currentPage = page;
    document.querySelectorAll('.page').forEach(node => node.classList.toggle('active', node.id === page));
    document.querySelectorAll<HTMLButtonElement>('.nav button').forEach(button => {
      const active = button.dataset.p === page;
      button.classList.toggle('active', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
  }
  function navigate(page: Page, studyBook?: StudyBook): void {
    const url = new URL(window.location.href);
    url.hash = page === 'home' ? '' : `/${page}`;
    if (page !== currentPage) window.history.pushState({ studyBook }, '', url);
    else if (page === 'study') window.history.replaceState({ studyBook }, '', url);
    showPage(page);
    if (page === 'study') study.reset(studyBook);
    render(); window.scrollTo(0, 0);
    if (page === 'settings') languageSelect.focus({ preventScroll: true });
  }
  async function load(): Promise<void> {
    try { await application.load(); render(); closeRecovery(); }
    catch (error) { showRecovery(errorMessage(error), () => application.readOriginal(), boot, restore); }
  }
  async function boot(source: HTMLElement | null = null): Promise<void> {
    await runWithActivity(copy.loadingDictionary, load, source);
    if (source && !document.getElementById('storageRecovery')) pairSelector.focus();
  }
  async function loadImport(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0], source = input.closest('label'); if (!file) return; input.value = '';
    try { await runWithActivity(copy.readingFile, report => add.load(file, report), source); }
    catch (error) { await paintActivity(); alert(copy.fileError + errorMessage(error)); }
  }
  async function restore(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0], source = input.closest('label'); if (!file || restoring) return; input.value = '';
    const recovering = !!document.getElementById('storageRecovery'); restoring = true;
    try {
      const incoming = await runWithActivity(copy.readingBackup, async report => {
        const text = await readFileText(file); await report(copy.checkingBackup);
        const snapshot: unknown = JSON.parse(text);
        validateSnapshot(snapshot);
        return openSnapshot(snapshot);
      }, source);
      if (!incoming) return;
      await paintActivity();
      if (!confirm(copy.replaceDictionaries)) return;
      await runWithActivity(copy.restoring, async () => {
        await application.restore(incoming); add.cancel(); study.reset(); render(); closeRecovery();
      }, source);
      if (recovering && !document.getElementById('storageRecovery')) pairSelector.focus();
    } catch (error) { await paintActivity(); alert(copy.restoreFailed + errorMessage(error)); }
    finally { restoring = false; }
  }
  const busy = (message: () => string, action: () => unknown): Action =>
    source => runWithActivity(message(), action, source);
  const submit = (message: () => string, action: () => unknown): Action => (source, event) => {
    if (!validateRequiredFields(source as HTMLFormElement)) return;
    return runWithActivity(message(), action, (event as SubmitEvent).submitter || source.querySelector<HTMLElement>('button[type=submit]'));
  };
  const actions: Record<string, Action> = {
    showPage: source => navigate(source.dataset.page as Page),
    openAllWords: () => {
      field('bookFilter').value = '';
      field('search').value = '';
      navigate('library');
    },
    changeLanguage: () => {
      if (pairSelector.getAttribute('aria-expanded') === 'true') closePairOptions();
      else openPairOptions();
    },
    changeInterfaceLanguage: () => {
      const locale = languageSelect.value;
      if (!isUiLocale(locale) || locale === uiLocale) return;
      const saved = languagePreference.save(locale);
      setUiLocale(locale);
      localizePage();
      render();
      add.localize();
      element('languagePreferenceStatus').textContent = saved ? '' : pageText.languageNotSaved;
    },
    toggleTheme: () => {
      const dark = !document.body.classList.contains('dark');
      try { theme.save(dark); document.body.classList.toggle('dark', dark); }
      catch (error) { alert(copy.themeSaveFailed + errorMessage(error)); }
    },
    newCard: () => editor.create(), openCard: source => editor.open(source.dataset.edit!),
    closeModal: () => editor.close(), saveCard: submit(() => copy.savingCard, () => editor.save()),
    deleteCard: busy(() => copy.deletingCard, () => editor.delete()),
    openBook: source => { home.openBook(Number(source.dataset.bookIndex)); dictionary.render(); },
    studyBook: source => {
      navigate('study', { id: source.dataset.bookId!, reviewKnown: source.dataset.reviewKnown === 'true', language: application.snapshot.activeLanguage });
      const focusTarget = element('studyArea').classList.contains('hidden') ? 'studyBookFilter' : 'studyFace';
      element(focusTarget).focus({ preventScroll: true });
    },
    openBookEditor: () => books.open(), closeBookEditor: () => books.close(), resetBookForm: () => books.reset(),
    editBook: source => books.edit(Number(source.dataset.bookEdit)),
    removeCover: source => books.removeCover(source),
    deleteBook: source => books.deleteBook(Number(source.dataset.bookDelete), source),
    saveBook: submit(() => copy.savingBook, () => books.save()),
    renderLibrary: () => dictionary.render(), flip: () => study.flip(), editCurrent: () => study.editCurrent(),
    selectStudyBook: source => study.selectBook((source as HTMLSelectElement).value),
    selectStudyDirection: source => study.selectDirection(source.dataset.studyDirection === 'reverse' ? 'reverse' : 'forward'),
    toggleStudyMode: () => study.toggleReviewMode(),
    rate: source => runWithActivity(copy.savingReview, () => study.rate(source.dataset.remembered === 'true'), source),
    showImportHelp: () => help.showImportHelp(), downloadImportExample: busy(() => copy.preparingExample, () => help.downloadExample()),
    loadImport: source => loadImport(source as HTMLInputElement),
    chooseImportImage: source => add.chooseImage(Number(source.dataset.row)),
    removeImportImage: source => add.removeImage(Number(source.dataset.row)),
    readImportImage: async source => {
      const input = source as HTMLInputElement;
      const file = input.files?.[0];
      input.value = '';
      if (!file) return;
      try {
        await runWithActivity(copy.importImageReading, () => add.attachImage(Number(input.dataset.row), file));
      } catch (error) {
        alert(errorMessage(error));
      }
    },
    importChoice: source => add.showChoice(Number(source.dataset.choice)),
    applyBulkImport: () => add.applyBulk(), cancelImport: () => add.cancel(),
    commitImport: busy(() => copy.importingCards, () => add.commit()),
    exportData: busy(() => copy.preparingBackup, () => download('moje-slovicka-backup-v03.json', structuredClone(application.snapshot))),
    restoreBackup: source => restore(source as HTMLInputElement)
  };
  bindActions(document, actions);
  document.addEventListener('input', event => {
    const input = event.target;
    if ((input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) &&
        input.form && input.getAttribute('aria-invalid') === 'true') {
      clearRequiredError(input.form);
    }
  });
  for (const label of document.querySelectorAll<HTMLLabelElement>('label.file')) {
    label.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      label.querySelector<HTMLInputElement>('input[type=file]')?.click();
    });
  }
  pairOptions.addEventListener('click', event => {
    const option = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-pair]') : null;
    if (option) void choosePair(option.dataset.pair);
  });
  pairPicker.addEventListener('keydown', event => {
    if (pairSelector.disabled) return;
    if (event.key === 'Escape' && !pairOptions.hidden) {
      event.preventDefault();
      event.stopPropagation();
      closePairOptions(true);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const down = event.key === 'ArrowDown';
      if (pairOptions.hidden || event.target === pairSelector) {
        openPairOptions(down ? 'first' : 'last');
        return;
      }
      const options = pairButtons();
      const current = options.findIndex(option => option === document.activeElement);
      if (current >= 0) options[(current + (down ? 1 : -1) + options.length) % options.length].focus();
    }
  });
  pairPicker.addEventListener('focusout', event => {
    if (event.relatedTarget instanceof Node && !pairPicker.contains(event.relatedTarget)) closePairOptions();
  });
  document.addEventListener('click', event => {
    if (event.target instanceof Node && !pairPicker.contains(event.target) && !pairOptions.hidden) closePairOptions();
  });
  showPage(currentPage);
  window.addEventListener('popstate', event => {
    const page = pageFromUrl();
    showPage(page);
    if (page === 'study') {
      const studyBook: StudyBook | undefined = event.state?.studyBook;
      study.reset(studyBook?.language === application.snapshot.activeLanguage ? studyBook : undefined);
    }
    render();
    window.scrollTo(0, 0);
  });
  element('studyFace').addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); study.flip(); }
  });
  try { if (theme.isDark()) document.body.classList.add('dark'); } catch { /* Theme must not prevent vocabulary recovery. */ }
  void boot();
}
