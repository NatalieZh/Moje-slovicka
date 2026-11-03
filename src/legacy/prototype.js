import { runWithActivity, paintActivity } from '../ui/activity.js';
import { validateSnapshot } from '../domain/snapshot.js';
import { LocalStorageRepository } from '../infrastructure/local-storage-repository.js';
import { VocabularySession } from '../application/vocabulary-session.js';
import { dictionaryBase, dictionaryHead, dictionarySubline } from '../domain/card-display.js';

// Temporary compatibility boundary: retain the v0.4.18 behavior while extracting modules.
export function mountPrototype() {

const SAMPLE=[{word:'rozpačitě',lemma:'rozpačitý',translation:'смущённо, неловко',context:'Zůstala stát a rozpačitě se usmála.',partOfSpeech:'příslovce',book:'Примеры из чтения',note:'Наречие от rozpačitý.'},{word:'židli',lemma:'židle',gender:'ta',translation:'стул',context:'Posadila se na starou židli u okna.',partOfSpeech:'podstatné jméno',book:'Примеры из чтения'},{word:'povzdechla si',lemma:'povzdechnout si',translation:'вздохнула',context:'Tiše si povzdechla a zavřela knihu.',book:'Примеры из чтения'}];
const FIELDS=['word','lemma','translation','context','partOfSpeech','gender','book','note','image'];function uid(){return globalThis.crypto?.randomUUID?.()||('card-'+Date.now()+'-'+Math.random().toString(36).slice(2))}// Data-source boundary: UI never calls a browser database directly.
class JsonImportExportService {
  static parseCards(obj) {
    const arr=Array.isArray(obj)?obj:obj?.cards;
    if(!Array.isArray(arr)) throw Error('Нужен массив cards');
    if(arr.some(c=>!c||typeof c.word!=='string'||!c.word.trim()||typeof c.translation!=='string'||!c.translation.trim()||typeof c.context!=='string'||!c.context.trim())) throw Error('У каждой карточки нужны word, translation и context');
    return arr.map(c=>Object.fromEntries(FIELDS.map(k=>[k,typeof c[k]==='string'?c[k]:''])));
  }
  static backup(snapshot) { return structuredClone(snapshot); }
}
const repository = new LocalStorageRepository({
  getItem: key => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value)
}, SAMPLE, uid);
let db,session;
async function boot(event){const source=event?.currentTarget||null;await runWithActivity('Загружаем словарь…',loadVocabulary,source);if(source&&!document.getElementById('storageRecovery'))$('langBtn').focus()}
async function loadVocabulary(){
  try {
    db=await repository.load();ensureBooks();session=new VocabularySession(repository,db);
    render();
    const recovery=document.getElementById('storageRecovery');
    recovery?.close();recovery?.remove();
  } catch(e) {showLoadError(e.message)}
}
function showLoadError(message){
  document.getElementById('storageRecovery')?.remove();
  const panel=document.createElement('dialog');panel.id='storageRecovery';panel.className='modal recovery-dialog';
  panel.setAttribute('aria-labelledby','storageRecoveryTitle');panel.setAttribute('aria-describedby','storageRecoveryDescription');
  panel.setAttribute('aria-modal','true');panel.addEventListener('cancel',event=>event.preventDefault());
  panel.innerHTML='<h2 id="storageRecoveryTitle">Не удалось загрузить словарь</h2><p id="storageRecoveryDescription">Сохранённые данные не заменены. Можно сохранить исходное содержимое в файл, повторить загрузку или восстановить проверенную резервную копию.</p><p class="notice">'+escapeHtml(message)+'</p>';
  const raw=document.createElement('button');raw.className='secondary';raw.textContent='Сохранить исходные данные';
  raw.onclick=()=>runWithActivity('Готовим исходные данные…',()=>{try{const value=repository.readOriginal();if(value===null){alert('Сохранённых данных нет');return}const url=URL.createObjectURL(new Blob([value],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='moje-slovicka-recovery.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}catch(e){alert('Не удалось прочитать данные: '+e.message)}},raw);
  const retry=document.createElement('button');retry.className='secondary';retry.textContent='Повторить загрузку';retry.onclick=boot;
  const label=document.createElement('label');label.className='file';label.textContent='Восстановить резервную копию ';
  label.tabIndex=0;label.setAttribute('role','button');label.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();input.click()}};
  const input=document.createElement('input');input.type='file';input.accept='.json,application/json';input.onchange=restoreBackup;label.append(input);
  const actions=document.createElement('div');actions.className='flex';actions.append(raw,retry,label);panel.append(actions);document.body.append(panel);
  panel.addEventListener('keydown',event=>{
    if(event.key!=='Tab')return;
    const controls=[raw,retry,label],index=controls.indexOf(document.activeElement);
    if(event.shiftKey&&index<=0){event.preventDefault();label.focus()}
    else if(!event.shiftKey&&(index===controls.length-1||index===-1)){event.preventDefault();raw.focus()}
  });
  panel.showModal();retry.focus();
}
let studyIndex=0,flipped=false,pending=[];const $=id=>document.getElementById(id),escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));function active(){return db.languages[db.activeLanguage].cards}
function ensureBooks(snapshot=db){for(const lang of ['cs','en']){const data=snapshot.languages[lang];if(!Array.isArray(data.books))data.books=[];for(const c of data.cards){const name=(c.book||'').trim();if(name&&!data.books.some(b=>b.title===name))data.books.push({id:uid(),title:name,author:'',cover:''})}}}
function books(){return db.languages[db.activeLanguage].books}
function bookByTitle(t){return books().find(b=>b.title===t)}
function defaultBookPlaceholder(){return `<svg viewBox="0 0 48 64" width="30" height="40" aria-hidden="true"><rect x="8" y="6" width="30" height="50" rx="5" fill="none" stroke="#34473e" stroke-width="2.4"/><path d="M14 18h18M14 26h16M14 34h18M14 42h12" stroke="#34473e" stroke-width="2.4" stroke-linecap="round" opacity=".85"/><path d="M8 10c-2 0-3 1.5-3 3.5v35C5 51 6 52 8 52" fill="none" stroke="#34473e" stroke-width="2.4" stroke-linecap="round"/></svg>`}function coverHtml(b){const url=bookByTitle(b)?.cover||'';return url&&/^data:image\/(png|jpeg|webp);base64,/i.test(url)?`<img src="${escapeHtml(url)}" alt="Обложка ${escapeHtml(b)}">`:defaultBookPlaceholder()}
function openBookEditor(){ensureBooks();resetBookForm();renderBookEditor();$('bookModalBg').classList.add('open')}
function closeBookEditor(){$('bookModalBg').classList.remove('open')}
function resetBookForm(){$('bookEditForm').reset();$('oldBookName').value='';$('bookCoverPreview').textContent=''}
function renderBookEditor(){const data=books();$('bookEditorList').innerHTML=data.map((b,i)=>`<div class="book-manage-row"><span class="book-cover-placeholder">${b.cover?`<img class="book-cover-small" src="${escapeHtml(b.cover)}" alt="">`:defaultBookPlaceholder()}</span><strong>${escapeHtml(b.title)}<br><small class="muted">${escapeHtml(b.author||'')}</small></strong><div class="book-editor-actions"><button class="secondary" type="button" data-book-edit="${i}">Изменить</button><button class="secondary danger" type="button" data-book-cover-remove="${i}" title="Убрать обложку">×</button></div></div>`).join('')||'<p class="notice">Пока нет книг — можно добавить первую.</p>';$('bookEditorList').querySelectorAll('[data-book-edit]').forEach(b=>b.onclick=()=>{const x=data[+b.dataset.bookEdit];$('oldBookName').value=x.title;$('bookName').value=x.title;$('bookAuthor').value=x.author||'';$('bookCoverFile').value='';$('bookCoverPreview').textContent=x.cover?'Обложка уже загружена. Новая заменит существующую.':'Обложки ещё нет.'});$('bookEditorList').querySelectorAll('[data-book-cover-remove]').forEach(b=>b.onclick=async()=>{let x=data[+b.dataset.bookCoverRemove];if(!x.cover||!confirm('Убрать обложку книги «'+x.title+'»?'))return;return runWithActivity('Убираем обложку…',async()=>{const language=db.activeLanguage;if(await updateData(draft=>{draft.languages[language].books.find(book=>book.id===x.id).cover=''}))renderBookEditor()},b)})}
async function saveBookAction(e){
  e.preventDefault();const language=db.activeLanguage,title=$('bookName').value.trim(),old=$('oldBookName').value,author=$('bookAuthor').value.trim();
  if(!title)return;
  if(books().some(x=>x.title.toLowerCase()===title.toLowerCase()&&x.title!==old)){alert('Книга с таким названием уже существует');return}
  const file=$('bookCoverFile').files[0];let cover=null;
  if(file){if(!['image/png','image/jpeg','image/webp'].includes(file.type)){alert('Допустимы только PNG, JPG и WebP');return}try{cover=await readImage(file)}catch(err){alert(err.message);return}}
  if(await updateData(draft=>{
    const entries=(draft.languages[language].books??=[]);let entry=old?entries.find(book=>book.title===old):null;
    if(!entry)entries.push({id:uid(),title,author,cover:cover||''});
    else {entry.title=title;entry.author=author;if(cover)entry.cover=cover;if(old!==title)draft.languages[language].cards.forEach(c=>{if(c.book===old)c.book=title})}
  })){resetBookForm();renderBookEditor()}
}
async function updateData(change){
  let committed;
  try {committed=await session.update(draft=>{change(draft);ensureBooks(draft)})}
  catch(e){alert('Не удалось сохранить данные. Изменения не применены. '+e.message);return false}
  db=committed;render();return true;
}function showImportHelp(){showPage("help");const target=document.getElementById("importHelp");if(target)target.scrollIntoView({block:"start",behavior:"auto"})}function downloadImportExampleAction(){const sample={version:1,cards:[{word:"kárkou",lemma:"kárka",translation:"тележкой",context:"Šel tam se svojí kárkou.",gender:"ta",partOfSpeech:"podstatné jméno",book:"Gump – jsme dvojka"}]};const blob=new Blob([JSON.stringify(sample,null,2)],{type:"application/json;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="moje_slovicka_priklad.json";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}function showPage(n){document.querySelectorAll('.page').forEach(p=>p.classList.toggle('active',p.id===n));document.querySelectorAll('.nav button').forEach(b=>b.classList.toggle('active',b.dataset.p===n));if(n==='study'){studyIndex=0;flipped=false}render();window.scrollTo(0,0)}async function changeLanguageAction(){const n=db.activeLanguage==='cs'?'en':'cs';if(await updateData(draft=>{draft.activeLanguage=n})){studyIndex=0;flipped=false;renderStudy()}}function render(){ensureBooks();let a=active();$('langBtn').textContent=db.activeLanguage==='cs'?'🇨🇿 Čeština ▾':'🇬🇧 English ▾';$('total').textContent=a.length;$('known').textContent=a.filter(x=>(x.known||0)>0).length;$('learning').textContent=a.filter(x=>(x.known||0)===0).length;const g={};a.forEach(c=>(g[c.book||'Без книги']??=[]).push(c));books().forEach(b=>{if(!g[b.title])g[b.title]=[]});$('books').innerHTML=Object.entries(g).map(([b,arr])=>`<button type="button" class="book book-link" data-book-index="${Object.keys(g).indexOf(b)}" aria-label="Открыть слова из книги: ${escapeHtml(b)}"><div class="cover">${coverHtml(b)}</div><div style="flex:1"><strong>${escapeHtml(b)}</strong><div class="count">${arr.length} слов · ${arr.filter(x=>x.known>0).length} знакомых</div><div class="progress"><span style="width:${(arr.length?Math.round(arr.filter(x=>x.known>0).length/arr.length*100):0)}%"></span></div></div></button>`).join('')||'<p class="muted">Здесь появятся добавленные книги.</p>';let opts=['<option value="">Все книги</option>',...Object.keys(g).map(b=>`<option value="${escapeHtml(b)}">${escapeHtml(b)}</option>`)];let last=$('bookFilter').value;$('bookFilter').innerHTML=opts.join('');$('bookFilter').value=Object.hasOwn(g,last)?last:'';$('bookSuggestions').innerHTML=Object.keys(g).map(b=>`<option value="${escapeHtml(b)}"></option>`).join('');$('books').querySelectorAll('[data-book-index]').forEach(btn=>btn.addEventListener('click',()=>{const book=Object.keys(g)[Number(btn.dataset.bookIndex)];showPage('library');$('bookFilter').value=book;$('search').value='';renderLibrary()}));renderLibrary();renderStudy()}const czechSort=new Intl.Collator('cs',{sensitivity:'base',numeric:true});
function renderLibrary(){let q=$('search').value.toLocaleLowerCase('cs'),book=$('bookFilter').value,descending=$('sortOrder').value==='desc';let a=active().filter(c=>(!book||(c.book||'Без книги')===book)&&[c.word,c.lemma,c.translation,c.book,dictionaryHead(c)].join(' ').toLocaleLowerCase('cs').includes(q));a.sort((a,b)=>{const order=czechSort.compare(dictionaryBase(a),dictionaryBase(b));return (descending?-order:order)||czechSort.compare(a.word||'',b.word||'')});$('wordList').innerHTML=a.map(c=>`<div class="word"><div><strong>${escapeHtml(dictionaryHead(c))}</strong>${dictionarySubline(c)?`<div class="count">${escapeHtml(dictionarySubline(c))}</div>`:''}<div class="muted">${escapeHtml(c.translation)}</div><div class="count">${escapeHtml(c.book||'Без книги')}</div></div><button class="secondary" data-edit="${escapeHtml(c.id)}">Изменить</button></div>`).join('')||'<p class="muted">Карточек пока нет.</p>';$('wordList').querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>openCard(b.dataset.edit))}
function openCard(id){const c=active().find(c=>c.id===id);if(!c)return;$('modalTitle').textContent='Редактировать карточку';$('editId').value=id;fillForm(c);$('deleteBtn').classList.remove('hidden');openModal()}function newCard(){fillForm({});$('editId').value='';$('modalTitle').textContent='Новая карточка';$('deleteBtn').classList.add('hidden');openModal()}function fillForm(c){for(const [f,e] of [['word','eWord'],['lemma','eLemma'],['translation','eTranslation'],['context','eContext'],['partOfSpeech','ePart'],['gender','eGender'],['book','eBook'],['note','eNote'],['image','eImage']])$(e).value=c[f]||'';$('imageUpload').value=''}function openModal(){$('modalBg').classList.add('open')}function closeModal(){$('modalBg').classList.remove('open')}function readImage(file){return new Promise((resolve,reject)=>{if(!file)return resolve(null);if(file.size>350000)return reject(Error('Максимальный размер иллюстрации 350 КБ'));let r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('Не удалось прочитать изображение'));r.readAsDataURL(file)})}async function saveCardAction(e){e.preventDefault();const language=db.activeLanguage;let data={word:$('eWord').value.trim(),lemma:$('eLemma').value.trim(),translation:$('eTranslation').value.trim(),context:$('eContext').value.trim(),partOfSpeech:$('ePart').value.trim(),gender:$('eGender').value.trim(),book:$('eBook').value.trim(),note:$('eNote').value.trim(),image:$('eImage').value.trim()};if(!data.word||!data.translation||!data.context)return;try{let image=await readImage($('imageUpload').files[0]);if(image)data.image=image}catch(err){alert(err.message);return}let id=$('editId').value;if(await updateData(draft=>{const arr=draft.languages[language].cards,existing=arr.find(x=>x.id===id);if(existing)Object.assign(existing,data);else arr.unshift({...data,id:uid(),known:0,missed:0,reviews:[]})}))closeModal()}async function deleteCardAction(){let id=$('editId').value,c=active().find(c=>c.id===id);if(!c||!confirm(`Удалить карточку «${c.word}» и её историю повторений?`))return;const language=db.activeLanguage;if(await updateData(draft=>{draft.languages[language].cards=draft.languages[language].cards.filter(c=>c.id!==id)}))closeModal()}function renderStudy(){let a=active();$('studyLabel').textContent=a.length?`Карточка ${(studyIndex%a.length)+1} из ${a.length}`:'Пока нет слов для повторения';$('studyArea').classList.toggle('hidden',!a.length);if(!a.length)return;let c=a[studyIndex%a.length];$('studyFace').innerHTML=flipped?`<div class="eyebrow">Значение</div>${displayImage(c.image)}<h2>${escapeHtml(c.translation)}</h2><div>${escapeHtml(c.gender||'')} ${escapeHtml(c.lemma||'')}</div><div class="muted">${escapeHtml(c.note||'')}</div><small class="muted">Нажатие возвращает к слову</small>`:`<div class="eyebrow">Значение слова</div><h2>${escapeHtml(c.word)}</h2><blockquote>${escapeHtml(c.context)}</blockquote><small class="muted">Нажатие показывает перевод</small>`}function displayImage(s){if(!s)return '';const ok=/^data:image\/(png|jpeg|webp|svg\+xml);base64,/i.test(s)||/^https:\/\//i.test(s);return ok?`<img class="illustration" src="${escapeHtml(s)}" alt="Иллюстрация к слову" onerror="this.remove()">`:''}function flip(){flipped=!flipped;renderStudy()}async function rateAction(ok){
  const a=active();if(!a.length)return;const language=db.activeLanguage,id=a[studyIndex%a.length].id;
  if(await updateData(draft=>{const c=draft.languages[language].cards.find(card=>card.id===id);c[ok?'known':'missed']=(c[ok?'known':'missed']||0)+1;(c.reviews??=[]).push({time:new Date().toISOString(),remembered:ok})})){
    studyIndex=(studyIndex+1)%a.length;flipped=false;renderStudy();
  }
}function editCurrent(){let c=active()[studyIndex%active().length];if(c)openCard(c.id)}function toggleTheme(){const dark=!document.body.classList.contains('dark');try{localStorage.setItem('slovicka-theme',dark?'dark':'light');document.body.classList.toggle('dark',dark)}catch(e){alert('Не удалось сохранить тему: '+e.message)}}try{if(localStorage.getItem('slovicka-theme')==='dark')document.body.classList.add('dark')}catch{}function download(name,value){let b=new Blob([JSON.stringify(value,null,2)],{type:'application/json;charset=utf-8'}),u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)}function exportData(){return runWithActivity('Готовим резервную копию…',()=>download('moje-slovicka-backup-v03.json',JsonImportExportService.backup(db)),document.querySelector('[onclick="exportData()"]'))}function normalized(c){return(c.word||'').trim().toLocaleLowerCase()+'\u0000'+(c.context||'').trim().toLocaleLowerCase()}function validateIncoming(obj){return JsonImportExportService.parseCards(obj)}async function loadImportAction(file,report){const text=await file.text();await report('Проверяем карточки…');pending=validateIncoming(JSON.parse(text));showImportPreview()}function importMatch(c){const a=active(),exact=a.find(x=>normalized(x)===normalized(c));return exact||a.find(x=>(x.lemma||x.word).toLowerCase()===(c.lemma||c.word).toLowerCase()||x.word.toLowerCase()===c.word.toLowerCase())}function showImportPreview(){if(!pending.length){$('importPreview').innerHTML='';return}let seen=new Set();let count=pending.filter(c=>importMatch(c)).length;$('importPreview').innerHTML='<div class="panel"><h3>Предпросмотр импорта ('+pending.length+')</h3><p class="notice">Массовое действие можно применить ко всем карточкам, а затем поправить отдельные строки. «Обновить» действует только для найденных совпадений; новые слова будут добавлены.</p><div class="field"><label for="bulkChoice">Применить действие ко всем</label><div class="flex"><select id="bulkChoice" style="flex:1;min-width:170px"><option value="update">Обновить совпадения, новые добавить</option><option value="add">Все создать как новые</option><option value="skip">Все пропустить</option></select><button class="secondary" onclick="applyBulkImport()">Применить ко всем</button></div></div><p class="notice">Найдено совпадений: '+count+'</p>'+pending.map((c,i)=>{let duplicate=importMatch(c),key=normalized(c),batchDup=seen.has(key);seen.add(key);return `<div class="word import-entry ${i===pending.length-1?'import-entry-last':''}" style="display:block"><strong>${escapeHtml(c.word)}</strong> <span class="count">${escapeHtml(c.translation)}</span><div class="count">${escapeHtml(c.context)}</div><div class="count">${escapeHtml(c.book||'Без книги')}</div>${duplicate||batchDup?`<div class="warning">${batchDup?'Повтор внутри файла':'Похожая карточка уже существует'}</div>`:`<div class="count">Новая карточка</div>`}<div class="field"><label>Действие</label><select class="import-choice" data-choice="${i}"><option value="skip" ${duplicate?'selected':''}>Пропустить</option>${duplicate?`<option value="update:${escapeHtml(duplicate.id)}">Обновить существующую (сохранить прогресс)</option>`:''}<option value="add" ${duplicate?'':'selected'}>Создать новую карточку</option></select></div></div>`}).join('')+'<div class="flex"><button class="btn" onclick="commitImport()">Подтвердить импорт</button><button class="secondary" onclick="cancelImport()">Отмена</button></div></div>'}function applyBulkImport(){let choice=$('bulkChoice')?.value||'update';pending.forEach((c,i)=>{const select=document.querySelector(`[data-choice="${i}"]`);if(!select)return;const match=importMatch(c);select.value=choice==='update'?(match?'update:'+match.id:'add'):choice});}async function commitImportAction(){
  const language=db.activeLanguage,incoming=pending;
  const choices=incoming.map((c,i)=>document.querySelector(`[data-choice="${i}"]`)?.value||'add');
  let created=0,updated=0,skipped=0;
  const saved=await updateData(draft=>{
    const cards=draft.languages[language].cards;
    incoming.forEach((c,i)=>{
      const choice=choices[i];if(choice==='skip'){skipped++;return}
      if(choice.startsWith('update:')){const match=cards.find(x=>x.id===choice.slice(7));if(match){let {id,known,missed,reviews,...fields}=c;Object.assign(match,fields);updated++;return}}
      const {id,known,missed,reviews,...fields}=c;cards.push({...fields,id:uid(),known:0,missed:0,reviews:[]});created++;
    });
  });
  if(!saved)return;
  pending=[];$('importPreview').innerHTML=`<div class="panel"><strong>Импорт завершён</strong><p>Добавлено: ${created} · Обновлено: ${updated} · Пропущено: ${skipped}</p></div>`;
}
async function restoreBackupAction(incoming){
  ensureBooks(incoming);
  if(!session){await repository.save(incoming);await loadVocabulary();return}
  const committed=await session.replace(incoming);db=committed;studyIndex=0;flipped=false;render();
}

function saveBook(event){event.preventDefault();return runWithActivity('Сохраняем книгу…',()=>saveBookAction(event),event.submitter||document.querySelector('#bookEditForm button[type=submit]'))}
function saveCard(event){event.preventDefault();return runWithActivity('Сохраняем карточку…',()=>saveCardAction(event),event.submitter||document.querySelector('#editForm button[type=submit]'))}
function deleteCard(){return runWithActivity('Удаляем карточку…',()=>deleteCardAction(),$('deleteBtn'))}
function changeLanguage(){return runWithActivity('Сохраняем язык…',()=>changeLanguageAction(),$('langBtn'))}
function rate(ok){return runWithActivity('Сохраняем ответ…',()=>rateAction(ok),document.querySelector(ok?'.studyactions button:last-child':'.studyactions button:first-child'))}
async function loadImport(event){
  const file=event.target.files[0],source=event.target.closest('label');if(!file)return;event.target.value='';
  try{await runWithActivity('Читаем файл…',report=>loadImportAction(file,report),source)}
  catch(err){await paintActivity();alert('Ошибка файла: '+err.message)}
}
function commitImport(){return runWithActivity('Импортируем карточки…',()=>commitImportAction(),document.querySelector('#importPreview button.btn'))}
let restoring=false;
async function restoreBackup(event){
  const file=event.target.files[0],source=event.target.closest('label');if(!file||restoring)return;event.target.value='';
  const recovering=!!document.getElementById('storageRecovery');restoring=true;
  try{
    const incoming=await runWithActivity('Читаем резервную копию…',async report=>{
      const text=await file.text();await report('Проверяем резервную копию…');
      const snapshot=JSON.parse(text);validateSnapshot(snapshot);return snapshot;
    },source);
    if(!incoming)return;
    await paintActivity();
    if(!confirm('Заменить все локальные словари содержимым резервной копии?'))return;
    await runWithActivity('Восстанавливаем данные…',()=>restoreBackupAction(incoming),source);
    if(recovering&&!document.getElementById('storageRecovery'))$('langBtn').focus();
  }catch(err){await paintActivity();alert('Не удалось восстановить: '+err.message)}
  finally{restoring=false}
}
function downloadImportExample(){return runWithActivity('Готовим пример файла…',downloadImportExampleAction,document.querySelector('[onclick="downloadImportExample()"]'))}

function cancelImport(){pending=[];showImportPreview()}
Object.assign(window, {changeLanguage, toggleTheme, showPage, newCard, openBookEditor, showImportHelp, downloadImportExample, closeModal, saveCard, deleteCard, flip, rate, editCurrent, loadImport, exportData, restoreBackup, closeBookEditor, saveBook, resetBookForm, renderLibrary, applyBulkImport, commitImport, cancelImport});
boot();
}
