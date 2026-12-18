import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { vocabulary } from '../fixtures/vocabulary.mjs';
import { seedVocabulary } from './vocabulary-fixture.mjs';

const referenceHtml = await readFile(new URL('../../moje_slovicka_v04_18.html', import.meta.url), 'utf8');

function visualVocabulary() {
  const snapshot = vocabulary();
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><circle cx="12" cy="12" r="8" fill="#32735a"/></svg>';
  snapshot.languages.cs.cards.unshift({
    id: 'negated-example',
    word: 'se nedal',
    lemma: 'nedat se',
    partOfSpeech: 'sloveso',
    translation: 'не сдался',
    context: 'Ani potom se nedal.',
    book: 'Testovací kniha',
    image: 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64'),
    known: 0,
    missed: 0,
    reviews: []
  });
  return snapshot;
}

async function stableScreenshot(page, selector, screenshotStyle) {
  // Compare idle views without transient hover styles from navigation.
  await page.mouse.move(0, 0);
  const options = { fullPage: true, animations: 'disabled', caret: 'hide', style: screenshotStyle };
  const region = selector ? page.locator(selector) : null;
  const bounds = await region?.boundingBox();
  // Isolate the region from differences in its page position and backdrop.
  const style = bounds
    ? `${selector} { position: fixed; inset: 0 auto auto 0; width: ${bounds.width}px; background: var(--bg); z-index: 20; }`
    : '';
  let previous;
  let current;
  await expect.poll(async () => {
    current = region
      ? await region.screenshot({ animations: options.animations, caret: options.caret, style: screenshotStyle + style })
      : await page.screenshot(options);
    const stable = previous?.equals(current) ?? false;
    previous = current;
    return stable;
  }, { message: 'Two successive screenshots should match' }).toBe(true);
  return current;
}

async function matchesPixels(page, actual, expected) {
  if (actual.equals(expected)) return true;
  return page.evaluate(async screenshots => {
    const [first, second] = await Promise.all(screenshots.map(async screenshot => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + screenshot;
      await image.decode();
      const canvas = new OffscreenCanvas(image.width, image.height);
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0);
      return context.getImageData(0, 0, image.width, image.height);
    }));
    if (first.width !== second.width || first.height !== second.height) return false;
    // Allow a handful of antialiased edge pixels to differ on Linux.
    const maxDifferentPixels = 32;
    let differentPixels = 0;
    for (let offset = 0; offset < first.data.length; offset += 4) {
      const difference = Math.max(
        Math.abs(first.data[offset] - second.data[offset]),
        Math.abs(first.data[offset + 1] - second.data[offset + 1]),
        Math.abs(first.data[offset + 2] - second.data[offset + 2]),
        Math.abs(first.data[offset + 3] - second.data[offset + 3])
      );
      if (difference > 2 && ++differentPixels > maxDifferentPixels) return false;
    }
    return true;
  }, [actual.toString('base64'), expected.toString('base64')]);
}

async function compare(page, reference, label, testInfo, selector) {
  await test.step(label, async () => {
    const heights = await page.locator('.secondary:visible').evaluateAll(buttons =>
      buttons.map(button => button.offsetHeight)
    );
    expect(heights.every(height => height === 40)).toBe(true);
    // Keep the historical comparison focused on unchanged layout and content.
    let screenshotStyle = `
      * { transition: none !important; }
      .nav { grid-template-columns: repeat(5, 1fr) !important; }
      .nav [data-p="settings"] { display: none !important; }
      .nav [data-p="study"] svg { visibility: hidden !important; }
      .nav button.active b, .studyface-answer { background: var(--panel) !important; }
      .studyface { border-color: var(--line) !important; }
      .nav button b { width: auto !important; }
      .field select { appearance: auto !important; color-scheme: normal !important; }
      #dictionaryPicker, #langBtn, #importDictionary, #helpFilePair { display: none !important; }
      /* Issue #54 adds a mark that the historical header does not have. */
      .brand-icon { display: none !important; }
    `;
    // The compact progress and book actions intentionally differ from the historical home screen.
    if (['home', 'book editor'].includes(label)) {
      screenshotStyle += ' #home .stats, #home .home-progress, #books { display: none !important; }';
    }
    if (label === 'card editor') {
      // Issue #51 replaces these controls. Compare the rest of the editor to the historical layout.
      screenshotStyle += ' #editForm .field:has(#ePart, #imageUpload) { display: none !important; }';
    }
    const actual = await stableScreenshot(page, selector, screenshotStyle);
    const expected = await stableScreenshot(reference, selector, screenshotStyle);
    await testInfo.attach(label + ' (app)', { body: actual, contentType: 'image/png' });
    await testInfo.attach(label + ' (v0.4.18)', { body: expected, contentType: 'image/png' });
    expect.soft(await matchesPixels(page, actual, expected), label + ' must match v0.4.18').toBe(true);
  });
}

async function compareScreens({ page, context, browser, baseURL }, testInfo, theme, { advisory = false } = {}) {
  const snapshot = visualVocabulary();
  const referenceContext = await browser.newContext({ baseURL, viewport: page.viewportSize() });
  try {
    await seedVocabulary(context, snapshot);
    await seedVocabulary(referenceContext, snapshot);
    const reference = await referenceContext.newPage();
    await reference.route('**/*', route => {
      if (route.request().url() === new URL('/__baseline.html', baseURL).href) {
        return route.fulfill({ contentType: 'text/html', body: referenceHtml });
      }
      return route.abort();
    });
    await reference.goto('/__baseline.html');
    await reference.locator('#home .hero p').evaluate(paragraph => paragraph.remove());
    await reference.locator('#home h1 br').evaluate(lineBreak => {
      const heading = lineBreak.parentElement;
      lineBreak.replaceWith(' ');
      heading.normalize();
    });
    // Bring the historical reference in line with the new secondary button dimensions.
    await reference.addStyleTag({ content: `
      .secondary { display: inline-block; min-height: 40px; padding: 8px 14px; line-height: 22px; }
      .book-editor-actions button { padding: 8px 10px; }
      .topright { flex-shrink: 0; }
      @media (max-width: 399px) {
        .brand { font-size: 20px; }
        .brand small { letter-spacing: 0.5px; }
        .topright .smallbtn { padding-inline: 8px; }
      }
      @media (max-width: 340px) {
        .brand { font-size: 18px; }
      }
    ` });
    await page.goto('/');
    const tagline = await page.locator('#brandTagline').textContent();
    await reference.locator('.brand small').evaluate((element, text) => {
      element.textContent = text;
      element.lang = 'cs';
    }, tagline);
    await expect(page.locator('#total')).toHaveText('2');
    await expect(reference.locator('#total')).toHaveText('2');
    await expect(page.getByRole('status')).toHaveCount(0);
    const pages = [page, reference];
    if (theme === 'dark') {
      for (const target of pages) await target.locator('#themeBtn').click();
    }

    const advisoryScreens = testInfo.project.name === 'mobile' ? ['import', 'help'] : ['help'];
    const screens = advisory ? advisoryScreens : ['home', 'library', 'import', 'study', 'help'];
    for (const screen of screens) {
      for (const target of pages) await target.locator(`[data-p="${screen}"]`).click();
      await expect(page.locator('#' + screen)).toBeVisible();
      if (!advisory && advisoryScreens.includes(screen)) continue;
      if (screen === 'library') {
        await expect(page.locator('#wordList strong')).toHaveText(['ten kotec', 'se nedal']);
        await expect(page.locator('#wordList')).toContainText('Начальная форма: nedat se');
        await expect(page.locator('#wordList img')).toBeVisible();
        // Keep the text-only result visible behind the card editor for its comparison too.
        for (const target of pages) await target.locator('#search').fill('вольера');
        await compare(page, reference, 'library without illustrations', testInfo);
      }
      if (screen === 'study') {
        await expect(page.locator('#studyFace h2')).toHaveText('se nedal');
        await expect(page.locator('#studyFace .eyebrow')).toHaveCount(0);
        await expect(page.locator('#studyFace img')).toHaveCount(0);
        for (const target of pages) {
          await target.locator('#studyFace').click();
          const image = target.locator('#studyFace img');
          await expect.poll(() => image.evaluate(node => node.naturalWidth)).toBe(24);
        }
        await expect(page.locator('#studyFace h2')).toHaveText('не сдался');
        await expect(page.locator('#studyFace .eyebrow')).toHaveCount(0);
        await reference.locator('#studyFace .eyebrow').evaluate(label => label.remove());
        await compare(page, reference, 'study answer with illustration', testInfo, '#studyArea');
      }
      if (screen === 'help') {
        // Align the historical copy with localization and the current AI Skill download.
        for (const [current, historical] of [
          ['[data-i18n=helpEyebrow]', '#help .eyebrow'],
          ['[data-i18n=helpAi]', '#help h3:text-is("AI Card Generator") + p'],
          ['[data-i18n=downloadSkill]', '#help a[download]'],
        ]) {
          const text = await page.locator(current).textContent();
          await reference.locator(historical).evaluate((element, value) => { element.textContent = value; }, text);
        }
        const instructions = await page.getByText('Нажмите на карточку, чтобы увидеть ответ.', { exact: false }).textContent();
        await reference.getByText('Для просмотра перевода нужно открыть карточку.', { exact: false })
          .evaluate((paragraph, text) => { paragraph.textContent = text; }, instructions);
      }
      if (screen !== 'library' && screen !== 'study') await compare(page, reference, screen, testInfo);
    }

    if (advisory) return;

    for (const target of pages) {
      await target.locator('[data-p=library]').click();
      await target.locator('[data-edit="card-1"]').click();
    }
    await compare(page, reference, 'card editor', testInfo, '#modalBg');
    for (const target of pages) {
      await target.locator('#modalBg .smallbtn').click();
      await target.locator('[data-p=home]').click();
      await target.getByRole('button', { name: /Управление книгами/ }).click();
      await target.locator('[data-book-edit="0"]').click();
    }
    await compare(page, reference, 'book editor', testInfo);
  } finally {
    await referenceContext.close();
  }
}

for (const theme of ['light', 'dark']) {
  test(`${theme}: screens, study illustration, and editors match v0.4.18`, async ({ page, context, browser, baseURL }, testInfo) => {
    await compareScreens({ page, context, browser, baseURL }, testInfo, theme);
  });
  test(`${theme}: Help and mobile Import match v0.4.18`, { tag: '@pages-advisory' }, async ({ page, context, browser, baseURL }, testInfo) => {
    await compareScreens({ page, context, browser, baseURL }, testInfo, theme, { advisory: true });
  });
}
