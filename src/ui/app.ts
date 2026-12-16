import { nextLearningLanguage } from '../domain/learning-languages.js';
import { copy } from '../locales/index.js';
import { VocabularyApplication } from '../application/vocabulary-application.js';
import { validateSnapshot } from '../domain/snapshot.js';
import type { ThemePreference } from '../infrastructure/theme-preference.js';
import { runWithActivity, paintActivity } from './activity.js';
import { element, field, bindActions, download, errorMessage, type Action } from './dom.js';
import type { UiContext, Page } from './context.js';
import { HomeScreen } from './screens/home.js';
import { DictionaryScreen } from './screens/dictionary.js';
import { AddScreen } from './screens/add.js';
import { StudyScreen } from './screens/study.js';
import { HelpScreen } from './screens/help.js';
import { CardEditor } from './card-editor.js';
import { BookEditor } from './book-editor.js';
import { showRecovery, closeRecovery } from './recovery.js';

const pages: readonly Page[] = ['home', 'library', 'import', 'study', 'help'];
type StudyBook = { id: string; reviewKnown: boolean };

function pageFromUrl(): Page {
  return pages.find(page => window.location.hash === `#/${page}`) ?? 'home';
}

export function mountApp(application: VocabularyApplication, theme: ThemePreference): void {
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
  function render(): void { home.render(); dictionary.render(); study.render(); add.updateTargetNotice(); }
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
  }
  async function load(): Promise<void> {
    try { await application.load(); render(); closeRecovery(); }
    catch (error) { showRecovery(errorMessage(error), () => application.readOriginal(), boot, restore); }
  }
  async function boot(source: HTMLElement | null = null): Promise<void> {
    await runWithActivity(copy.loadingDictionary, load, source);
    if (source && !document.getElementById('storageRecovery')) element('langBtn').focus();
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
        const text = await file.text(); await report(copy.checkingBackup);
        const snapshot: unknown = JSON.parse(text); validateSnapshot(snapshot); return snapshot;
      }, source);
      if (!incoming) return;
      await paintActivity();
      if (!confirm(copy.replaceDictionaries)) return;
      await runWithActivity(copy.restoring, async () => {
        await application.restore(incoming); add.cancel(); study.reset(); render(); closeRecovery();
      }, source);
      if (recovering && !document.getElementById('storageRecovery')) element('langBtn').focus();
    } catch (error) { await paintActivity(); alert(copy.restoreFailed + errorMessage(error)); }
    finally { restoring = false; }
  }
  const busy = (message: string, action: () => unknown): Action => source => runWithActivity(message, action, source);
  const submit = (message: string, action: () => unknown): Action => (source, event) =>
    runWithActivity(message, action, (event as SubmitEvent).submitter || source.querySelector<HTMLElement>('button[type=submit]'));
  const actions: Record<string, Action> = {
    showPage: source => navigate(source.dataset.page as Page),
    openAllWords: () => {
      field('bookFilter').value = '';
      field('search').value = '';
      navigate('library');
    },
    changeLanguage: busy(copy.savingLanguage, async () => {
      const language = nextLearningLanguage(application.snapshot.activeLanguage);
      if (await ui.commit(() => application.commands.changeLanguage(language))) { study.reset(); study.render(); }
    }),
    toggleTheme: () => {
      const dark = !document.body.classList.contains('dark');
      try { theme.save(dark); document.body.classList.toggle('dark', dark); }
      catch (error) { alert(copy.themeSaveFailed + errorMessage(error)); }
    },
    newCard: () => editor.create(), openCard: source => editor.open(source.dataset.edit!),
    closeModal: () => editor.close(), saveCard: submit(copy.savingCard, () => editor.save()),
    deleteCard: busy(copy.deletingCard, () => editor.delete()),
    openBook: source => { home.openBook(Number(source.dataset.bookIndex)); dictionary.render(); },
    studyBook: source => {
      navigate('study', { id: source.dataset.bookId!, reviewKnown: source.dataset.reviewKnown === 'true' });
      const focusTarget = element('studyArea').classList.contains('hidden') ? 'studyBookFilter' : 'studyFace';
      element(focusTarget).focus({ preventScroll: true });
    },
    openBookEditor: () => books.open(), closeBookEditor: () => books.close(), resetBookForm: () => books.reset(),
    editBook: source => books.edit(Number(source.dataset.bookEdit)),
    removeCover: source => books.removeCover(source),
    deleteBook: source => books.deleteBook(Number(source.dataset.bookDelete), source),
    saveBook: submit(copy.savingBook, () => books.save()),
    renderLibrary: () => dictionary.render(), flip: () => study.flip(), editCurrent: () => study.editCurrent(),
    selectStudyBook: source => study.selectBook((source as HTMLSelectElement).value),
    selectStudyDirection: source => study.selectDirection(source.dataset.studyDirection === 'reverse' ? 'reverse' : 'forward'),
    toggleStudyMode: () => study.toggleReviewMode(),
    rate: source => runWithActivity(copy.savingReview, () => study.rate(source.dataset.remembered === 'true'), source),
    showImportHelp: () => help.showImportHelp(), downloadImportExample: busy(copy.preparingExample, () => help.downloadExample()),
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
    commitImport: busy(copy.importingCards, () => add.commit()),
    exportData: busy(copy.preparingBackup, () => download('moje-slovicka-backup-v03.json', structuredClone(application.snapshot))),
    restoreBackup: source => restore(source as HTMLInputElement)
  };
  bindActions(document, actions);
  showPage(currentPage);
  window.addEventListener('popstate', event => {
    const page = pageFromUrl();
    showPage(page);
    if (page === 'study') study.reset(event.state?.studyBook);
    render();
    window.scrollTo(0, 0);
  });
  element('studyFace').addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); study.flip(); }
  });
  try { if (theme.isDark()) document.body.classList.add('dark'); } catch { /* Theme must not prevent vocabulary recovery. */ }
  void boot();
}
