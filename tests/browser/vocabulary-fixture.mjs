export async function seedVocabulary(context, snapshot) {
  await context.addInitScript(data => {
    const key = 'moje-slovicka-v02';
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(data));
  }, snapshot);
}

export async function storedVocabulary(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('moje-slovicka-v02')));
}
