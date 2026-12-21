import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const FASTA = 'examples/data/YFV.fasta';
const METADATA = 'examples/data/YFV_metadata.tsv';
const PREDICTORS = ['examples/data/YFV_distances.tsv', 'examples/data/YFV_country_predictors.tsv', 'examples/data/YFV_same_continent.csv'];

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
    // … and in the Guide, mathematics, the references of a model and the DOI of a paper are not translated
    const skipped = (el: Element | null): boolean =>
      !!el?.closest('#pane-xml, select.language, .mono, .cite, pre, code, script, style, svg text.tick, .katex, ul.references, a[href^="https://doi.org/"]');
    for (const root of document.querySelectorAll('header, nav, main, aside')) {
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
  // the names of the files to download, and of those that BEAST writes
  /\b[\w-]+\.(xml|json|log|trees|ops|chkpt)\b/g,
  // the data: taxon labels, the names of files, columns, countries
  /\b\d{4}_[\w.-]+/g,
  /\bYFV(_metadata)?\b|\btaxon\b|\byear\b|\bcountry\b|\blatitude\b|\blongitude\b/g,
  // the files of predictors, and the predictors in them
  /\bYFV_\w+(\.(tsv|csv))?|\bsamples\b|\bpopulation\b|\bsameContinent\b/g,
  /\b(Trinidad|Brazil|Peru|Venezuela|Colombia|Ecuador|Bolivia|Panama|Senegal|Nigeria|Uganda|Sudan|Ethiopia|Angola|Ghana|Guinea|Gambia|Netherlands|CAR|Cote_dIvoire|Ivory_Coast|Burkina_Faso|Central_African_Republic|Guinea_Bissau|CentralAfricanRepublic|RepublicofCongo|Kenya|BurkinaFaso)\b/gi,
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
  // the trait has its rates predicted by a GLM, so that the GLM designer is drawn, with predictors and one thing wrong
  await page.locator('#trait-source-0').selectOption(JSON.stringify({ kind: 'column', table: 'table-1', column: 'country' }));
  await page.locator('#module-trait-trait-trait1trait1').selectOption(JSON.stringify(['trait.discrete', 'glm']));
  await main.locator('.predictors input[type=file]').setInputFiles(PREDICTORS);
  await expect(main.locator('.predictors tbody tr')).toHaveCount(4);
  await main.locator('.predictors tbody tr').last().locator('input[type=checkbox]').nth(1).check();
  await expect(main.locator('.predictors .issues li')).toHaveCount(1);
  await page.locator('#field-trait-trait1-randomEffects').selectOption('hierarchical');

  // the Guide is in front: it has the background of each panel and the explanation behind each of its (i) buttons
  const guide = page.locator('#pane-guide');
  await page.getByRole('tab').nth(1).click();
  await expect(guide.getByRole('heading', { level: 2 })).toHaveText(/^⟦/);

  const left: Record<string, string[]> = {};
  let explained = 0;
  let drawn = 0;
  for (let i = 0; i < count; i++) {
    await steps.nth(i).click();
    const name = (await steps.nth(i).innerText()).split('\n')[0];
    // the editor of a prior or an operator opens when a row of its table is chosen
    const priors = main.locator('table.selectable button.link.mono');
    if ((await priors.count()) > 0) await priors.first().click();
    // every panel has a background, and an entry for each (i) button (one for those that say the same)
    await expect(guide.getByRole('heading', { level: 2 })).toHaveText(`⟦${name.replace(/^⟦|⟧$/g, '')}⟧`);
    await expect(guide.locator('.background p').first()).toBeVisible();
    const infos = await main.locator('button.info-button').count();
    const entries = await guide.locator('section').count();
    expect(entries, name).toBeLessThanOrEqual(infos);
    expect(entries > 0, name).toBe(infos > 0);
    explained += entries;
    // mathematics is drawn before it is read: until then it is there as it was written
    await expect(guide.locator('code.math-source')).toHaveCount(0);
    drawn += await guide.locator('.katex').count();
    const texts = await untranslated(page, ALWAYS_ENGLISH);
    if (texts.length > 0) left[name] = [...new Set(texts)];
  }
  expect(left).toEqual({});
  expect(explained).toBeGreaterThan(40);
  expect(drawn).toBeGreaterThan(20);
  expect(problems).toEqual([]);
});

test('the report of a BEAST file that was loaded has been through a catalog', async ({ page }) => {
  await page.goto('/?lang=en-XA');
  // a file with a model that is not known and an element that is not read, so that every part of the report is drawn
  const text = readFileSync('packages/modules/test/fixtures/beauti-10.5.xml', 'utf8')
    .replace('<constantSize id="constant" units="years">', '<logisticGrowth id="constant" units="years">')
    .replace('</constantSize>', '</logisticGrowth>')
    .replace(/<constantSize idref="constant"\/>/g, '<logisticGrowth idref="constant"/>');
  await page.locator('.dropzone input[type=file]').setInputFiles({ name: 'WNV.xml', mimeType: 'text/xml', buffer: Buffer.from(text) });
  const report = page.getByRole('main').locator('.import-report');
  await expect(report.locator('h3')).toHaveCount(3);
  await expect(report.locator('li')).toHaveCount(12);
  // the names of the file: what wrote it, its taxa and its table, a column of the table, an element
  const names = [/BEAUti/g, /\bWNV(_taxa)?\b/g, /\bdate\b/g, /<logisticGrowth>/g];
  expect(await untranslated(page, [...ALWAYS_ENGLISH, ...names])).toEqual([]);
});

test('the list of what was loaded from files of data has been through a catalog', async ({ page }) => {
  await page.goto('/?lang=en-XA');
  await page.getByRole('navigation').getByRole('button').nth(1).click();
  // a file of each kind; the BEAST file has something that is not loaded, so that every part of the list is drawn
  const text = readFileSync('packages/modules/test/fixtures/beauti-10.5.xml', 'utf8').replace('direction="forwards" units="years"/>', 'direction="forwards" units="years" uncertainty="0.5"/>');
  await page.locator('.dropzone input[type=file]').setInputFiles([
    { name: 'YFV.fasta', mimeType: 'text/plain', buffer: readFileSync(FASTA) },
    { name: 'YFV_metadata.tsv', mimeType: 'text/plain', buffer: readFileSync(METADATA) },
    { name: 'WNV.xml', mimeType: 'text/xml', buffer: Buffer.from(text) },
  ]);
  const loaded = page.getByRole('main').locator('.import-report');
  await expect(loaded.locator('h3')).toHaveCount(3);
  await expect(loaded.locator('h4')).toHaveCount(1);
  await expect(loaded.locator('li')).toHaveCount(9);
  // the names of the BEAST file: its taxa and its table, a column of the table
  const names = [/\bWNV(_taxa)?\b/g, /\bdate\b/g];
  expect(await untranslated(page, [...ALWAYS_ENGLISH, ...names])).toEqual([]);
});

test('the language is chosen from the menu and remembered', async ({ page }) => {
  await page.goto('/?lang=en-XA');
  const menu = page.locator('header select.language');
  await expect(menu).toHaveValue('en-XA');
  await expect(page.getByRole('navigation').getByRole('button').first()).toHaveText('⟦Þŕöĵéçţ⟧');
  await menu.selectOption('en');
  await expect(page.getByRole('navigation').getByRole('button').first()).toHaveText('Project');
  await menu.selectOption('en-XA');
  await page.goto('/');
  await expect(page.getByRole('navigation').getByRole('button').first()).toHaveText('⟦Þŕöĵéçţ⟧');
});

test.describe('in a browser set to French', () => {
  test.use({ locale: 'fr-FR' });

  // French has not been checked by a native speaker (`checked` in locales/fr.ts). When it has been, it is on
  // offer like any language, and this test is to say so instead.
  test('a language that has not been checked is shown only when asked for', async ({ page }) => {
    const menu = page.locator('header select.language');
    const firstStep = page.getByRole('navigation').getByRole('button').first();

    // it is not taken from the browser, and with English alone there is no menu
    await page.goto('/');
    await expect(firstStep).toHaveText('Project');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(menu).toHaveCount(0);

    // nor is it remembered from when it was in the menu
    await page.evaluate(() => localStorage.setItem('beautique.language', 'fr'));
    await page.reload();
    await expect(firstStep).toHaveText('Project');
    await expect(menu).toHaveCount(0);

    // asked for in the address, it is shown, with the menu to leave it by
    await page.goto('/?lang=fr');
    await expect(firstStep).toHaveText('Projet');
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    await expect(menu).toHaveValue('fr');
    await menu.selectOption('en');
    await expect(firstStep).toHaveText('Project');
  });
});

test('the app in French gives the same BEAST file as in English', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  const steps = page.getByRole('navigation').getByRole('listitem').getByRole('button');
  const preview = page.locator('aside pre.xml');

  // French is asked for in the address, which puts it in the menu whether or not it is on offer
  await page.goto('/?lang=fr');
  await page.locator('header select.language').selectOption('en');
  await steps.nth(1).click();
  await page.locator('.dropzone input[type=file]').setInputFiles(FASTA);
  await expect(preview).toContainText('<taxa id="taxa">');
  const english = await preview.innerText();

  // French is in the menu by its own name; the page says what language it is in
  await page.locator('header select.language').selectOption({ label: 'Français' });
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.getByRole('button', { name: 'Nouveau', exact: true })).toBeVisible();
  // the steps are named in French; a step named for a term the French keeps in English (taxon set, timeline, prior) keeps it
  await expect(steps).toHaveText([
    'Projet',
    'Données',
    'Dates des tips',
    'Taxon sets',
    'Timelines',
    'Traits',
    'Partitions',
    'Horloge',
    'Tree prior',
    'Priors',
    'Opérateurs',
    'MCMC',
    /^Générer/,
    'Enregistrer comme template',
  ]);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Données');
  expect(await preview.innerText()).toBe(english);
  // what the preview's own controls say is in French, and is no part of the file
  const showTaxa = page.locator('aside').getByRole('button', { name: 'Afficher les 71 éléments <taxon>' });
  await expect(showTaxa).toHaveAttribute('data-label', 'Tout afficher');
  await showTaxa.click();
  await expect(page.locator('aside').getByRole('button', { name: 'Masquer les 70 autres éléments <taxon>' })).toHaveAttribute('data-label', 'Masquer les 70 autres');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/fr-data.png` });

  // a built-in module's settings, and a problem with one of them, are in French; the parameter's name is not
  await steps.filter({ hasText: 'Horloge' }).click();
  const main = page.getByRole('main');
  await expect(main.getByLabel('Modèle', { exact: true })).toContainText('Strict clock');
  await expect(main.getByLabel('Taux de l’horloge')).toBeVisible();
  await main.getByLabel('Modèle', { exact: true }).selectOption('clock.uncorrelated');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/fr-clock.png` });

  // the Guide: its tab, the name of the panel and what the catalogs have are in French; the longer texts, which have
  // no French yet, are in English, as are the references
  const guide = page.locator('#pane-guide');
  await expect(page.getByRole('tab')).toHaveText(['Aperçu XML', 'Guide']);
  await main.getByTitle(/Uncorrelated relaxed clock$/).click();
  await expect(guide.getByRole('heading', { level: 2 })).toHaveText('Horloge');
  await expect(guide.locator('.background')).toContainText('A molecular clock relates time to evolutionary change.');
  const entry = guide.locator('section.highlighted');
  await expect(entry.locator('h3')).toHaveText('Uncorrelated relaxed clock');
  await expect(entry.locator('.kicker')).toHaveText('Horloge moléculaire');
  await expect(entry).toContainText('Chaque branche a son propre taux, tiré indépendamment d’une loi commune.');
  await expect(entry).toContainText('Each branch has a rate of its own.');
  await expect(entry.locator('.references-title')).toHaveText('Références');
  await expect(entry.locator('ul.references li').first()).toContainText('Drummond AJ, Ho SYW, Phillips MJ, Rambaut A (2006) Relaxed phylogenetics and dating with confidence.');
  await expect(guide.locator('section.sub > h4')).toContainText(['Loi des taux entre branches', 'Taux de l’horloge']);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/fr-guide.png` });
  await page.getByRole('tab', { name: 'Aperçu XML' }).click();
  await steps.filter({ hasText: /^Priors/ }).click();
  await expect(main.locator('.mono').filter({ hasText: /^ucld\.mean$/ })).toBeVisible();
  await main.getByRole('row').filter({ hasText: 'ucld.stdev' }).click();
  await expect(main.locator('.prior-stats')).toContainText('Médiane');
  await main.locator('.card.detail input').nth(1).fill('-1');
  await steps.filter({ hasText: 'Générer' }).click();
  await expect(main.locator('.issues .error')).toContainText(['ucld.stdev']);
  await expect(main.locator('.issues .error').first()).not.toContainText('must be');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/fr-generate.png` });

  // back in English, nothing of the analysis has changed but what was changed
  await page.locator('header select.language').selectOption('en');
  await expect(main.locator('.issues .error').first()).toContainText('must be greater than 0');
  expect(problems).toEqual([]);
});
