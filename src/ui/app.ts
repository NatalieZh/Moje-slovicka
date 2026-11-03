import { VocabularyApplication } from '../application/vocabulary-application.js';
import { validateSnapshot } from '../domain/snapshot.js';
import type { ThemePreference } from '../infrastructure/theme-preference.js';
import { runWithActivity, paintActivity } from './activity.js';
import { element, bindActions, download, errorMessage, type Action } from './dom.js';
import type { UiContext, Page } from './context.js';
import { HomeScreen } from './screens/home.js';
import { DictionaryScreen } from './screens/dictionary.js';
import { AddScreen } from './screens/add.js';
import { StudyScreen } from './screens/study.js';
import { HelpScreen } from './screens/help.js';
import { CardEditor } from './card-editor.js';
import { BookEditor } from './book-editor.js';
import { showRecovery, closeRecovery } from './recovery.js';

export function mountApp(application: VocabularyApplication, theme: ThemePreference): void {
  const ui: UiContext = {
    snapshot: () => application.snapshot,
    commands: () => application.commands,
    commit: async operation => {
      try { await application.commit(operation); }
      catch (error) { alert('Не удалось сохранить данные. Изменения не применены. ' + errorMessage(error)); return false; }
      render(); return true;
    },
    navigate,
    openCard: id => editor.open(id)
  };
  const home = new HomeScreen(ui), dictionary = new DictionaryScreen(ui), add = new AddScreen(ui);
  const study = new StudyScreen(ui), help = new HelpScreen(ui), editor = new CardEditor(ui), books = new BookEditor(ui);
  let restoring = false;
  function render(): void { home.render(); dictionary.render(); study.render(); add.updateTargetNotice(); }
  function navigate(page: Page): void {
    document.querySelectorAll('.page').forEach(node => node.classList.toggle('active', node.id === page));
    document.querySelectorAll<HTMLElement>('.nav button').forEach(node => node.classList.toggle('active', node.dataset.p === page));
    if (page === 'study') study.reset();
    render(); window.scrollTo(0, 0);
  }
  async function load(): Promise<void> {
    try { await application.load(); render(); closeRecovery(); }
    catch (error) { showRecovery(errorMessage(error), () => application.readOriginal(), boot, restore); }
  }
  async function boot(source: HTMLElement | null = null): Promise<void> {
    await runWithActivity('Загружаем словарь…', load, source);
    if (source && !document.getElementById('storageRecovery')) element('langBtn').focus();
  }
  async function loadImport(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0], source = input.closest('label'); if (!file) return; input.value = '';
    try { await runWithActivity('Читаем файл…', report => add.load(file, report), source); }
    catch (error) { await paintActivity(); alert('Ошибка файла: ' + errorMessage(error)); }
  }
  async function restore(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0], source = input.closest('label'); if (!file || restoring) return; input.value = '';
    const recovering = !!document.getElementById('storageRecovery'); restoring = true;
    try {
      const incoming = await runWithActivity('Читаем резервную копию…', async report => {
        const text = await file.text(); await report('Проверяем резервную копию…');
        const snapshot: unknown = JSON.parse(text); validateSnapshot(snapshot); return snapshot;
      }, source);
      if (!incoming) return;
      await paintActivity();
      if (!confirm('Заменить все локальные словари содержимым резервной копии?')) return;
      await runWithActivity('Восстанавливаем данные…', async () => {
        await application.restore(incoming); add.cancel(); study.reset(); render(); closeRecovery();
      }, source);
      if (recovering && !document.getElementById('storageRecovery')) element('langBtn').focus();
    } catch (error) { await paintActivity(); alert('Не удалось восстановить: ' + errorMessage(error)); }
    finally { restoring = false; }
  }
  const busy = (message: string, action: () => unknown): Action => source => runWithActivity(message, action, source);
  const submit = (message: string, action: () => unknown): Action => (source, event) =>
    runWithActivity(message, action, (event as SubmitEvent).submitter || source.querySelector<HTMLElement>('button[type=submit]'));
  const actions: Record<string, Action> = {
    showPage: source => navigate(source.dataset.page as Page),
    changeLanguage: busy('Сохраняем язык…', async () => {
      const language = application.snapshot.activeLanguage === 'cs' ? 'en' : 'cs';
      if (await ui.commit(() => application.commands.changeLanguage(language))) { study.reset(); study.render(); }
    }),
    toggleTheme: () => {
      const dark = !document.body.classList.contains('dark');
      try { theme.save(dark); document.body.classList.toggle('dark', dark); }
      catch (error) { alert('Не удалось сохранить тему: ' + errorMessage(error)); }
    },
    newCard: () => editor.create(), openCard: source => editor.open(source.dataset.edit!),
    closeModal: () => editor.close(), saveCard: submit('Сохраняем карточку…', () => editor.save()),
    deleteCard: busy('Удаляем карточку…', () => editor.delete()),
    openBook: source => { home.openBook(Number(source.dataset.bookIndex)); dictionary.render(); },
    openBookEditor: () => books.open(), closeBookEditor: () => books.close(), resetBookForm: () => books.reset(),
    editBook: source => books.edit(Number(source.dataset.bookEdit)),
    removeCover: source => runWithActivity('Убираем обложку…', () => books.removeCover(Number(source.dataset.bookCoverRemove)), source),
    saveBook: submit('Сохраняем книгу…', () => books.save()),
    renderLibrary: () => dictionary.render(), flip: () => study.flip(), editCurrent: () => study.editCurrent(),
    rate: source => runWithActivity('Сохраняем ответ…', () => study.rate(source.dataset.remembered === 'true'), source),
    showImportHelp: () => help.showImportHelp(), downloadImportExample: busy('Готовим пример файла…', () => help.downloadExample()),
    loadImport: source => loadImport(source as HTMLInputElement),
    importChoice: source => add.showChoice(Number(source.dataset.choice)),
    applyBulkImport: () => add.applyBulk(), cancelImport: () => add.cancel(),
    commitImport: busy('Импортируем карточки…', () => add.commit()),
    exportData: busy('Готовим резервную копию…', () => download('moje-slovicka-backup-v03.json', structuredClone(application.snapshot))),
    restoreBackup: source => restore(source as HTMLInputElement)
  };
  bindActions(document, actions);
  element('studyFace').addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); study.flip(); }
  });
  try { if (theme.isDark()) document.body.classList.add('dark'); } catch { /* Theme must not prevent vocabulary recovery. */ }
  void boot();
}
