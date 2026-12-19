import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

async function go(page: Page, step: string): Promise<void> {
  await page.getByRole('navigation').getByRole('button', { name: new RegExp(`^${step}`) }).click();
}

async function saveDownload(page: Page, button: string, path: string): Promise<void> {
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: button }).click();
  await (await downloading).saveAs(path);
}

const FASTA = 'examples/data/YFV.fasta';
const METADATA = 'examples/data/YFV_metadata.tsv';

test('load metadata, take dates from it, and add discrete and continuous traits', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text());
  });
  page.on('pageerror', (e) => problems.push(e.message));
  const main = page.getByRole('main');
  const preview = page.getByLabel('XML preview').locator('pre');
  const shot = async (name: string): Promise<void> => {
    if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, `${name}.png`) });
  };

  await page.goto('/');
  await go(page, 'Data');
  await page.locator('.dropzone input[type=file]').setInputFiles([FASTA, METADATA]);
  await expect(page.getByText('71 taxa in total')).toBeVisible();
  const table = main.getByRole('row', { name: /^YFV_metadata/ });
  await expect(table).toContainText('71');
  await expect(page.getByLabel('Taxon key of YFV_metadata')).toHaveValue('0');
  await shot('metadata');

  // dates from a metadata column give the same dates as the labels
  await go(page, 'Tip dates');
  await page.getByLabel('Tip dates').selectOption('column');
  await expect(main.getByText('Choose the metadata column that holds the sampling dates')).toHaveCount(0);
  // only the column that holds dates is offered, by its name alone
  await expect(page.getByLabel('Date column').locator('option')).toHaveText(['Choose…', 'year']);
  await page.getByLabel('Date column').selectOption({ label: 'year' });
  await expect(page.getByText('71 of 71 taxa dated, from 1940.000 to 2009.000')).toBeVisible();

  // a discrete trait from a metadata column
  await go(page, 'Traits');
  await page.getByRole('button', { name: 'Add trait' }).click();
  await expect(main.getByText('The trait needs to be told where its values come from')).toBeVisible();
  await expect(page.getByRole('navigation').getByTitle('Problems to fix')).toHaveText('1');
  await page.getByLabel('Name').fill('country');
  await page.getByLabel('Values').selectOption({ label: 'country (YFV_metadata; e.g. Trinidad)' });
  await expect(main.getByText('18 states among 71 taxa')).toBeVisible();
  await expect(main.getByRole('row', { name: 'Brazil 21' })).toBeVisible();
  await expect(preview).toContainText('<generalDataType id="country.dataType">');
  await expect(preview).toContainText('<parameter id="country.rates" dimension="153" value="1" lower="0"/>');
  await page.getByLabel('Rates between states').selectOption('asymmetric');
  await expect(preview).toContainText('<parameter id="country.rates" dimension="306" value="1" lower="0"/>');
  // the likelihood is the standard one until the states of ancestors, or the changes of state, are asked for
  await expect(preview).toContainText('<treeDataLikelihood id="country.treeLikelihood"');
  await expect(preview).not.toContainText('<trait name="country.states"');
  await page.getByLabel('Reconstruct the states of ancestors').check();
  await expect(preview).toContainText('<ancestralTreeLikelihood id="country.treeLikelihood"');
  await expect(preview).toContainText('<trait name="country.states" tag="country">');
  await page.getByLabel('Count the changes of state').check();
  await expect(preview).toContainText('<markovJumpsTreeLikelihood id="country.treeLikelihood"');
  await expect(preview).toContainText('<trait name="country.states" tag="country">');
  await shot('trait-discrete');

  // a continuous trait: choosing numbers makes it continuous, and a second value can be added
  await page.getByRole('button', { name: 'Add trait' }).click();
  await page.getByLabel('Name').fill('country');
  await expect(main.getByText('The trait has the same name as another')).toBeVisible();
  await page.getByLabel('Name').fill('location');
  await page.getByLabel('Values').selectOption({ label: 'latitude (YFV_metadata; e.g. 10.4)' });
  await expect(page.getByLabel('Type')).toHaveValue('continuous');
  await page.getByLabel('Second value (longitude)').selectOption({ label: 'longitude (YFV_metadata; e.g. -61.3)' });
  await expect(main.getByRole('row', { name: '2 -80.1 40.5' })).toBeVisible();
  await page.getByLabel('The values are latitude and longitude').check();
  await expect(preview).toContainText('<traitDataLikelihood id="location.traitLikelihood" traitName="location"');
  await expect(preview).toContainText('displacementScheme="greatCircleDistance"');
  await expect(preview).toContainText(/<attr name="location">\s*10.4 -61.3\s*<\/attr>/);
  await shot('trait-continuous');

  await go(page, 'Priors');
  await expect(main.getByText('country.clock.rate')).toBeVisible();
  await go(page, 'MCMC');
  await page.getByLabel('Chain length').fill('2000');
  await page.getByLabel('Output filename stem').fill('YFV_m4');
  await expect(page.getByRole('navigation').getByTitle('Problems to fix')).toHaveCount(0);

  // the project keeps the metadata: the CLI and a reopened project give the same XML
  await go(page, 'Generate');
  const dir = mkdtempSync(join(tmpdir(), 'beautique-e2e-'));
  const fromApp = join(dir, 'app.xml');
  const project = join(dir, 'project.json');
  const fromCli = join(dir, 'cli.xml');
  const reopened = join(dir, 'reopened.xml');
  await saveDownload(page, 'Download YFV_m4.xml', fromApp);
  await saveDownload(page, 'Save project', project);
  execFileSync('node', ['packages/cli/dist/beautique.js', 'generate', '-t', project, '-o', fromCli], { stdio: 'pipe' });
  expect(readFileSync(fromCli, 'utf8')).toBe(readFileSync(fromApp, 'utf8'));

  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'New' }).click();
  await page.locator('header input[type=file]').setInputFiles(project);
  await go(page, 'Traits');
  await expect(main.getByRole('row', { name: /^location continuous Continuous phylogeography/ })).toBeVisible();
  await go(page, 'Generate');
  await saveDownload(page, 'Download YFV_m4.xml', reopened);
  expect(readFileSync(reopened, 'utf8')).toBe(readFileSync(fromApp, 'utf8'));
  if (process.env.SHOTS) copyFileSync(fromApp, join(process.env.SHOTS, 'YFV_m4.xml'));

  expect(problems).toEqual([]);
});

test('the table of taxa of the Data step shows chosen metadata columns, and excludes taxa', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text());
  });
  page.on('pageerror', (e) => problems.push(e.message));
  const main = page.getByRole('main');
  const preview = page.getByLabel('XML preview').locator('pre');
  const rows = main.locator('table.rows tbody tr');
  const headings = main.locator('table.rows thead th');

  await page.goto('/');
  await go(page, 'Data');
  // with sequences alone, the fields of the labels are the columns
  await page.locator('.dropzone input[type=file]').setInputFiles(FASTA);
  await expect(rows).toHaveCount(71);
  await expect(headings).toHaveText(['Label', 'Field 1', 'Field 2', 'Field 3', 'Field 4', 'Status']);
  // dragging over the rows and out of the table selects rows, and none of the text of the page
  const from = (await rows.nth(1).boundingBox())!;
  const to = (await rows.nth(4).boundingBox())!;
  await page.mouse.move(from.x + 30, from.y + 5);
  await page.mouse.down();
  await page.mouse.move(to.x + 60, to.y + 5, { steps: 4 });
  await expect(main.locator('table.rows tbody tr.selected')).toHaveCount(4);
  await page.mouse.move(from.x + 60, 40, { steps: 8 });
  await page.mouse.up();
  expect(await page.evaluate(() => String(window.getSelection()))).toBe('');
  await rows.nth(1).click();
  await rows.nth(1).click({ modifiers: ['ControlOrMeta'] });
  // with metadata, its first columns are
  await page.locator('.dropzone input[type=file]').setInputFiles(METADATA);
  await expect(headings).toHaveCount(6);
  await expect(headings.nth(1)).not.toHaveText('Field 1');

  // the columns are chosen from a list
  await main.getByRole('button', { name: 'Columns' }).click();
  const list = page.getByRole('group', { name: 'Columns to show' });
  await list.getByRole('button', { name: 'Show none' }).click();
  await expect(headings).toHaveText(['Label', 'Status']);
  await list.getByLabel('Taxon key').check();
  await list.getByLabel('country').check();
  await expect(headings).toHaveText(['Label', 'Taxon key', 'country', 'Status']);
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'data-taxa-columns.png') });
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);

  // a column sorts, and what it holds can be searched to select taxa, which are then excluded
  await main.getByRole('button', { name: 'country', exact: true }).click();
  await expect(rows.first().getByRole('cell').nth(2)).toHaveText('Angola');
  await page.getByLabel('Select taxa containing').fill('uganda');
  await expect(main.getByText('2 selected')).toBeVisible();
  await page.getByRole('button', { name: 'Exclude 2' }).click();
  await expect(main.getByText('69 taxa in total, with 2 more excluded')).toBeVisible();
  await expect(main.locator('table.rows tbody tr.excluded')).toHaveCount(2);
  await expect(preview).toContainText('ntax=69');
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'data-taxa.png') });
  // the same taxa are excluded in the Tip dates step, and can be brought back here
  await go(page, 'Tip dates');
  await expect(main.getByText('69 taxa in the analysis, 2 excluded.')).toBeVisible();
  await go(page, 'Data');
  await expect(headings).toHaveText(['Label', 'Taxon key', 'country', 'Status']);
  await page.getByLabel('Select taxa containing').fill('uganda');
  await page.getByRole('button', { name: 'Include 2' }).click();
  await expect(page.getByText('71 taxa in total')).toBeVisible();

  // taxa are selected by what a column holds, whether the column is shown or not
  const by = page.getByLabel('Column to select taxa by');
  const how = page.getByLabel('How the column is compared');
  const typed = page.getByLabel('Select taxa containing');
  const selected = main.locator('table.rows tbody tr.selected');
  await typed.fill('');
  await by.selectOption({ label: 'country' });
  await how.selectOption({ label: 'is' });
  await typed.fill('brazil');
  await expect(selected).toHaveCount(21);
  await how.selectOption({ label: 'is not' });
  await expect(selected).toHaveCount(50);
  await how.selectOption({ label: 'starts with' });
  await typed.fill('u');
  await expect(selected).toHaveCount(2);
  // numbers are compared as numbers
  await by.selectOption({ label: 'year' });
  await how.selectOption({ label: 'is less than' });
  await typed.fill('1950');
  await expect(selected).toHaveCount(3);
  await expect(main.getByText('3 selected')).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'data-select.png') });
  await how.selectOption({ label: 'is empty' });
  await expect(typed).toBeDisabled();
  await expect(selected).toHaveCount(0);
  await how.selectOption({ label: 'is not empty' });
  await expect(selected).toHaveCount(71);
  // with any column, what is typed is looked for in the label and in the columns shown
  await by.selectOption({ label: 'Any column' });
  await expect(how).toHaveValue('notEmpty');
  await how.selectOption({ label: 'contains' });
  await typed.fill('');

  // the label is as in the file, or made of the taxon key and metadata columns
  await main.getByRole('button', { name: 'Label', exact: true }).click();
  await expect(rows.first().getByRole('cell').first()).toHaveText('1940_AF369693_M112_4_Sudan');
  const builder = main.getByRole('group', { name: 'Label' });
  await builder.getByLabel('Add a metadata column to the label').selectOption({ label: 'country' });
  await builder.getByLabel('Add a metadata column to the label').selectOption({ label: 'year' });
  await expect(rows.first().getByRole('cell').first()).toHaveText('1940_AF369693_M112_4_Sudan|Sudan|1940');
  await expect(main.getByText('For example: 2009_TVP11767_Trinidad|Trinidad|2009')).toBeVisible();
  await expect(preview).toContainText('<taxon id="2009_TVP11767_Trinidad|Trinidad|2009">');
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'data-label.png') });
  // the taxa of a taxon set are listed by these labels
  await go(page, 'Taxon sets');
  await page.getByRole('button', { name: 'Add taxon set' }).click();
  const outside = page.getByRole('list', { name: 'Taxa not in the set' });
  await expect(outside.getByRole('button', { name: '2009_TVP11767_Trinidad|Trinidad|2009' })).toBeVisible();
  await outside.getByRole('button', { name: '2009_TVP11767_Trinidad|Trinidad|2009' }).dblclick();
  await expect(page.getByRole('list', { name: 'Taxa in the set' }).getByRole('listitem')).toHaveText(['2009_TVP11767_Trinidad|Trinidad|2009']);
  await page.getByRole('button', { name: 'Remove set1' }).click();
  await go(page, 'Data');
  // the selected taxa alone are kept, or alone are left out
  await page.getByLabel('Select taxa containing').fill('uganda');
  await page.getByRole('button', { name: 'Include only' }).click();
  await expect(main.locator('table.rows tbody tr.excluded')).toHaveCount(69);
  await page.getByRole('button', { name: 'Exclude only' }).click();
  await expect(main.locator('table.rows tbody tr.excluded')).toHaveCount(2);
  await page.getByRole('button', { name: 'Include 2' }).click();
  await expect(main.locator('table.rows tbody tr.excluded')).toHaveCount(0);
  await page.getByLabel('Select taxa containing').fill('');
  await builder.getByRole('button', { name: 'Remove country from the label' }).click();
  await expect(preview).toContainText('<taxon id="2009_TVP11767_Trinidad|2009">');
  // with the key alone, the first column is the key and there is no label to build
  await page.getByLabel('Taxon names in the BEAST file').selectOption('key');
  await expect(headings).toHaveText(['Taxon key', 'country', 'Status']);
  await expect(builder).toHaveCount(0);
  await expect(preview).toContainText('<taxon id="2009_TVP11767_Trinidad">');
  expect(problems).toEqual([]);
});

test('files of different kinds chosen together are all imported', async ({ page }) => {
  const main = page.getByRole('main');
  await page.goto('/');
  await go(page, 'Data');
  // the metadata first, and a file that cannot be read between them
  await page.locator('.dropzone input[type=file]').setInputFiles([
    { name: 'YFV_metadata.tsv', mimeType: 'text/plain', buffer: readFileSync(METADATA) },
    { name: 'broken.fasta', mimeType: 'text/plain', buffer: Buffer.from('not sequences') },
    { name: 'YFV.fasta', mimeType: 'text/plain', buffer: readFileSync(FASTA) },
  ]);
  await expect(main.getByRole('cell', { name: 'YFV_metadata' })).toBeVisible();
  await expect(main.getByRole('cell', { name: 'YFV', exact: true })).toBeVisible();
  await expect(main.getByText('71 taxa in total')).toBeVisible();
  await expect(main.getByRole('alert')).toBeVisible();
});
