import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';

const FASTA = 'examples/data/YFV.fasta';

/** Go to a step using the navigation. */
async function go(page: Page, step: string): Promise<void> {
  await page.getByRole('navigation').getByRole('button', { name: new RegExp(`^${step}`) }).click();
}

function watchConsole(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text());
  });
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

/** Open the app with the example sequences loaded. */
async function withData(page: Page): Promise<void> {
  await page.goto('/');
  await go(page, 'Data');
  await page.locator('.dropzone input[type=file]').setInputFiles(FASTA);
  await expect(page.getByText('71 taxa in total')).toBeVisible();
}

/** The headings of the entries of the Guide, in order. */
const titles = (guide: Locator): Locator => guide.locator('section > :is(h3, h4)');

test('the panel beside the main window has a tab for the XML preview and a tab for the Guide', async ({ page }) => {
  const problems = watchConsole(page);
  await withData(page);
  const tabs = page.getByRole('tab');
  const xml = page.locator('#pane-xml');
  const guide = page.locator('#pane-guide');

  // as it starts: the XML in front, and the Guide not yet drawn
  await expect(tabs).toHaveText(['XML preview', 'Guide']);
  await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'false');
  await expect(xml).toBeVisible();
  await expect(guide).toBeHidden();
  await expect(guide.locator('.guide')).toHaveCount(0);

  // the Guide is of the panel in the main window: its name, what it is for, and its parts in their order
  await tabs.nth(1).click();
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(guide).toBeVisible();
  await expect(guide.getByRole('heading', { level: 2 })).toHaveText('Data');
  await expect(guide.locator('.background')).toContainText('Metadata files are tables in CSV or TSV format');
  await expect(titles(guide)).toHaveText(['The files that can be loaded', 'The label delimiter', 'The taxon key', 'Taxon names in the BEAST file', 'Excluding taxa']);
  // the XML is still there behind it, and is found by the name of its tab
  await expect(xml).toBeHidden();
  await expect(page.getByLabel('XML preview').locator('pre')).toContainText('<taxa id="taxa">');
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'guide-data.png') });

  // the arrow keys move between the tabs
  await page.keyboard.press('ArrowLeft');
  await expect(tabs.nth(0)).toBeFocused();
  await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
  await expect(xml).toBeVisible();
  await expect(guide).toBeHidden();
  await page.keyboard.press('ArrowRight');
  await expect(tabs.nth(1)).toBeFocused();
  await expect(guide).toBeVisible();

  // the one button of the header closes the panel, and opens it on the tab it was closed on
  const header = page.locator('header');
  await expect(header.getByRole('button', { name: 'Guide', exact: true })).toHaveCount(0);
  await expect(header.getByRole('button', { name: 'XML preview', exact: true })).toHaveCount(0);
  const sideButton = header.getByRole('button', { name: 'Side panel', exact: true });
  await expect(sideButton).toHaveAttribute('aria-pressed', 'true');
  await sideButton.click();
  await expect(page.locator('aside')).toBeHidden();
  await expect(sideButton).toHaveAttribute('aria-pressed', 'false');
  await sideButton.click();
  await expect(guide).toBeVisible();
  await expect(xml).toBeHidden();
  await tabs.nth(0).click();
  await sideButton.click();
  await sideButton.click();
  await expect(xml).toBeVisible();
  await tabs.nth(1).click();

  // the bar between the main window and the panel is dragged to make the panel wider or narrower
  const aside = page.locator('aside');
  const bar = page.getByRole('separator', { name: 'Drag to resize the side panel' });
  // (once the panel has finished sliding open)
  await expect(page.locator('.shell')).not.toContainClass('sliding');
  const before = (await aside.boundingBox())!;
  const grip = (await bar.boundingBox())!;
  await page.mouse.move(grip.x + grip.width / 2, grip.y + 200);
  await page.mouse.down();
  await page.mouse.move(before.x + 150, grip.y + 220, { steps: 5 });
  await page.mouse.up();
  const after = (await aside.boundingBox())!;
  expect(Math.abs(after.x - (before.x + 150))).toBeLessThan(6);
  expect(Math.abs(after.x + after.width - (before.x + before.width))).toBeLessThan(1);
  // … the width is kept when the panel is closed and opened, and a double click puts it back
  await sideButton.click();
  await expect(aside).toBeHidden();
  await sideButton.click();
  await expect.poll(async () => Math.abs((await aside.boundingBox())!.x - after.x)).toBeLessThan(1);
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'side-resized.png') });
  // the panel keeps its width as the window changes, and the main window takes what is left …
  const mainBox = async () => (await page.getByRole('main').boundingBox())!;
  const REM = 14; // the size of the app's text, in which its widths are given
  const wide = await mainBox();
  await page.setViewportSize({ width: 1500, height: 720 });
  expect(Math.abs((await aside.boundingBox())!.width - after.width)).toBeLessThan(1);
  expect(Math.abs((await mainBox()).width - (wide.width + 220))).toBeLessThan(1);
  // … until the main window is at its least (29rem): then the panel gives way …
  await page.setViewportSize({ width: 950, height: 720 });
  expect(Math.abs((await mainBox()).width - 29 * REM)).toBeLessThan(1);
  expect(Math.abs((await aside.boundingBox())!.width - (950 - 42 * REM))).toBeLessThan(1);
  // … and is hidden when it would be less than its own least (18rem)
  await page.setViewportSize({ width: 830, height: 720 });
  await expect(aside).toBeHidden();
  expect(Math.abs((await mainBox()).width - (830 - 13 * REM))).toBeLessThan(1);
  // it comes back at the width it was set to
  await page.setViewportSize({ width: 1280, height: 720 });
  expect(Math.abs((await aside.boundingBox())!.width - after.width)).toBeLessThan(1);
  // the bar cannot squeeze the main window below its least
  await bar.hover();
  await page.mouse.down();
  await page.mouse.move(300, 300, { steps: 5 });
  await page.mouse.up();
  expect(Math.abs((await mainBox()).width - 29 * REM)).toBeLessThan(1);
  await bar.dblclick();
  await expect.poll(async () => Math.abs((await aside.boundingBox())!.x - before.x)).toBeLessThan(1);

  // the Guide follows the panel; a link of it to another panel goes there
  await go(page, 'Clock');
  await expect(guide.getByRole('heading', { level: 2 })).toHaveText('Clock');
  await expect(titles(guide)).toHaveText(['Strict clock', 'Clock rate']);
  await guide.getByRole('button', { name: 'Tip dates' }).click();
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText('Tip dates');
  await expect(guide.getByRole('heading', { level: 2 })).toHaveText('Tip dates');
  expect(problems).toEqual([]);
});

test('an (i) button brings the Guide to the front with its entry marked and in view', async ({ page }) => {
  const problems = watchConsole(page);
  await withData(page);
  const main = page.getByRole('main');
  const guide = page.locator('#pane-guide');
  const marked = guide.locator('section.highlighted');

  await go(page, 'Tip dates');
  const info = main.getByTitle('About the time scale');
  await expect(info).toHaveAttribute('aria-expanded', 'false');
  await info.click();
  await expect(page.getByRole('tab', { name: 'Guide' })).toHaveAttribute('aria-selected', 'true');
  await expect(guide).toBeVisible();
  await expect(marked).toHaveCount(1);
  await expect(marked.locator('h3')).toHaveText('The time scale');
  await expect(marked).toContainText('how the sampling dates of the taxa are written');
  await expect(marked).toBeInViewport();
  await expect(info).toHaveAttribute('aria-expanded', 'true');
  // nothing opens beside the button: the Guide is where the explanation is
  await expect(main.getByRole('note')).toHaveCount(0);
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'guide-dates.png') });

  // another button moves the mark
  await main.getByTitle('About the origin').click();
  await expect(marked.locator('h3')).toHaveText('The origin');
  await expect(info).toHaveAttribute('aria-expanded', 'false');

  // the button again takes the mark away, and leaves the Guide where it is
  await info.click();
  await expect(marked.locator('h3')).toHaveText('The time scale');
  await info.click();
  await expect(marked).toHaveCount(0);
  await expect(info).toHaveAttribute('aria-expanded', 'false');
  await expect(guide).toBeVisible();

  // with the XML in front, the button brings the Guide forward again
  await page.getByRole('tab', { name: 'XML preview' }).click();
  await expect(guide).toBeHidden();
  await info.click();
  await expect(guide).toBeVisible();
  await expect(marked.locator('h3')).toHaveText('The time scale');
  // … and so it does when the panel has been closed
  await page.locator('header').getByRole('button', { name: 'Side panel', exact: true }).click();
  await expect(page.locator('aside')).toBeHidden();
  await info.click();
  await expect(guide).toBeVisible();
  await expect(marked.locator('h3')).toHaveText('The time scale');

  // an entry far down the Guide is scrolled to; another panel has a new guide, read from the top with nothing marked
  await go(page, 'MCMC');
  await expect(marked).toHaveCount(0);
  await main.locator('button.info-button').last().click();
  await expect(marked.locator('h3')).toHaveText('Save a checkpoint every');
  await expect(marked).toBeInViewport();
  await expect(guide.getByRole('heading', { level: 2 })).not.toBeInViewport();
  await go(page, 'Operators');
  await expect(marked).toHaveCount(0);
  await expect(guide.getByRole('heading', { level: 2 })).toHaveText('Operators');
  await expect(guide.getByRole('heading', { level: 2 })).toBeInViewport();
  expect(problems).toEqual([]);
});

test('the entries of the Guide come, go and change with the controls', async ({ page }) => {
  const problems = watchConsole(page);
  await withData(page);
  const guide = page.locator('#pane-guide');
  await page.getByRole('tab', { name: 'Guide' }).click();

  await go(page, 'Tree prior');
  const model = page.locator('#module-treePrior-treePrior');
  await expect(titles(guide)).toHaveText(['Coalescent: constant size', 'Random coalescent tree', 'Population size for the simulation', 'Height of the root']);
  // the entry of a model says what it is a model of, over its name
  await expect(guide.locator('section .kicker')).toHaveText(['Tree prior', 'Starting tree']);

  // another model: its entry and those of its options in place of the first's
  await model.selectOption('treePrior.exponential');
  await expect(titles(guide)).toHaveText([
    'Coalescent: exponential growth',
    'Log the doubling time calculated from the growth rate',
    'Random coalescent tree',
    'Population size for the simulation',
    'Height of the root',
  ]);
  // the options of a model are entries under the model's
  await expect(guide.locator('section.sub > h4')).toHaveText(['Log the doubling time calculated from the growth rate', 'Population size for the simulation', 'Height of the root']);

  // an option that shows another control brings that control's entry with it …
  const doubling = page.getByLabel('Log the doubling time calculated from the growth rate');
  await doubling.check();
  await expect(titles(guide)).toHaveText([
    'Coalescent: exponential growth',
    'Log the doubling time calculated from the growth rate',
    'Units of the doubling time',
    'Random coalescent tree',
    'Population size for the simulation',
    'Height of the root',
  ]);
  await expect(guide.locator('section', { hasText: 'Units of the doubling time' })).toContainText('A year is taken to be 365 days');
  // … which can be pointed at like any other
  await page.getByRole('main').getByTitle('About Units of the doubling time').click();
  await expect(guide.locator('section.highlighted > h4')).toHaveText('Units of the doubling time');
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'guide-tree-prior.png') });
  // … and goes when the control does, the mark with it
  await doubling.uncheck();
  await expect(titles(guide)).not.toContainText(['Units of the doubling time']);
  await expect(guide.locator('section.highlighted')).toHaveCount(0);

  // the same model chosen for two partitions is one entry; a model for one of them alone is an entry of its own
  await go(page, 'Partitions');
  // the boxes that unlink have entries though they are off: their explanations can be read before the positions are split
  const unlinks = ['Unlink substitution rate parameters across codon positions', 'Unlink rate heterogeneity model across codon positions', 'Unlink base frequencies across codon positions'];
  await expect(titles(guide)).toHaveText(['Partitions', 'HKY', 'Base frequencies', 'Gamma', 'Number of rate categories', 'Partitioning into codon positions', ...unlinks]);
  await page.locator('select[id^="module-substitution"]').selectOption('substitution.gtr');
  await expect(titles(guide)).toHaveText(['Partitions', 'GTR', 'Base frequencies', 'Gamma', 'Number of rate categories', 'Partitioning into codon positions', ...unlinks]);
  expect(problems).toEqual([]);
});

test('the Guide draws mathematics, and lists what to cite with links to the papers', async ({ page }) => {
  const problems = watchConsole(page);
  await withData(page);
  const guide = page.locator('#pane-guide');
  await page.getByRole('tab', { name: 'Guide' }).click();

  await go(page, 'Tree prior');
  await page.locator('#module-treePrior-treePrior').selectOption('treePrior.exponential');
  const entry = guide.locator('section', { has: page.getByRole('heading', { name: 'Coalescent: exponential growth' }) });
  // mathematics is drawn by KaTeX: in a line and on a line of its own, and none of it is left as it was written
  await expect(entry.locator('.math .katex').first()).toBeVisible();
  await expect(entry.locator('.math-block .katex-display')).not.toHaveCount(0);
  await expect(entry.locator('code.math-source')).toHaveCount(0);
  expect(await entry.innerText()).not.toMatch(/\$|\\frac|\\ln/);
  // KaTeX's own stylesheet is in use: what it writes for readers of the screen is not on show
  expect(await entry.locator('.katex-mathml').first().evaluate((el) => getComputedStyle(el).position)).toBe('absolute');

  // what to cite, in full, with its DOI as a link that opens in another tab
  await expect(entry.locator('.references-title')).toHaveText('Reference');
  const reference = entry.locator('ul.references li');
  await expect(reference).toHaveCount(1);
  await expect(reference).toContainText('Griffiths RC, Tavaré S (1994) Sampling theory for neutral alleles in a varying environment.');
  const link = reference.getByRole('link');
  await expect(link).toHaveText('doi:10.1098/rstb.1994.0079');
  await expect(link).toHaveAttribute('href', 'https://doi.org/10.1098/rstb.1994.0079');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', /noopener/);
  // a model with several papers says so
  await page.locator('#module-treePrior-treePrior').selectOption('treePrior.skygrid');
  const skygrid = guide.locator('section', { has: page.locator('.kicker', { hasText: 'Tree prior' }) });
  await expect(skygrid.locator('.references-title')).toHaveText('References');
  await expect(skygrid.locator('ul.references a')).toHaveText(['doi:10.1093/molbev/mss265', 'doi:10.12688/wellcomeopenres.15770.1']);

  // a DOI written in the text of a guide is a link as well
  await go(page, 'Priors');
  const doi = guide.locator('.background').getByRole('link', { name: 'doi:10.1002/cjs.5550360302' });
  await expect(doi).toHaveAttribute('href', 'https://doi.org/10.1002/cjs.5550360302');
  await expect(doi).toHaveAttribute('target', '_blank');
  expect(problems).toEqual([]);
});

test('a module file brings its own guide, which is shown as text and never as markup', async ({ page }) => {
  const problems = watchConsole(page);
  await page.goto('/');
  // the worked example, and a module whose guide has what a guide should not: HTML, a script, a link that runs something
  const hostile = readFileSync('examples/modules/jc69.module.js', 'utf8').replace(
    "citation: 'Jukes & Cantor (1969) Evolution of protein molecules',",
    `citation: 'Jukes & Cantor (1969) Evolution of protein molecules',
  guide: 'All rates are <b>equal</b>. <img src="x" onerror="window.hacked = 1"> <script>window.hacked = 2</script>\\n\\n[a link](javascript:window.hacked=3) and ![a picture](https://example.org/x.png) with $x^2$.',`,
  );
  expect(hostile).toContain('guide:');
  await page.getByLabel('Load module files').setInputFiles([
    { name: 'tn93.module.js', mimeType: 'text/javascript', buffer: readFileSync('examples/modules/tn93.module.js') },
    { name: 'jc69.module.js', mimeType: 'text/javascript', buffer: Buffer.from(hostile) },
  ]);
  await expect(page.getByRole('main').getByRole('row', { name: /JC69 substitution\.jc69/ })).toBeVisible();
  await go(page, 'Data');
  await page.locator('.dropzone input[type=file]').setInputFiles(FASTA);
  await expect(page.getByText('71 taxa in total')).toBeVisible();

  await go(page, 'Partitions');
  const guide = page.locator('#pane-guide');
  const model = page.locator('select[id^="module-substitution"]');
  const entry = guide.locator('section', { has: page.locator('.kicker', { hasText: 'Substitution model' }) });

  // the example: its description, its guide with the mathematics drawn, its reference, and the option that has help
  await model.selectOption('substitution.tn93');
  await page.getByRole('main').getByTitle('About TN93').click();
  await expect(entry).toHaveClass(/highlighted/);
  await expect(entry.locator('h3')).toHaveText('TN93');
  await expect(entry).toContainText('Separate rates for the two kinds of transition');
  await expect(entry).toContainText('TN93 gives each of the two kinds of transition a rate of its own');
  await expect(entry.locator('.math-block .katex-display')).toHaveCount(1);
  await expect(entry.locator('.math .katex')).not.toHaveCount(0);
  await expect(entry.locator('code.math-source')).toHaveCount(0);
  await expect(entry.locator('ul.references li')).toContainText('Tamura K, Nei M (1993)');
  await expect(entry.locator('ul.references a')).toHaveAttribute('href', 'https://doi.org/10.1093/oxfordjournals.molbev.a040023');
  await expect(titles(guide)).toContainText(['TN93', 'Start both transition rates at the same value']);
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'guide-tn93.png') });

  // the other: its HTML is text, its script has not run, its link goes nowhere, its picture is not fetched
  await model.selectOption('substitution.jc69');
  await expect(entry.locator('h3')).toHaveText('JC69');
  await expect(entry).toContainText('All rates are <b>equal</b>. <img src="x" onerror="window.hacked = 1"> <script>window.hacked = 2</script>');
  await expect(entry.locator('b, img, script')).toHaveCount(0);
  await expect(entry).toContainText('a link and a picture with');
  await expect(entry.locator('a')).toHaveCount(0);
  await expect(entry.locator('.math .katex')).toHaveCount(1);
  expect(await page.evaluate(() => (window as unknown as { hacked?: number }).hacked)).toBeUndefined();
  // a module that gives one line to cite, as modules did before, has it listed without a link
  await expect(entry.locator('ul.references li')).toHaveText('Jukes & Cantor (1969) Evolution of protein molecules');
  expect(problems).toEqual([]);
});

test('in a window too narrow for the Guide, an (i) button opens its explanation beside it', async ({ page }) => {
  const problems = watchConsole(page);
  await page.setViewportSize({ width: 800, height: 900 });
  await withData(page);
  const main = page.getByRole('main');
  await expect(page.locator('aside')).toBeHidden();

  await go(page, 'Tip dates');
  const info = main.getByTitle('About the time scale');
  await info.click();
  const note = main.getByRole('note');
  await expect(note).toBeVisible();
  await expect(note).toContainText('how the sampling dates of the taxa are written');
  await expect(note).toBeInViewport({ ratio: 1 });
  await expect(info).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('aside')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(note).toHaveCount(0);
  await expect(info).toHaveAttribute('aria-expanded', 'false');

  // what opens is what the Guide would say: of a model, its guide with the mathematics, and what to cite
  await go(page, 'Partitions');
  await main.getByTitle('About HKY').click();
  await expect(note).toContainText('Hasegawa M, Kishino H, Yano T (1985)');
  await expect(note.locator('.katex').first()).toBeVisible();
  await expect(note.getByRole('link')).toHaveAttribute('href', 'https://doi.org/10.1007/BF02101694');
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'guide-narrow.png') });
  // it is no taller than the window, and closes when something else is clicked
  await expect(note).toBeInViewport({ ratio: 1 });
  await page.mouse.click(2, 2);
  await expect(note).toHaveCount(0);

  // made wide again, the same button goes to the Guide
  await page.setViewportSize({ width: 1400, height: 900 });
  await main.getByTitle('About HKY').click();
  await expect(note).toHaveCount(0);
  await expect(page.locator('#pane-guide section.highlighted > h3')).toHaveText('HKY');
  expect(problems).toEqual([]);
});
