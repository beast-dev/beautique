import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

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

async function saveDownload(page: Page, button: string, path: string): Promise<void> {
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: button }).click();
  await (await downloading).saveAs(path);
}

const FASTA = 'examples/data/YFV.fasta';

test('import a FASTA file, adjust settings and download the XML', async ({ page }) => {
  const problems = watchConsole(page);

  await page.goto('/');
  await go(page, 'Data');
  await expect(page.getByRole('heading', { name: 'Data', level: 1 })).toBeVisible();
  // a file that cannot be read gives a message, which stays until it is dismissed
  await page.locator('.dropzone input[type=file]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('nothing to see') });
  await expect(page.getByRole('main').getByRole('alert')).toBeVisible();
  await page.getByRole('main').getByRole('button', { name: 'Dismiss this message' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
  await expect(page.getByLabel('XML preview').getByText('No sequence data has been loaded')).toBeVisible();

  await page.locator('.dropzone input[type=file]').setInputFiles(FASTA);
  await expect(page.getByText('71 taxa in total')).toBeVisible();
  await expect(page.locator('.doc-name')).toHaveText('YFV');

  await go(page, 'Tip dates');
  await expect(page.getByText('71 of 71 taxa dated, from 1940.000 to 2009.000')).toBeVisible();

  // the clock rate is estimated or fixed: estimated by default when the tips are dated, and fixed when they are not
  await go(page, 'Clock');
  await expect(page.getByLabel('Clock rate').locator('option')).toHaveText(['Estimate', 'Fixed']);
  await expect(page.getByLabel('Clock rate')).toHaveValue('estimate');
  await go(page, 'Tip dates');
  await page.getByLabel('Tip dates').selectOption('none');
  await go(page, 'Clock');
  await expect(page.getByLabel('Clock rate')).toHaveValue('fixed');
  await expect(page.getByLabel('Fixed rate')).toHaveValue('');
  await expect(page.getByLabel('XML preview').locator('pre')).toContainText('<parameter id="clock.rate" value="1" lower="0"/>');
  await go(page, 'Tip dates');
  await page.getByLabel('Tip dates').selectOption('labelField');
  await expect(page.getByText('71 of 71 taxa dated, from 1940.000 to 2009.000')).toBeVisible();

  // a conditional field appears only when its condition holds, and is validated
  await go(page, 'Clock');
  await expect(page.getByLabel('Fixed rate')).toHaveCount(0);
  await page.getByLabel('Clock rate').selectOption('fixed');
  await page.getByLabel('Fixed rate').fill('0');
  await expect(page.getByRole('main').getByText('Fixed rate must be greater than 0')).toBeVisible();
  await expect(page.getByRole('navigation').getByTitle('Problems to fix')).toHaveText('1');
  await page.getByLabel('Clock rate').selectOption('estimate');
  await expect(page.getByRole('navigation').getByTitle('Problems to fix')).toHaveCount(0);

  await go(page, 'MCMC');
  await page.getByLabel('Chain length').fill('20000');
  await expect(page.getByLabel('XML preview').locator('pre')).toContainText('chainLength="20000"');

  await go(page, 'Generate');
  const dir = mkdtempSync(join(tmpdir(), 'beautique-e2e-'));
  const fromApp = join(dir, 'app.xml');
  await saveDownload(page, 'Download YFV.xml', fromApp);

  // the CLI must produce exactly the same file for the same choices
  const fromCli = join(dir, 'cli.xml');
  execFileSync('node', ['packages/cli/dist/beautique.js', 'generate', '-f', FASTA, '-s', 'mcmc.chainLength=20000', '-o', fromCli]);
  expect(readFileSync(fromApp, 'utf8')).toBe(readFileSync(fromCli, 'utf8'));

  await page.screenshot({ path: 'out/app-generate.png' });
  await go(page, 'Partitions');
  await page.screenshot({ path: 'out/app-partitions.png' });
  expect(problems).toEqual([]);
});

test('partition, choose models, edit priors and operators, then save and reopen the project', async ({ page }) => {
  const problems = watchConsole(page);
  const preview = page.getByLabel('XML preview').locator('pre');
  const main = page.getByRole('main');

  await page.goto('/');
  await go(page, 'Data');
  await page.locator('.dropzone input[type=file]').setInputFiles(FASTA);
  await expect(page.getByText('71 taxa in total')).toBeVisible();

  // one partition for the file; its models are chosen under the table
  await go(page, 'Partitions');
  const partition = main.getByRole('row', { name: /^YFV/ });
  await expect(partition).toContainText('654');
  await expect(partition).toContainText('HKY + Gamma');
  await expect(page.getByLabel('Unlink base frequencies across codon positions')).toBeDisabled();

  // split by codon position: still one partition in the table, with a model and a relative rate for each class
  await page.getByLabel('Partition into codon positions').selectOption('12+3');
  await expect(partition).toContainText('(1 + 2), 3');
  await expect(main.getByRole('row')).toHaveCount(2);
  await expect(preview).toContainText('<relativeRate weight="3">');
  await expect(preview).toContainText('id="CP1+2.kappa"');
  await expect(preview).toContainText('id="CP3.kappa"');
  // nothing is shared across the codon positions to begin with, as in BEAUti
  for (const what of ['substitution rate parameters', 'rate heterogeneity model', 'base frequencies']) {
    await expect(page.getByLabel(`Unlink ${what} across codon positions`)).toBeChecked();
  }

  // the model is the partition's: it is the model of every codon position
  await page.getByLabel('Substitution model', { exact: true }).selectOption('substitution.gtr');
  await expect(partition).toContainText('GTR + Gamma');
  await expect(preview).toContainText('id="CP1+2.gtr.rates"');
  await expect(preview).toContainText('id="CP3.gtr.rates"');
  await page.getByLabel('Substitution model', { exact: true }).selectOption('substitution.hky');
  await expect(preview).toContainText('id="CP3.kappa"');

  // linking across codon positions leaves one set of parameters, and still a relative rate for each
  await page.getByLabel('Unlink substitution rate parameters across codon positions').uncheck();
  await expect(preview).not.toContainText('id="CP3.kappa"');
  await expect(preview).toContainText('<parameter idref="CP1+2.kappa"/>');
  await expect(preview).toContainText('id="CP3.nu"');
  await page.getByLabel('Unlink substitution rate parameters across codon positions').check();
  await expect(preview).toContainText('id="CP3.kappa"');
  await page.getByLabel('Unlink rate heterogeneity model across codon positions').uncheck();
  await expect(preview).toContainText('id="CP1+2.alpha"');
  await expect(preview).not.toContainText('id="CP3.alpha"');
  await page.getByLabel('Unlink base frequencies across codon positions').uncheck();
  await expect(preview).not.toContainText('id="CP3.frequencies"');
  await page.getByLabel('Unlink base frequencies across codon positions').check();

  // free rates in place of the gamma distribution: a site model of its own, for every codon position
  await page.getByLabel('Among-site rate heterogeneity model').selectOption('siteHeterogeneity.freerates');
  await expect(partition).toContainText('HKY + Free rates');
  await expect(preview).toContainText('<freeRateSiteRateModel id="CP3.siteModel" categories="4">');
  await expect(preview).toContainText('<freeRateDeltaExchange delta="0.5" weight="2">');
  await expect(preview).not.toContainText('gammaShape');
  await page.getByLabel('Among-site rate heterogeneity model').selectOption('siteHeterogeneity.gamma');
  await expect(preview).not.toContainText('freeRate');

  // no rate heterogeneity, for every codon position, and back
  await page.getByLabel('Among-site rate heterogeneity model').selectOption('');
  await expect(partition).toContainText('HKY');
  await expect(preview).not.toContainText('gammaShape');
  await page.getByLabel('Among-site rate heterogeneity model').selectOption('siteHeterogeneity.gamma');
  await expect(preview).toContainText('id="CP1+2.alpha"');
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'page-partitions.png') });

  await go(page, 'Clock');
  await page.getByLabel('Model', { exact: true }).selectOption('clock.uncorrelated');
  await expect(preview).toContainText('id="ucld.stdev"');

  await go(page, 'Tree prior');
  const treePrior = main.locator('section.card').filter({ has: page.getByRole('heading', { name: 'Tree prior', exact: true }) }).getByLabel('Model', { exact: true });
  // a growth model can log the doubling time that its growth rate comes to: in days, or in units that are then asked for
  await treePrior.selectOption('treePrior.exponential');
  await expect(preview).toContainText('id="exponential.growthRate"');
  await expect(preview).not.toContainText('doublingTime');
  await expect(page.getByLabel('Units of the doubling time')).toHaveCount(0);
  await page.getByLabel('Log the doubling time calculated from the growth rate').check();
  await expect(preview).toContainText('<doublingTime id="exponential.doublingTime" timeUnits="days">');
  await expect(page.getByLabel('Units of the doubling time').locator('option')).toHaveText(['Days', 'Weeks', 'Months', 'Years']);
  await page.getByLabel('Units of the doubling time').selectOption('weeks');
  await expect(preview).toContainText('<productStatistic id="exponential.doublingTime">');
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'page-tree-prior-doubling-time.png') });

  await treePrior.selectOption('treePrior.skygrid');
  // the skygrid is given a timeline, made for it to fit the dates: fifty epochs back to 1.5 times their span
  await expect(page.getByLabel('Timeline', { exact: true })).toHaveValue('timeline-skygrid');
  await expect(preview).toContainText('id="skygrid.logPopSize" dimension="50"');
  await expect(preview).toContainText('<epochs id="skygrid.epochs" epochCount="50" duration="2.1" units="years">');

  // priors: an invalid value is reported, a valid one reaches the XML
  await go(page, 'Priors');
  await expect(main.getByText('Select a parameter to change its prior')).toBeVisible();
  // a row of the table opens the editor of its prior, in place of that hint: the kinds that suit the parameter, the options, the density
  await main.getByRole('button', { name: 'CP3.kappa', exact: true }).click();
  await expect(page.getByLabel('Prior for CP3.kappa', { exact: true }).locator('option')).toHaveText([
    'Lognormal (default)',
    'Normal',
    'Gamma',
    'Exponential',
    'Laplace',
    'Uniform',
    '1/x',
  ]);
  const stats = main.locator('.prior-stats');
  await expect(stats).toContainText('Median 2.718');
  await expect(stats).toContainText('97.5% quantile 31.5');
  await expect(main.getByRole('img', { name: 'The density of the prior for CP3.kappa: Lognormal(mu=1, sigma=1.25)' })).toBeVisible();
  const sigma = page.getByLabel('sigma of the prior for CP3.kappa');
  await sigma.fill('0');
  await expect(main.getByText('CP3.kappa: Lognormal prior: sigma must be greater than 0')).toBeVisible();
  await expect(page.getByRole('navigation').getByTitle('Problems to fix')).toHaveText('1');
  await sigma.fill('2');
  await expect(preview).toContainText('<logNormalPrior mu="1" sigma="2" offset="0">');
  await expect(stats).toContainText('Median 2.718');
  await expect(stats).toContainText('Mean 20.09');
  // anywhere on a row chooses it (a cell that is in view: the row is wider than its card, and the test would scroll to its middle)
  await main.getByRole('row').filter({ hasText: 'ucld.stdev' }).locator('td').nth(1).click();
  await page.getByLabel('Prior for ucld.stdev', { exact: true }).selectOption('gamma');
  await page.getByLabel('shape of the prior for ucld.stdev').fill('2');
  await expect(preview).toContainText('<gammaPrior shape="2" scale="1" offset="0">');
  await page.getByLabel('Initial value of ucld.stdev').fill('0.5');
  await expect(preview).toContainText('id="ucld.stdev" value="0.5"');
  await expect(main.getByRole('row').filter({ hasText: 'ucld.stdev' })).toContainText('Gamma(shape=2, scale=1)');
  // the cards of the prior take their room from the table, and the row they belong to stays in view
  await expect(main.getByRole('row').filter({ hasText: 'ucld.stdev' })).toBeInViewport({ ratio: 1 });
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'priors-gamma.png') });
  // a prior that depends on the tree has no density to show
  await main.getByRole('button', { name: 'ucld.mean', exact: true }).click();
  await expect(main.getByText('The CTMC rate reference prior depends on the tree')).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'priors-ctmc.png') });
  await expect(stats).toHaveCount(0);
  // Beside the preview there is no room for the descriptions as a column: each is under its parameter, in full,
  // and no heading or value is cut short.
  const priors = main.locator('table.priors');
  const stdev = main.getByRole('row').filter({ hasText: 'ucld.stdev' });
  const caption = main.locator('tr.caption').filter({ hasText: 'Relaxed clock standard deviation: how much rates vary among branches' });
  await expect(priors).toContainClass('stacked');
  await expect(main.getByRole('columnheader', { name: 'Description' })).toHaveCount(0);
  await expect(caption).toBeInViewport({ ratio: 1 });
  for (const heading of ['Parameter', 'Prior', 'Initial value']) await expect(main.getByRole('columnheader', { name: heading })).toBeInViewport({ ratio: 1 });
  await expect(stdev.getByRole('button', { name: 'Reset' })).toBeInViewport({ ratio: 1 });
  // a parameter and its description are chosen as one row, and choosing does not move the table sideways
  const scroller = main.locator('.card.across .scroller');
  await caption.click();
  await expect(stdev).toContainClass('selected');
  await expect(caption).toContainClass('selected');
  expect(await scroller.evaluate((el) => el.scrollLeft)).toBe(0);
  /** How a table is laid out: whether its words are under its rows, whether all of it is in view, and the lines of its rows. */
  const layout = () =>
    main.locator('table.selectable').evaluate((el) => {
      const within = el.closest('.scroller') as HTMLElement;
      // a row of one line is as high as the lowest of them
      const heights = [...el.querySelectorAll('tbody tr')].map((row) => (row as HTMLElement).offsetHeight).filter((height) => height > 0);
      return { stacked: el.classList.contains('stacked'), fits: within.scrollWidth <= within.clientWidth, tallest: Math.round(Math.max(...heights) / Math.min(...heights)) };
    });
  /** The text of a table, for comparing one with another: its sizes, faces and colours, and the height of a row. */
  const styleOf = (table: 'priors' | 'operators') =>
    main.locator('table.selectable').evaluate((el, which) => {
      const row = el.querySelector('tbody tr') as HTMLElement;
      const text = (selector: string): string => {
        const style = getComputedStyle(row.querySelector(selector) as Element);
        return `${style.fontSize} ${style.fontFamily} ${style.color}`;
      };
      // the name; a value in the BEAST file's own words; and text in words
      const value = which === 'priors' ? 'td:nth-child(2) .mono' : 'td:nth-child(4) .mono';
      const heading = getComputedStyle(el.querySelector('th') as Element);
      return { height: row.getBoundingClientRect().height, name: text('button.link.mono'), value: text(value), words: text('td.prose'), heading: `${heading.fontSize} ${heading.color}` };
    }, table);
  // with the preview closed there is room: the descriptions are a column, every row is one line, and all of it is in view
  await page.getByRole('button', { name: 'Side panel', exact: true }).click();
  await expect(priors).not.toContainClass('stacked');
  await expect(main.getByRole('columnheader', { name: 'Description' })).toBeInViewport({ ratio: 1 });
  await expect(stdev).toContainText('Relaxed clock standard deviation: how much rates vary among branches');
  await expect(caption).toBeHidden();
  expect(await layout()).toEqual({ stacked: false, fits: true, tallest: 1 });
  const priorsStyle = await styleOf('priors');
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'priors-wide.png') });

  // the table of operators is the same: its rows and its text are those of the table of priors
  await go(page, 'Operators');
  const operators = main.locator('table.operators');
  await expect(operators).not.toContainClass('stacked');
  expect(await layout()).toEqual({ stacked: false, fits: true, tallest: 1 });
  expect(await styleOf('operators')).toEqual(priorsStyle);
  await expect(main.getByRole('row').filter({ hasText: 'scale(CP3.kappa)' })).toContainText('HKY (CP3)');
  // beside the preview the models are under their operators, and the whole table is in view: nothing is cut short
  await page.getByRole('button', { name: 'Side panel', exact: true }).click();
  await expect(operators).toContainClass('stacked');
  await expect(main.getByRole('columnheader', { name: 'Model' })).toHaveCount(0);
  for (const heading of ['Use', 'Operator', 'Weight', 'Adaptation']) await expect(main.getByRole('columnheader', { name: heading, exact: true })).toBeInViewport({ ratio: 1 });
  expect((await layout()).fits).toBe(true);
  const model = main.locator('tr.caption').filter({ hasText: 'Uncorrelated relaxed clock' }).first();
  await model.scrollIntoViewIfNeeded();
  await expect(model).toBeInViewport({ ratio: 1 });
  // a long name is broken after a bracket or a comma, and nowhere else
  const long = main.getByRole('button', { name: 'gmrfGridBlockUpdate(skygrid.logPopSize, skygrid.precision)', exact: true });
  expect(await long.evaluate((el) => [...el.childNodes].map((node) => (node.nodeType === 3 ? node.textContent : '')).filter((text) => text !== ''))).toEqual([
    'gmrfGridBlockUpdate(',
    'skygrid.logPopSize, skygrid.precision)',
  ]);
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'operators-narrow.png') });
  // a row of the table opens the editor of its operator: its weight, its tuning and whether it adapts
  await main.getByRole('button', { name: 'scale(CP3.kappa)', exact: true }).click();
  await page.getByLabel('Weight of scale(CP3.kappa)').fill('4');
  await expect(preview).toContainText('<scaleOperator scaleFactor="0.75" weight="4">');
  await page.getByLabel('scaleFactor of scale(CP3.kappa)').fill('0.5');
  await page.getByLabel('Adapt scaleFactor as the chain runs').uncheck();
  await expect(preview).toContainText('<scaleOperator scaleFactor="0.5" autoOptimize="false" weight="4">');
  await expect(main.getByRole('row').filter({ hasText: 'scale(CP3.kappa)' })).toContainText('scaleFactor=0.5 fixed');
  // each card puts its own settings back to their defaults; where BEAST fixes the target rate, it is shown
  const cardOf = (heading: string) => main.locator('section.card.detail').filter({ has: page.getByRole('heading', { name: heading, exact: true }) });
  await cardOf('Adaptation').getByRole('button', { name: 'Reset to the default' }).click();
  await expect(preview).toContainText('<scaleOperator scaleFactor="0.75" weight="4">');
  await expect(cardOf('Adaptation').getByRole('button', { name: 'Reset to the default' })).toBeDisabled();
  await expect(cardOf('Adaptation').getByLabel('Target acceptance rate')).toHaveValue('0.234');
  await expect(cardOf('Adaptation').getByLabel('Target acceptance rate')).toBeDisabled();
  await expect(cardOf('Adaptation')).toContainText('fixed');
  await cardOf('Weight').getByRole('button', { name: 'Reset to the default' }).click();
  await expect(preview).toContainText('<scaleOperator scaleFactor="0.75" weight="1">');
  await page.getByLabel('Weight of scale(CP3.kappa)').fill('4');
  await expect(preview).toContainText('<scaleOperator scaleFactor="0.75" weight="4">');
  // the tree moves have weights that are multiples of the number of tips, and a target acceptance rate
  await main.getByRole('button', { name: 'Subtree leap', exact: true }).click();
  const perTip = page.getByLabel('Multiply by the dimension (71 tips)');
  await expect(perTip).toBeChecked();
  await expect(page.getByLabel('Weight of Subtree leap')).toHaveValue('1');
  await expect(preview).toContainText('<subtreeLeap size="1" weight="71">');
  await page.getByLabel('Weight of Subtree leap').fill('0.5');
  await page.getByLabel('Target acceptance rate of Subtree leap').fill('0.3');
  await expect(preview).toContainText('<subtreeLeap size="1" targetAcceptance="0.3" weight="35.5">');
  await expect(main.getByRole('row').filter({ hasText: 'Subtree leap' })).toContainText('35.5');
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'operators.png') });
  await perTip.uncheck();
  await expect(preview).toContainText('<subtreeLeap size="1" targetAcceptance="0.3" weight="0.5">');
  await perTip.check();
  await page.getByLabel('Use Fixed-height subtree prune and regraft').uncheck();
  await expect(preview).not.toContainText('fixedHeightSubtreePruneRegraft');

  await go(page, 'MCMC');
  await page.getByLabel('Chain length').fill('2000');
  await page.getByLabel('Output filename stem').fill('YFV_full');

  await go(page, 'Generate');
  const first = 'out/e2e-full.xml';
  const project = 'out/e2e-full.beautique.json';
  await saveDownload(page, 'Download YFV_full.xml', first);
  await saveDownload(page, 'Save project', project);

  // a reopened project gives exactly the same analysis, in the app and from the CLI
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await expect(preview).toHaveCount(0);
  await page.locator('header input[type=file]').setInputFiles(project);
  // the header has the name of the analysis; the stem of the file names, which was typed, is kept with the project
  await expect(page.locator('.doc-name')).toHaveText('YFV');
  await go(page, 'MCMC');
  await expect(page.getByLabel('Output filename stem')).toHaveValue('YFV_full');
  // the stem is made a safe file name, and follows the name of the analysis when it is cleared
  await page.getByLabel('Output filename stem').fill('my run: 2 (final)');
  await page.getByLabel('Output filename stem').blur();
  await expect(page.getByLabel('Output filename stem')).toHaveValue('my_run_2_final');
  await expect(preview).toContainText('fileName="my_run_2_final.log"');
  // typed a key at a time, a space is an underscore at once and what follows it is kept
  await page.getByLabel('Output filename stem').fill('');
  await page.getByLabel('Output filename stem').pressSequentially('run 2');
  await expect(page.getByLabel('Output filename stem')).toHaveValue('run_2');
  await page.getByLabel('Output filename stem').fill('');
  await page.getByLabel('Output filename stem').blur();
  await expect(page.getByLabel('Output filename stem')).toHaveValue('YFV');
  await go(page, 'Project');
  await page.getByLabel('Analysis name').fill('Yellow fever (all)');
  await page.getByLabel('Analysis name').blur();
  await go(page, 'MCMC');
  await expect(page.getByLabel('Output filename stem')).toHaveValue('Yellow_fever_all');
  // the name, the authors and the description are in a comment at the top of the BEAST file
  await go(page, 'Project');
  await page.getByLabel('Authors').fill('A. Author');
  await page.getByLabel('Description').fill('A first look');
  await expect(preview).toContainText('<!--\n  Analysis: Yellow fever (all)\n  Authors: A. Author\n  Description: A first look\n-->');
  await page.getByLabel('Authors').fill('');
  await page.getByLabel('Description').fill('');
  await page.getByLabel('Analysis name').fill('YFV');
  await go(page, 'MCMC');
  await page.getByLabel('Output filename stem').fill('YFV_full');
  await page.getByLabel('Output filename stem').blur();
  await go(page, 'Partitions');
  // the reopened project has the partition split as it was, with what its codon positions share
  await expect(main.getByRole('row', { name: /^YFV/ })).toContainText('(1 + 2), 3');
  await expect(page.getByLabel('Partition into codon positions')).toHaveValue('12+3');
  await expect(page.getByLabel('Unlink rate heterogeneity model across codon positions')).not.toBeChecked();
  await expect(page.getByLabel('Unlink base frequencies across codon positions')).toBeChecked();
  await go(page, 'Generate');
  const dir = mkdtempSync(join(tmpdir(), 'beautique-e2e-'));
  const reopened = join(dir, 'reopened.xml');
  await saveDownload(page, 'Download YFV_full.xml', reopened);
  expect(readFileSync(reopened, 'utf8')).toBe(readFileSync(first, 'utf8'));

  const fromCli = join(dir, 'cli.xml');
  execFileSync('node', ['packages/cli/dist/beautique.js', 'generate', '-t', project, '-o', fromCli]);
  expect(readFileSync(fromCli, 'utf8')).toBe(readFileSync(first, 'utf8'));

  await go(page, 'Priors');
  await page.screenshot({ path: 'out/app-priors.png' });
  await go(page, 'Partitions');
  await page.screenshot({ path: 'out/app-partitions.png' });
  expect(problems).toEqual([]);
});

test('design taxon sets and a timeline, and use them in a local clock and a birth-death model', async ({ page }) => {
  const problems = watchConsole(page);
  const main = page.getByRole('main');
  const preview = page.getByLabel('XML preview').locator('pre');
  const shot = async (name: string): Promise<void> => {
    if (process.env.SHOTS) await main.locator('section.card').last().screenshot({ path: join(process.env.SHOTS, `${name}.png`) });
  };

  await page.goto('/');
  await go(page, 'Data');
  await page.locator('.dropzone input[type=file]').setInputFiles(FASTA);
  await expect(page.getByText('71 taxa in total')).toBeVisible();

  // the table of taxa: sort by a column, select by part of a label, and exclude taxa from the analysis
  await go(page, 'Tip dates');
  const rows = main.locator('table.rows tbody tr');
  await expect(rows).toHaveCount(71);
  await expect(rows.first()).toContainText('2009_TVP11767_Trinidad');
  await page.getByRole('button', { name: 'Date', exact: true }).click();
  await expect(rows.first()).toContainText('1940');
  await page.getByRole('button', { name: 'Date', exact: true }).click();
  await expect(rows.first()).toContainText('2009');
  // the date is shown as a calendar date, a decimal year and an age, each of which sorts
  await page.getByRole('button', { name: 'Age', exact: true }).click();
  await expect(rows.first().getByRole('cell')).toHaveText(['2009_TVP11767_Trinidad', '2009', '2009.0000', '0', 'year', '']);
  await page.getByRole('button', { name: 'Year', exact: true }).click();
  await expect(rows.first().getByRole('cell')).toHaveText(['1940_AF369693_M112_4_Sudan', '1940', '1940.0000', '69', 'year', '']);
  // the heading of the column for the time scale is highlighted
  await expect(main.getByRole('columnheader', { name: 'Date' })).toHaveClass(/written/);
  await page.getByLabel('Dates specified as').selectOption('age');
  await expect(main.getByRole('columnheader', { name: 'Age' })).toHaveClass(/written/);
  await expect(main.getByRole('columnheader', { name: 'Date' })).not.toHaveClass(/written/);
  await page.getByLabel('Dates specified as').selectOption('calendar');
  // an origin stands as the present: ages are counted from it, and it is written as a date at the top
  await page.getByLabel('Origin').fill('2008-06-01');
  await expect(main.getByText('The origin cannot be before the most recent sample')).toBeVisible();
  await page.getByLabel('Origin').fill('2010-01-01');
  await expect(main.getByText('The origin cannot be before the most recent sample')).toHaveCount(0);
  await expect(rows.first().getByRole('cell').nth(3)).toHaveText('70');
  await expect(preview).toContainText('<date id="origin" value="2010-01-01"/>');
  // times before present have no origin: they are counted back from the most recent sample
  await page.getByLabel('Dates specified as').selectOption('age');
  await expect(page.getByLabel('Origin')).toHaveCount(0);
  await expect(rows.first().getByRole('cell').nth(3)).toHaveText('69');
  await expect(preview).not.toContainText('id="origin"');
  await page.getByLabel('Dates specified as').selectOption('calendar');
  await expect(preview).toContainText('<date id="origin" value="2010-01-01"/>');
  await page.getByLabel('Origin').fill('');
  await expect(main.getByText('2009, the most recent sample')).toBeVisible();
  await expect(rows.first().getByRole('cell').nth(3)).toHaveText('69');
  await expect(preview).not.toContainText('id="origin"');
  // taxa are selected by their dates: within a year, before or after one, in a range, or by their precision
  const dated = page.getByLabel('Select:', { exact: true });
  const date = page.getByLabel('Date to select taxa by');
  await date.fill('1940');
  await expect(main.getByText('1 selected')).toBeVisible();
  await dated.selectOption({ label: 'dated before' });
  await date.fill('1950');
  await expect(main.getByText('3 selected')).toBeVisible();
  await dated.selectOption({ label: 'dated after' });
  await date.fill('1949-12');
  await expect(main.getByText('68 selected')).toBeVisible();
  await date.fill('194');
  await expect(date).toHaveAttribute('aria-invalid', 'true');
  await expect(main.getByText('none selected')).toBeVisible();
  await dated.selectOption({ label: 'dated between' });
  await page.getByLabel('First date of the range').fill('1940');
  await page.getByLabel('Last date of the range').fill('1949-06');
  await expect(main.getByText('3 selected')).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'dates-select.png') });
  await dated.selectOption({ label: 'dated to the year' });
  await expect(main.getByText('71 selected')).toBeVisible();
  await dated.selectOption({ label: 'with no date' });
  await expect(main.getByText('none selected')).toBeVisible();
  await rows.filter({ hasText: 'Uganda' }).nth(0).click();
  await rows.filter({ hasText: 'Uganda' }).nth(1).click({ modifiers: ['ControlOrMeta'] });
  await expect(main.getByText('2 selected')).toBeVisible();
  await page.getByRole('button', { name: 'Exclude 2' }).click();
  await expect(main.getByText('69 taxa in the analysis, 2 excluded.')).toBeVisible();
  await expect(preview).toContainText('ntax=69');
  await expect(preview).not.toContainText('Uganda');
  // excluded taxa are not offered for taxon sets
  await go(page, 'Taxon sets');
  await page.getByRole('button', { name: 'Add taxon set' }).click();
  await expect(page.getByRole('list', { name: 'Taxa not in the set' }).getByRole('listitem')).toHaveCount(69);
  await page.getByRole('button', { name: 'Remove set1' }).click();
  // rows are selected by clicking, and excluded taxa can be brought back
  await go(page, 'Tip dates');
  await page.getByRole('button', { name: 'Status', exact: true }).click();
  await page.getByRole('button', { name: 'Status', exact: true }).click();
  await expect(rows.first()).toContainText('excluded');
  await rows.nth(0).click();
  await rows.nth(1).click({ modifiers: ['Shift'] });
  await page.getByRole('button', { name: 'Include 2' }).click();
  await expect(main.getByText('71 taxa in the analysis.')).toBeVisible();
  await expect(preview).toContainText('ntax=71');

  // a taxon set picked with the filter, and constrained to be a clade
  await go(page, 'Taxon sets');
  await page.getByRole('button', { name: 'Add taxon set' }).click();
  await page.getByLabel('Name').fill('Trinidad');
  // the filter text selects the matching taxa, and the buttons between the lists move the selection
  const outside = page.getByRole('list', { name: 'Taxa not in the set' });
  const inside = page.getByRole('list', { name: 'Taxa in the set' });
  await expect(page.getByRole('button', { name: 'Add →' })).toBeDisabled();
  await expect(main.getByText('none selected')).toBeVisible();
  await page.getByLabel('Select taxa not in the set containing').fill('trinidad');
  await expect(outside.getByRole('listitem')).toHaveCount(71);
  await expect(outside.getByRole('button', { pressed: true })).toHaveCount(7);
  await expect(main.getByText('7 selected')).toBeVisible();
  await page.getByRole('button', { name: 'Add 7' }).click();
  await expect(inside.getByRole('listitem')).toHaveCount(7);
  await expect(outside.getByRole('listitem')).toHaveCount(64);
  // each list has its own box; only one list has a selection, and using one box empties the other
  await page.getByLabel('Select taxa in the set containing').fill('1979');
  await expect(inside.getByRole('button', { pressed: true })).toHaveCount(2);
  await expect(main.getByText('2 selected')).toBeVisible();
  await page.getByLabel('Select taxa not in the set containing').click();
  await expect(page.getByLabel('Select taxa in the set containing')).toHaveValue('');
  await page.getByLabel('Select taxa not in the set containing').fill('brazil');
  await expect(inside.getByRole('button', { pressed: true })).toHaveCount(0);
  const brazil = await outside.getByRole('button', { pressed: true }).count();
  expect(brazil).toBeGreaterThan(0);
  await expect(main.getByText(`${brazil} selected`)).toBeVisible();
  // a click in the other list takes the selection there
  await inside.getByRole('listitem').nth(0).getByRole('button').click({ modifiers: ['ControlOrMeta'] });
  await expect(outside.getByRole('button', { pressed: true })).toHaveCount(0);
  await expect(page.getByLabel('Select taxa not in the set containing')).toHaveValue('');
  await expect(main.getByText('1 selected')).toBeVisible();
  await inside.getByRole('listitem').nth(0).getByRole('button').click();
  await expect(main.getByText('none selected')).toBeVisible();
  // dragging over a list selects the taxa from where the drag starts to where it ends
  const first = (await outside.getByRole('listitem').nth(1).boundingBox())!;
  const last = (await outside.getByRole('listitem').nth(4).boundingBox())!;
  await page.mouse.move(first.x + 20, first.y + first.height / 2);
  await page.mouse.down();
  await page.mouse.move(last.x + 20, last.y + last.height / 2, { steps: 5 });
  await expect(outside.getByRole('button', { pressed: true })).toHaveCount(4);
  await page.mouse.move(first.x + 20, first.y + first.height * 1.5, { steps: 3 });
  await page.mouse.up();
  await expect(outside.getByRole('button', { pressed: true })).toHaveCount(2);
  await expect(main.getByText('2 selected')).toBeVisible();
  // moving the pointer afterwards changes nothing, and the keyboard still selects
  await page.mouse.move(last.x + 20, last.y + last.height / 2);
  await expect(outside.getByRole('button', { pressed: true })).toHaveCount(2);
  await outside.getByRole('listitem').nth(6).getByRole('button').press('Enter');
  await expect(outside.getByRole('button', { pressed: true })).toHaveCount(1);
  await outside.getByRole('listitem').nth(6).getByRole('button').press('Enter');
  await expect(main.getByText('none selected')).toBeVisible();

  // one taxon picked with a click and taken out again
  await inside.getByRole('button', { name: '1954_U52416_Trinidad54_Trinidad' }).click();
  await expect(inside.getByRole('button', { pressed: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Remove 1' }).click();
  await expect(inside.getByRole('listitem')).toHaveCount(6);
  // several picked with shift and ctrl, and a double-click to move one
  await outside.getByRole('listitem').nth(0).getByRole('button').click();
  await outside.getByRole('listitem').nth(2).getByRole('button').click({ modifiers: ['Shift'] });
  await outside.getByRole('listitem').nth(5).getByRole('button').click({ modifiers: ['ControlOrMeta'] });
  await expect(outside.getByRole('button', { pressed: true })).toHaveCount(4);
  await page.getByRole('button', { name: 'Add 4' }).click();
  await expect(inside.getByRole('listitem')).toHaveCount(10);
  await page.getByRole('button', { name: 'Remove 4' }).click();
  const moved = (await outside.getByRole('listitem').nth(0).textContent()) as string;
  await outside.getByRole('button', { name: moved.trim(), exact: true }).dblclick();
  await expect(inside.getByRole('listitem')).toHaveCount(7);
  await inside.getByRole('button', { name: moved.trim(), exact: true }).dblclick();
  await expect(inside.getByRole('listitem')).toHaveCount(6);
  await page.getByLabel('Constrain to be a clade').check();
  await expect(preview).toContainText('<taxa id="Trinidad">');
  await expect(preview).toContainText('<monophylyStatistic id="monophyly(Trinidad)">');
  await shot('taxon-sets');

  // a name that cannot be an XML id is reported against the step
  await page.getByLabel('Name').fill('Trinidad clade');
  await expect(main.getByText('The taxon set has a name with spaces')).toBeVisible();
  await expect(page.getByRole('navigation').getByTitle('Problems to fix')).toHaveText('1');
  await page.getByLabel('Name').fill('Trinidad');

  // a timeline with two transition dates
  await go(page, 'Timelines');
  await page.getByRole('button', { name: 'Add timeline' }).click();
  await page.getByLabel('Name').fill('eras');
  await page.getByLabel('Epochs are given as').selectOption('dates');
  await page.getByRole('button', { name: 'Add a date' }).click();
  await page.getByRole('textbox', { name: 'Transition date 1' }).fill('1995-06-15');
  await page.getByRole('button', { name: 'Add a date' }).click();
  await page.getByRole('textbox', { name: 'Transition date 2' }).fill('2010-01-01');
  await expect(main.getByText('2010-01-01 is not before the most recent sample')).toBeVisible();
  await page.getByRole('textbox', { name: 'Transition date 2' }).fill('1980-01-01');
  await expect(main.locator('.card.stack tbody tr').nth(1).getByRole('cell')).toContainText(['2', '1980-01-01', '1995-06-15']);
  // the table counts the tips in each epoch: all 71 between them
  const epochTips = main.locator('.card.stack tbody tr td:last-child');
  await expect(epochTips).toHaveCount(3);
  expect((await epochTips.allTextContents()).map(Number).reduce((a, b) => a + b, 0)).toBe(71);
  await expect(main.getByRole('img', { name: 'Timeline with 3 epochs' })).toBeVisible();
  // the epochs run from one date to another, as calendar dates and as decimal years; the present has its date in the picture
  const epochs = main.locator('.scroller table');
  await expect(epochs.locator('thead th')).toHaveText(['Epoch', 'From', 'To', 'From (decimal year)', 'To (decimal year)', 'Tips']);
  await expect(epochs.locator('tbody tr').nth(0).getByRole('cell').nth(1)).toHaveText('1995-06-15');
  await expect(epochs.locator('tbody tr').nth(0).getByRole('cell').nth(2)).toHaveText('2009-01-01');
  await expect(epochs.locator('tbody tr').nth(2).getByRole('cell').nth(1)).toHaveText('');
  await expect(epochs.locator('tbody tr').nth(2).getByRole('cell').nth(4)).toHaveText('1980');
  await expect(main.locator('.timeline-chart .present-date')).toContainText('2009-01-01');
  await shot('timelines');

  // clicking anywhere on a row selects it; the Remove button is beside the row, not part of it
  await page.getByRole('button', { name: 'Add timeline' }).click();
  await expect(page.getByLabel('Name')).toHaveValue('timeline2');
  await main.getByRole('cell', { name: '3 epochs' }).click();
  await expect(page.getByLabel('Name')).toHaveValue('eras');
  await page.getByRole('button', { name: 'Remove timeline2' }).click();
  await expect(main.getByRole('row')).toHaveCount(2 + 4);
  await expect(page.getByLabel('Name')).toHaveValue('eras');

  // the time scale is chosen in the Tip dates step; explanations are in the Guide, which an (i) button brings to the front
  await expect(main.getByText('Times are given as calendar dates')).toBeVisible();
  await main.getByRole('button', { name: 'Tip dates' }).click();
  await main.getByTitle('About the time scale').click();
  await expect(page.locator('#pane-guide section.highlighted')).toContainText('how the sampling dates of the taxa are written');
  await expect(main.getByRole('note')).toHaveCount(0);
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'page-dates.png') });
  await page.getByRole('tab', { name: 'XML preview' }).click();
  await expect(page.locator('#pane-guide')).toBeHidden();

  // changing the time scale gives the transitions of the timelines in the new one
  await page.getByLabel('Dates specified as').selectOption('age');
  await go(page, 'Timelines');
  await expect(page.getByLabel('Epochs are given as')).toHaveValue('heights');
  await expect(page.getByRole('textbox', { name: 'Transition time 1' })).toHaveValue('13.54795');
  await expect(main.locator('.scroller table thead th')).toHaveText(['Epoch', 'From (years ago)', 'To (years ago)', 'Tips']);
  await expect(main.getByRole('img', { name: 'Timeline with 3 epochs' })).toBeVisible();
  await go(page, 'Tip dates');
  await page.getByLabel('Dates specified as').selectOption('decimal');
  await go(page, 'Timelines');
  await expect(page.getByRole('textbox', { name: 'Transition date 2' })).toHaveValue('1980');
  await go(page, 'Tip dates');
  await page.getByLabel('Dates specified as').selectOption('calendar');
  await go(page, 'Timelines');
  await expect(page.getByLabel('Epochs are given as')).toHaveValue('dates');
  await expect(page.getByRole('textbox', { name: 'Transition date 1' })).toHaveValue('1995-06-15');
  await expect(page.getByRole('textbox', { name: 'Transition date 2' })).toHaveValue('1980-01-01');

  await go(page, 'Priors');
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'page-priors.png') });

  // local clocks on clades need a taxon set
  await go(page, 'Clock');
  await page.getByLabel('Model', { exact: true }).selectOption('clock.localClade');
  await expect(main.getByText('Clades with their own rate needs at least one taxon set')).toBeVisible();
  await page.getByRole('checkbox', { name: /Trinidad/ }).check();
  await expect(preview).toContainText('<localClockModel id="branchRates">');
  await expect(preview).toContainText('<parameter id="Trinidad.rate"');
  await shot('clock');

  // the epoch clock takes the timeline
  await page.getByLabel('Model', { exact: true }).selectOption('clock.epoch');
  await page.getByLabel('Timeline').selectOption({ label: 'eras' });
  await expect(preview).toContainText('<epoch transitionTime="29">');
  await page.getByLabel('Model', { exact: true }).selectOption('clock.localClade');
  await page.getByRole('checkbox', { name: /Trinidad/ }).check();

  // birth-death-sampling in the epochs of the timeline
  await go(page, 'Tree prior');
  await main.locator('section.card').filter({ has: page.getByRole('heading', { name: 'Tree prior', exact: true }) }).getByLabel('Model', { exact: true }).selectOption('treePrior.episodicBirthDeathSampling');
  await page.getByLabel('Timeline').selectOption({ label: 'eras' });
  await expect(preview).toContainText('<parameter value="0 13.54795 29"/>');
  await expect(preview).toContainText('<coalescentSimulator id="startingTree" height="138">');

  await go(page, 'Priors');
  await expect(main.getByText('Trinidad.rate')).toBeVisible();
  await expect(main.getByText('ebds.birthRate')).toBeVisible();

  await go(page, 'MCMC');
  await page.getByLabel('Chain length').fill('2000');
  await page.getByLabel('Output filename stem').fill('YFV_m3');
  await expect(page.getByRole('navigation').getByTitle('Problems to fix')).toHaveCount(0);

  // the saved project gives the same XML from the command line
  await go(page, 'Generate');
  const dir = mkdtempSync(join(tmpdir(), 'beautique-e2e-'));
  const fromApp = join(dir, 'app.xml');
  const project = join(dir, 'project.json');
  const fromCli = join(dir, 'cli.xml');
  await saveDownload(page, 'Download YFV_m3.xml', fromApp);
  await saveDownload(page, 'Save project', project);
  execFileSync('node', ['packages/cli/dist/beautique.js', 'generate', '-t', project, '-o', fromCli]);
  expect(readFileSync(fromApp, 'utf8')).toBe(readFileSync(fromCli, 'utf8'));
  if (process.env.SHOTS) execFileSync('cp', [fromApp, join(process.env.SHOTS, 'YFV_m3.xml')]);

  expect(problems).toEqual([]);
});

test('tips without dates: a skygrid asks for a timeline, in years before the present unless an origin dates the tips', async ({ page }) => {
  const problems = watchConsole(page);
  const main = page.getByRole('main');
  const preview = page.getByLabel('XML preview').locator('pre');

  await page.goto('/');
  await go(page, 'Data');
  await page.locator('.dropzone input[type=file]').setInputFiles(FASTA);
  await expect(page.getByText('71 taxa in total')).toBeVisible();
  await go(page, 'Tip dates');
  await page.getByLabel('Tip dates', { exact: true }).selectOption('none');
  // an origin can be given all the same: it would be the date of the tips
  await expect(page.getByLabel('Origin')).toHaveValue('');
  await expect(main.getByText('none: times are in years before the present')).toBeVisible();

  // with dated tips a skygrid is given a timeline that fits the dates; without dates it has none, and asks
  await go(page, 'Tree prior');
  await main.locator('section.card').filter({ has: page.getByRole('heading', { name: 'Tree prior', exact: true }) }).getByLabel('Model', { exact: true }).selectOption('treePrior.skygrid');
  await expect(page.getByLabel('Timeline', { exact: true })).toHaveValue('');
  await expect(main.getByText('Timeline needs a timeline')).toBeVisible();
  await main.getByRole('button', { name: 'Edit timelines' }).click();

  // no date for the present: epochs of equal duration, or transitions at times before the present
  await expect(main.getByText('The tips have no dates, so times are given in years before the present.')).toBeVisible();
  await expect(main.locator('table.selectable tbody tr')).toHaveCount(0);
  await page.getByRole('button', { name: 'Add timeline' }).click();
  await expect(page.getByLabel('Epochs are given as').locator('option')).toHaveText(['Epochs of equal duration', 'Transitions at times before the present']);
  await page.getByLabel('Epochs are given as').selectOption('heights');
  await page.getByRole('button', { name: 'Add a time' }).click();
  await page.getByRole('textbox', { name: 'Transition time 1' }).fill('0.05');
  await expect(main.getByRole('columnheader', { name: 'From (years ago)' })).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'page-timelines-undated.png') });
  await go(page, 'Tree prior');
  await page.getByLabel('Timeline', { exact: true }).selectOption({ label: 'timeline1' });
  await expect(main.getByText('Timeline needs a timeline')).toHaveCount(0);
  await expect(preview).toContainText('<epochs id="timeline1.epochs" transitionTimes="0.05" units="years">');
  await expect(preview).toContainText('id="skygrid.logPopSize" dimension="2"');
  await expect(preview).not.toContainText('id="origin"');

  // an origin is the date of the tips: transitions can then be at dates before it
  await go(page, 'Tip dates');
  await page.getByLabel('Origin').fill('2010-06-01');
  await expect(preview).toContainText('<date id="origin" value="2010-06-01"/>');
  await go(page, 'Timelines');
  await expect(main.getByText('Times are given as calendar dates')).toBeVisible();
  await expect(page.getByLabel('Epochs are given as').locator('option')).toHaveText([
    'Epochs of equal duration',
    'Transitions at calendar dates',
    'Transitions at times before the present',
  ]);
  await page.getByLabel('Epochs are given as').selectOption('dates');
  await page.getByRole('button', { name: 'Add a date' }).click();
  await page.getByRole('textbox', { name: 'Transition date 1' }).fill('2010-09-01');
  await expect(main.getByText('2010-09-01 is not before the origin')).toBeVisible();
  await page.getByRole('textbox', { name: 'Transition date 1' }).fill('2009-06-15');
  await page.getByRole('button', { name: 'Add a date' }).click();
  await page.getByRole('textbox', { name: 'Transition date 2' }).fill('2005-01-01');
  // the epochs are shown by their dates, with the tips all in the most recent
  await expect(main.locator('.scroller tbody tr').first().getByRole('cell')).toHaveText(['1', '2009-06-15', '2010-06-01', '2009.4521', '2010.4137', '71']);
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'page-timelines-undated-origin.png') });
  await expect(preview).toContainText('<epochs id="timeline1.epochs" origin="2010-06-01">');
  await expect(preview).toContainText('<date value="2009-06-15"/>');
  await expect(preview).toContainText('id="skygrid.logPopSize" dimension="3"');

  // without the origin again, the dates have nothing to be counted from
  await go(page, 'Tip dates');
  await page.getByLabel('Origin').fill('');
  await go(page, 'Timelines');
  await expect(main.getByText('Transitions given as dates need the tips to be dated, or an origin date')).toBeVisible();
  expect(problems).toEqual([]);
});

test('choose whether BEAST writes the operator analysis, and when it saves checkpoints', async ({ page }) => {
  const problems = watchConsole(page);
  await page.goto('/');
  await go(page, 'Data');
  await page.locator('.dropzone input[type=file]').setInputFiles(FASTA);
  await expect(page.getByText('71 taxa in total')).toBeVisible();
  const main = page.getByRole('main');
  const preview = page.getByLabel('XML preview').locator('pre');

  await go(page, 'MCMC');
  const analysis = page.getByLabel('Write the operator analysis to a file');
  const atEnd = page.getByLabel('Save a checkpoint at the end of the chain');
  const asItRuns = page.getByLabel('Save a checkpoint as the chain runs');
  const every = page.getByLabel('Save a checkpoint every');
  /** The files that the explanation of the stem, in the Guide, says BEAST will write. */
  const files = async (): Promise<string> => {
    const info = main.getByTitle('About Output filename stem');
    if ((await info.getAttribute('aria-expanded')) !== 'true') await info.click();
    const text = await page.locator('#pane-guide section.highlighted p').first().innerText();
    return text.split('. ')[0];
  };

  // as it is to begin with: everything is written, with a checkpoint every million states and one at the end
  await expect(analysis).toBeChecked();
  await expect(atEnd).toBeChecked();
  await expect(asItRuns).toBeChecked();
  await expect(every).toHaveAttribute('placeholder', '1,000,000');
  await expect(preview).toContainText('chainLength="10000000" autoOptimize="true" operatorAnalysis="YFV.ops"');
  await expect(preview).toContainText('checkpointEvery="1000000" checkpointFinal="10000000" fileName="YFV.chkpt"');
  expect(await files()).toBe('BEAST will write YFV.log, YFV.trees, YFV.ops and YFV.chkpt');
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'mcmc.png'), fullPage: true });

  await analysis.uncheck();
  await expect(preview).toContainText('chainLength="10000000" autoOptimize="true">');
  await expect(preview).not.toContainText('.ops');
  expect(await files()).toBe('BEAST will write YFV.log, YFV.trees and YFV.chkpt');

  // the number of states between checkpoints is checked, and is asked for only when checkpoints are saved as the chain runs
  await every.fill('0');
  await expect(main.getByText('Save a checkpoint every must be at least 1')).toBeVisible();
  await expect(page.getByRole('navigation').getByTitle('Problems to fix')).toHaveText('1');
  await asItRuns.uncheck();
  await expect(every).toHaveCount(0);
  await expect(page.getByRole('navigation').getByTitle('Problems to fix')).toHaveCount(0);
  await expect(preview).toContainText('checkpointEvery="10000000" checkpointFinal="10000000"');
  await asItRuns.check();
  await every.fill('250000');
  await expect(preview).toContainText('checkpointEvery="250000" checkpointFinal="10000000"');
  // a number of states is shown with its thousands separated once it has been typed
  await every.blur();
  await expect(every).toHaveValue('250,000');
  await atEnd.uncheck();
  await expect(preview).toContainText('checkpointEvery="250000" checkpointFinal="-1"');

  await go(page, 'Generate');
  const dir = mkdtempSync(join(tmpdir(), 'beautique-e2e-'));
  const fromApp = join(dir, 'app.xml');
  await saveDownload(page, 'Download YFV.xml', fromApp);
  const fromCli = join(dir, 'cli.xml');
  const settings = ['mcmc.operatorAnalysis=false', 'mcmc.checkpointFinal=false', 'mcmc.checkpointEvery=250000'].flatMap((s) => ['-s', s]);
  execFileSync('node', ['packages/cli/dist/beautique.js', 'generate', '-f', FASTA, ...settings, '-o', fromCli]);
  expect(readFileSync(fromApp, 'utf8')).toBe(readFileSync(fromCli, 'utf8'));

  // numbers of states are shown with commas between their thousands, and may be typed with them or without
  await go(page, 'MCMC');
  const length = page.getByLabel('Chain length');
  await expect(length).toHaveAttribute('placeholder', '10,000,000');
  await expect(page.getByLabel('Log parameters and trees every')).toHaveAttribute('placeholder', '1,000');
  await expect(every).toHaveValue('250,000');
  await length.fill('2,500,000');
  await expect(preview).toContainText('chainLength="2500000"');
  await length.pressSequentially('0');
  await expect(preview).toContainText('chainLength="25000000"');
  await expect(length).toHaveValue('2,500,0000');
  await length.blur();
  await expect(length).toHaveValue('25,000,000');
  await length.fill('1e6');
  await expect(preview).toContainText('chainLength="1000000"');
  await length.blur();
  await expect(length).toHaveValue('1,000,000');
  // what is not a whole number is said to be so, and is shown as it was read; what is not a number is left as it was typed
  await length.fill('1,5.5');
  await length.blur();
  await expect(length).toHaveValue('15.5');
  await expect(main.getByText('Chain length must be a whole number')).toBeVisible();
  await length.fill('many');
  await length.blur();
  await expect(length).toHaveValue('many');
  await expect(main.getByText('Chain length must be a number')).toBeVisible();
  // an empty box is the default again
  await length.fill('');
  await length.blur();
  await expect(length).toHaveValue('');
  await expect(preview).toContainText('chainLength="10000000"');
  await expect(page.getByRole('navigation').getByTitle('Problems to fix')).toHaveCount(0);
  // the command line takes plain numbers only
  let refused = '';
  try {
    execFileSync('node', ['packages/cli/dist/beautique.js', 'generate', '-f', FASTA, '-s', 'mcmc.chainLength=2,500,000', '-o', fromCli], { stdio: 'pipe' });
  } catch (e) {
    refused = String((e as { stderr?: Buffer }).stderr);
  }
  expect(refused).toContain('Chain length must be a number');

  // with no checkpoint asked for, nothing is said of one in the BEAST file
  await asItRuns.uncheck();
  await expect(preview).not.toContainText('heckpoint');
  expect(await files()).toBe('BEAST will write YFV.log and YFV.trees');
  expect(problems).toEqual([]);
});

test('only small whole numbers have a spinner, and any number can be typed in the other boxes', async ({ page }) => {
  const problems = watchConsole(page);
  const preview = page.getByLabel('XML preview').locator('pre');

  await page.goto('/');
  await go(page, 'Data');
  await page.locator('.dropzone input[type=file]').setInputFiles(FASTA);
  await expect(page.getByText('71 taxa in total')).toBeVisible();

  await go(page, 'Tree prior');
  await expect(page.getByLabel('Population size for the simulation')).toHaveAttribute('type', 'text');
  await page
    .getByRole('main')
    .locator('section.card')
    .filter({ has: page.getByRole('heading', { name: 'Tree prior', exact: true }) })
    .getByLabel('Model', { exact: true })
    .selectOption('treePrior.skygrid');
  await go(page, 'Partitions');
  await expect(page.getByLabel('Number of rate categories')).toHaveAttribute('type', 'number');
  await go(page, 'MCMC');
  await expect(page.getByLabel('Chain length')).toHaveAttribute('type', 'text');

  // a real number is typed as text: a trailing point or an exponent is not lost while typing
  await go(page, 'Clock');
  await page.getByLabel('Clock rate', { exact: true }).selectOption('fixed');
  const rate = page.getByLabel('Fixed rate');
  await expect(rate).toHaveAttribute('type', 'text');
  await rate.fill('');
  await rate.pressSequentially('2.');
  await expect(rate).toHaveValue('2.');
  await rate.pressSequentially('5e-4');
  await expect(rate).toHaveValue('2.5e-4');
  await expect(preview).toContainText('<parameter id="clock.rate" value="0.00025"');
  await rate.fill('fast');
  await expect(page.getByRole('main').getByText(/must be a number/)).toBeVisible();

  expect(problems).toEqual([]);
});

test('reloading the page or starting afresh asks first when there is work that was not saved', async ({ page }) => {
  const dialogs: string[] = [];
  page.on('dialog', (dialog) => {
    dialogs.push(dialog.type());
    void dialog.accept();
  });
  await page.goto('/');
  // nothing to lose yet
  await page.reload();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  expect(dialogs).toEqual([]);
  await page.getByRole('navigation').getByRole('button', { name: /^Data/ }).click();
  await page.locator('.dropzone input[type=file]').setInputFiles('examples/data/YFV.fasta');
  await expect(page.getByText('71 taxa in total')).toBeVisible();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  expect(dialogs).toEqual(['confirm']);
  await page.getByRole('navigation').getByRole('button', { name: /^Data/ }).click();
  await page.locator('.dropzone input[type=file]').setInputFiles('examples/data/YFV.fasta');
  await expect(page.getByText('71 taxa in total')).toBeVisible();
  // saved as a project, there is nothing to lose
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save project' }).click();
  await downloading;
  await page.reload();
  expect(dialogs).toEqual(['confirm']);
  await page.getByRole('navigation').getByRole('button', { name: /^Data/ }).click();
  await page.locator('.dropzone input[type=file]').setInputFiles('examples/data/YFV.fasta');
  await expect(page.getByText('71 taxa in total')).toBeVisible();
  await page.reload();
  expect(dialogs).toEqual(['confirm', 'beforeunload']);
});
