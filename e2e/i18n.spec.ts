import { expect, test, type Page } from '@playwright/test';

const FASTA = 'examples/data/YFV.fasta';
const METADATA = 'examples/data/YFV_metadata.tsv';

/**
 * Text on the page that has not been through a catalog. In the pseudo-language
 * every letter of translated text is accented, so a run of plain letters is
 * either something that is always English (ids, names of parameters, data) or
 * text written into a component. `allowed` says which is which.
 */
async function untranslated(page: Page, allowed: RegExp[]): Promise<string[]> {
  const found = await page.evaluate(() => {
    const out: string[] = [];
    const plain = /[A-Za-z]{3,}/;
    // the preview is the BEAST file, and .mono marks ids and names of the BEAST file
    // … and citations are not translated
    const skipped = (el: Element | null): boolean => !!el?.closest('aside, select.language, .mono, .cite, pre, code, script, style, svg text.tick');
    for (const root of document.querySelectorAll('header, nav, main')) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = (node.textContent ?? '').trim();
        if (plain.test(text) && !skipped(node.parentElement)) out.push(text);
      }
      for (const el of root.querySelectorAll('[aria-label], [title], [placeholder], [alt]')) {
        if (skipped(el)) continue;
        for (const name of ['aria-label', 'title', 'placeholder', 'alt']) {
          const text = el.getAttribute(name) ?? '';
          if (plain.test(text)) out.push(text);
        }
      }
    }
    return [...new Set(out)];
  });
  // what is allowed is taken out of each piece of text; what is left must have no plain words
  return found.filter((text) => /[A-Za-z]{3,}/.test(allowed.reduce((rest, pattern) => rest.replace(pattern, ' '), text)));
}

const ALWAYS_ENGLISH: RegExp[] = [
  /BEAUtique|BEAST X|BEAST|beast\.community|English|Pseudo/g,
  // the names of the files to download
  /\b[\w-]+\.(xml|json)\b/g,
  // the data: taxon labels, the names of files, columns, countries
  /\b\d{4}_[\w.-]+/g,
  /\bYFV(_metadata)?\b|\btaxon\b|\byear\b|\bcountry\b|\blatitude\b|\blongitude\b/g,
  /\b(Trinidad|Brazil|Peru|Venezuela|Colombia|Ecuador|Bolivia|Panama|Senegal|Nigeria|Uganda|Sudan|Ethiopia|Angola|Ghana|Guinea|Gambia|Netherlands|CAR|Cote_dIvoire|Ivory_Coast|Burkina_Faso|Central_African_Republic|Guinea_Bissau)\b/gi,
  // names given in this test, and the defaults for new things
  /\b(set|timeline|trait)\d+\b|\bplace\b|\bCP\d(\+\d)*\b/g,
  // the BEAST file's own words: ids, parameters, operators, units of the file
  /\b[a-z][A-Za-z0-9]*(\.[A-Za-z0-9+]+)+\b/g,
  /\b(kappa|frequencies|alpha|mu|sigma|offset|mean|stdev|shape|scale|lower|upper|sumsTo|scaleFactor|delta|size|windowSize|stepSize|treeModel|tune)\b/g,
  /\b[a-zA-Z]+\([^)]*\)/g,
  /Subtree leap|Fixed-height subtree prune and regraft/g,
  // examples taken from the data
  /\b[A-Z]{2,}\d+\b/g,
  /yyyy-MM-dd/g,
];

test('nothing is shown that has not been through a catalog', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto('/?lang=en-XA');
  const steps = page.getByRole('navigation').getByRole('listitem').getByRole('button');
  await expect(steps.first()).toHaveText(/^⟦/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');

  // something of everything: data and metadata, a taxon set, a timeline and a trait
  await steps.nth(1).click();
  await page.locator('.dropzone input[type=file]').setInputFiles([FASTA, METADATA]);
  await expect(page.getByRole('main')).toContainText('71');
  const count = await steps.count();
  expect(count).toBe(14);
  const main = page.getByRole('main');
  await steps.nth(3).click();
  await main.getByRole('button').filter({ hasText: /^⟦Áđđ/ }).first().click();
  await steps.nth(4).click();
  await main.getByRole('button').filter({ hasText: /^⟦Áđđ/ }).first().click();
  await steps.nth(5).click();
  await main.getByRole('button').filter({ hasText: /^⟦Áđđ/ }).first().click();

  const left: Record<string, string[]> = {};
  for (let i = 0; i < count; i++) {
    await steps.nth(i).click();
    const name = (await steps.nth(i).innerText()).split('\n')[0];
    // every explanation behind an (i) button is opened in turn and read
    const texts = await untranslated(page, ALWAYS_ENGLISH);
    const infos = main.locator('button.info-button');
    for (let j = 0; j < (await infos.count()); j++) {
      await infos.nth(j).click();
      texts.push(...(await untranslated(page, ALWAYS_ENGLISH)));
      await page.keyboard.press('Escape');
    }
    if (texts.length > 0) left[name] = [...new Set(texts)];
  }
  expect(left).toEqual({});
  expect(problems).toEqual([]);
});

test('the language is chosen from the menu and remembered', async ({ page }) => {
  await page.goto('/?lang=en-XA');
  const menu = page.locator('header select.language');
  await expect(menu).toHaveValue('en-XA');
  await expect(page.getByRole('navigation').getByRole('button').first()).toHaveText('⟦Ţéɱþļáţé⟧');
  await menu.selectOption('en');
  await expect(page.getByRole('navigation').getByRole('button').first()).toHaveText('Template');
  await menu.selectOption('en-XA');
  await page.goto('/');
  await expect(page.getByRole('navigation').getByRole('button').first()).toHaveText('⟦Ţéɱþļáţé⟧');
});

test('the app in French gives the same BEAST file as in English', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  const steps = page.getByRole('navigation').getByRole('listitem').getByRole('button');
  const preview = page.locator('aside pre');

  await page.goto('/');
  await steps.nth(1).click();
  await page.locator('.dropzone input[type=file]').setInputFiles(FASTA);
  await expect(preview).toContainText('<taxa id="taxa">');
  const english = await preview.innerText();

  // French is offered by its own name; the page says what language it is in
  await page.locator('header select.language').selectOption({ label: 'Français' });
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.getByRole('button', { name: 'Nouveau', exact: true })).toBeVisible();
  // the French keeps the names of the steps, and other terms of BEAST and the literature, in English
  await expect(steps).toContainText(['Template', 'Data', 'Taxa and dates', 'Taxon sets', 'Timelines']);
  expect(await preview.innerText()).toBe(english);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/fr-data.png` });

  // a built-in module's settings, and a problem with one of them, are in French; the parameter's name is not
  await steps.filter({ hasText: 'Clock' }).click();
  const main = page.getByRole('main');
  await expect(main.getByLabel('Modèle', { exact: true })).toContainText('Strict clock');
  await expect(main.getByLabel('Taux de l’horloge')).toBeVisible();
  await main.getByLabel('Modèle', { exact: true }).selectOption('clock.uncorrelated');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/fr-clock.png` });
  await steps.filter({ hasText: /^Priors/ }).click();
  await expect(main.locator('.mono').filter({ hasText: /^ucld\.mean$/ })).toBeVisible();
  await main.getByRole('row').filter({ hasText: 'ucld.stdev' }).locator('input').first().fill('-1');
  await steps.filter({ hasText: 'Generate' }).click();
  await expect(main.locator('.issues .error')).toContainText(['ucld.stdev']);
  await expect(main.locator('.issues .error').first()).not.toContainText('must be');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/fr-generate.png` });

  // back in English, nothing of the analysis has changed but what was changed
  await page.locator('header select.language').selectOption('en');
  await expect(main.locator('.issues .error').first()).toContainText('must be greater than 0');
  expect(problems).toEqual([]);
});

test('Gen-Z is a language like any other', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto('/');
  const steps = page.getByRole('navigation').getByRole('listitem').getByRole('button');
  await steps.nth(1).click();
  await page.locator('.dropzone input[type=file]').setInputFiles(FASTA);
  const preview = page.locator('aside pre');
  await expect(preview).toContainText('<taxa id="taxa">');
  const english = await preview.innerText();
  const tagline = await page.locator('header .tagline').innerText();

  await page.locator('header select.language').selectOption({ label: 'Gen-Z' });
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-x-genz');
  await expect(page.locator('header .tagline')).not.toHaveText(tagline);
  // the steps keep their names, and the BEAST file is the same
  await expect(steps).toContainText(['Template', 'Data', 'Taxa and dates']);
  expect(await preview.innerText()).toBe(english);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/genz-data.png` });
  await steps.filter({ hasText: /^Timelines/ }).click();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/genz-timelines.png` });
  await steps.nth(0).click();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/genz-template.png` });
  expect(problems).toEqual([]);
});
