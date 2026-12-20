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
const PREDICTORS = ['examples/data/YFV_distances.tsv', 'examples/data/YFV_country_predictors.tsv', 'examples/data/YFV_same_continent.csv'];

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

  // a discrete trait from a metadata column: what kind a trait is, is said when it is added, and not chosen afterwards
  await go(page, 'Traits');
  await page.getByRole('button', { name: 'Add discrete', exact: true }).click();
  await expect(main.getByRole('row', { name: /^trait1 discrete / })).toBeVisible();
  await expect(page.getByLabel('Type')).toHaveCount(0);
  await expect(main.getByText('The trait needs to be told where its values come from')).toBeVisible();
  await expect(page.getByRole('navigation').getByTitle('Problems to fix')).toHaveText('1');
  await page.getByLabel('Name').fill('country');
  await page.getByLabel('Values').selectOption({ label: 'country (YFV_metadata; e.g. Trinidad)' });
  await expect(main.getByText('18 states among 71 taxa')).toBeVisible();
  await expect(main.getByRole('row', { name: 'Brazil 21' })).toBeVisible();
  await expect(preview).toContainText('<generalDataType id="country.dataType">');
  await expect(preview).toContainText('<parameter id="country.rates" dimension="153" value="1" lower="0"/>');
  // the model of a discrete trait is how it has its rates: it is not named for one use of it, such as places
  const model = main.getByLabel('Model', { exact: true });
  await expect(model.locator('option')).toHaveText([
    'Symmetric: the same rate in both directions',
    'Asymmetric: a rate for each direction',
    'Predicted: a generalized linear model (GLM) of the rates',
  ]);
  await expect(model.locator('option:checked')).toHaveText('Symmetric: the same rate in both directions');
  await expect(main.getByRole('row', { name: /^country discrete Symmetric: the same rate in both directions/ })).toBeVisible();
  await expect(page.getByLabel('Rates between states')).toHaveCount(0);
  await model.selectOption({ label: 'Asymmetric: a rate for each direction' });
  await expect(main.getByRole('row', { name: /^country discrete Asymmetric: a rate for each direction/ })).toBeVisible();
  await expect(preview).toContainText('<parameter id="country.rates" dimension="306" value="1" lower="0"/>');
  // the other settings of the model are kept from one way of having the rates to another
  await page.getByLabel('Find the rates that are needed (BSSVS)').uncheck();
  await expect(preview).not.toContainText('<parameter id="country.indicators"');
  await model.selectOption({ label: 'Symmetric: the same rate in both directions' });
  await expect(preview).toContainText('<parameter id="country.rates" dimension="153" value="1" lower="0"/>');
  await expect(page.getByLabel('Find the rates that are needed (BSSVS)')).not.toBeChecked();
  await page.getByLabel('Find the rates that are needed (BSSVS)').check();
  await model.selectOption({ label: 'Asymmetric: a rate for each direction' });
  await expect(preview).toContainText('<parameter id="country.indicators"');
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

  // a continuous analysis: its name, its model, the values the model is of, then the model's settings; a summary of the values under it
  await page.getByRole('button', { name: 'Add continuous', exact: true }).click();
  await expect(main.getByRole('row', { name: /^trait1 continuous Spatial - Latitude\/Longitude/ })).toBeVisible();
  await page.getByLabel('Name').fill('country');
  await expect(main.getByText('The trait has the same name as another')).toBeVisible();
  await page.getByLabel('Name').fill('location');
  const continuousModel = main.getByLabel('Model', { exact: true });
  await expect(continuousModel.locator('option')).toHaveText(['Spatial - Latitude/Longitude', 'Spatial 2D', 'Multivariate']);
  await expect(page.getByLabel('Values', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('What the values are')).toHaveCount(0);
  // the two values of a place are asked for by name, in order
  await expect(page.getByLabel('Longitude', { exact: true })).toBeDisabled();
  await page.getByLabel('Latitude', { exact: true }).selectOption({ label: 'latitude (YFV_metadata; e.g. 10.4)' });
  await page.getByLabel('Longitude', { exact: true }).selectOption({ label: 'longitude (YFV_metadata; e.g. -61.3)' });
  await expect(page.getByLabel('Value 3', { exact: true })).toHaveCount(0);
  await expect(main.getByRole('heading', { name: 'Trait values' })).toBeVisible();
  await expect(main.getByRole('row', { name: /^Longitude -80\.1 40\.5 \S+ \S+$/ })).toBeVisible();
  // the places on a map, with the land around them
  await expect(main.getByRole('img', { name: 'A map of the places of 71 taxa' })).toBeVisible();
  await expect(main.locator('.trait-plot path.land')).toHaveCount(1);
  await expect(main.locator('.trait-plot circle.point').first()).toBeVisible();
  await shot('trait-map');
  // two coordinates on a plane are drawn as they are
  await continuousModel.selectOption({ label: 'Spatial 2D' });
  await expect(main.getByRole('img', { name: 'The values of 71 taxa: X coordinate across and Y coordinate up' })).toBeVisible();
  await expect(main.locator('.trait-plot path.land')).toHaveCount(0);
  // any number of values for a multivariate model; back to a place, it keeps the first two
  await continuousModel.selectOption({ label: 'Multivariate' });
  await expect(page.getByLabel('Value 1', { exact: true })).toBeVisible();
  await page.getByLabel('Value 3', { exact: true }).selectOption({ label: 'year (YFV_metadata; e.g. 2009)' });
  await expect(page.getByLabel('Value 4', { exact: true })).toBeVisible();
  await expect(main.getByRole('row', { name: /^Value 3 / })).toBeVisible();
  // of three values, any two are drawn against each other
  await expect(main.getByRole('img', { name: 'The values of 71 taxa: Value 1 across and Value 2 up' })).toBeVisible();
  await main.getByLabel('Up', { exact: true }).selectOption({ label: 'Value 3' });
  await expect(main.getByRole('img', { name: 'The values of 71 taxa: Value 1 across and Value 3 up' })).toBeVisible();
  await shot('trait-multivariate');
  await expect(preview).not.toContainText('traitDataContinuousDiffusionStatistic');
  await continuousModel.selectOption({ label: 'Spatial - Latitude/Longitude' });
  await expect(page.getByLabel('Value 3', { exact: true })).toHaveCount(0);
  await expect(main.getByRole('row', { name: /^location continuous Spatial - Latitude\/Longitude/ })).toBeVisible();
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
  await expect(main.getByRole('row', { name: /^location continuous Spatial - Latitude\/Longitude/ })).toBeVisible();
  await go(page, 'Generate');
  await saveDownload(page, 'Download YFV_m4.xml', reopened);
  expect(readFileSync(reopened, 'utf8')).toBe(readFileSync(fromApp, 'utf8'));
  if (process.env.SHOTS) copyFileSync(fromApp, join(process.env.SHOTS, 'YFV_m4.xml'));

  expect(problems).toEqual([]);
});

test('design a GLM of the rates of a discrete trait: predictors from files, and random effects', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text());
  });
  page.on('pageerror', (e) => problems.push(e.message));
  const main = page.getByRole('main');
  const preview = page.getByLabel('XML preview').locator('pre');
  const issues = page.getByRole('navigation').getByTitle('Problems to fix');
  const shot = async (name: string): Promise<void> => {
    if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, `${name}.png`), fullPage: true });
  };

  await page.goto('/');
  await go(page, 'Data');
  await page.locator('.dropzone input[type=file]').setInputFiles([FASTA, METADATA]);
  await go(page, 'Traits');
  await page.getByRole('button', { name: 'Add discrete', exact: true }).click();
  await page.getByLabel('Name').fill('country');
  await page.getByLabel('Values').selectOption({ label: 'country (YFV_metadata; e.g. Trinidad)' });
  await expect(main.getByText('18 states among 71 taxa')).toBeVisible();

  // a GLM has predictors in place of a rate for each pair of states, and BSSVS is of the predictors
  await main.getByLabel('Model', { exact: true }).selectOption({ label: 'Predicted: a generalized linear model (GLM) of the rates' });
  await expect(page.getByLabel('Find the rates that are needed (BSSVS)')).toHaveCount(0);
  await expect(page.getByLabel('Find the predictors that are needed (BSSVS)')).toBeChecked();
  await expect(main.getByText('No predictors yet.')).toBeVisible();
  await expect(issues).toHaveText('1');

  // predictors come from files, in any of the layouts: a matrix, a value for each state, a list of pairs
  const files = main.locator('.predictors input[type=file]');
  await files.setInputFiles(PREDICTORS);
  const designer = main.getByRole('table', { name: 'Predictors of the rates' });
  await expect(designer.getByRole('row')).toHaveCount(5);
  await expect(issues).toHaveCount(0);
  // distances are all above zero, so start as logarithms; a yes or no is used as it is
  await expect(page.getByLabel('Name of predictor 1')).toHaveValue('YFV_distances');
  await expect(page.getByLabel('Use the logarithm of YFV_distances')).toBeChecked();
  await expect(page.getByLabel('Standardize YFV_distances')).toBeChecked();
  await expect(page.getByLabel('Use the logarithm of sameContinent')).not.toBeChecked();
  await expect(page.getByLabel('Standardize sameContinent')).not.toBeChecked();
  await expect(designer.getByRole('row', { name: /sameContinent/ })).toContainText(/Each pair of states\s+0 to 1/);
  await expect(designer.getByRole('row', { name: /population/ })).toContainText(/Each state\s+1.3 to 196/);
  // a value for each state gives a column for the origin and one for the destination
  await expect(main.getByText('6 coefficients to estimate, for the 306 rates between 18 states.')).toBeVisible();
  await expect(preview).toContainText('<glmSubstitutionModel id="country.model">');
  await expect(preview).toContainText('<parameter id="country.coefficients" dimension="6" value="0"/>');
  await expect(preview).toContainText('<parameter id="country.samples_origin" value="');
  await expect(preview).toContainText('<mvnOperator scaleFactor="1" formXtXInverse="true" weight="5">');

  // a predictor is renamed, used for the origin alone, and left out
  await page.getByLabel('Name of predictor 1').fill('distance');
  await expect(preview).toContainText('<parameter id="country.distance" value="');
  await page.getByLabel('Use samples of the state a change is to').uncheck();
  await expect(preview).not.toContainText('country.samples_destination');
  await page.getByLabel('Include population').uncheck();
  await expect(main.getByText('3 coefficients to estimate')).toBeVisible();
  await expect(preview).toContainText('<parameter id="country.coefficients" dimension="3" value="0"/>');
  // what cannot be done is said: the logarithm of a predictor with zeros
  await page.getByLabel('Use the logarithm of sameContinent').check();
  await expect(main.getByText('Predictor "sameContinent" has values of zero or less, so its logarithm cannot be used').first()).toBeVisible();
  await expect(issues).toHaveText('1');
  await page.getByLabel('Use the logarithm of sameContinent').uncheck();
  await expect(issues).toHaveCount(0);
  // two predictors cannot have one name
  await page.getByLabel('Name of predictor 4').fill('distance');
  await expect(main.getByText('More than one predictor is called "distance"').first()).toBeVisible();
  await page.getByLabel('Name of predictor 4').fill('same continent');
  await expect(preview).toContainText('<parameter id="country.same_continent" value="');
  // a file that is not a table of predictors is refused, with the reason
  await files.setInputFiles({ name: 'broken.tsv', mimeType: 'text/plain', buffer: Buffer.from('country\tsize\nBrazil\tlarge\n') });
  await expect(main.getByRole('alert')).toContainText('"large", for "Brazil" in the column "size", is not a number');
  await main.getByRole('button', { name: 'Dismiss' }).click();
  await expect(designer.getByRole('row')).toHaveCount(5);

  // random effects, with a normal prior whose precision is estimated
  await page.getByLabel('Random effects').selectOption('hierarchical');
  await expect(preview).toContainText('<parameter id="country.randomEffects" dimension="306" value="0"/>');
  await expect(preview).toContainText('<normalGammaPrecisionGibbsOperator weight="2">');
  await page.getByLabel('Count the changes of state').scrollIntoViewIfNeeded();
  await shot('trait-glm');
  await go(page, 'Priors');
  await expect(main.getByText('country.coefficients')).toBeVisible();
  await expect(main.getByText('country.randomEffects.precision')).toBeVisible();

  // the project keeps the predictors: the CLI and a reopened project give the same XML
  await go(page, 'MCMC');
  await page.getByLabel('Output filename stem').fill('YFV_glm');
  await go(page, 'Generate');
  const dir = mkdtempSync(join(tmpdir(), 'beautique-e2e-'));
  const fromApp = join(dir, 'app.xml');
  const project = join(dir, 'project.json');
  const fromCli = join(dir, 'cli.xml');
  await saveDownload(page, 'Download YFV_glm.xml', fromApp);
  await saveDownload(page, 'Save project', project);
  execFileSync('node', ['packages/cli/dist/beautique.js', 'generate', '-t', project, '-o', fromCli], { stdio: 'pipe' });
  expect(readFileSync(fromCli, 'utf8')).toBe(readFileSync(fromApp, 'utf8'));
  // (the project has just been saved, so there is nothing to lose and nothing is asked)
  await page.getByRole('button', { name: 'New' }).click();
  await page.locator('header input[type=file]').setInputFiles(project);
  await go(page, 'Traits');
  await expect(page.getByLabel('Name of predictor 1')).toHaveValue('distance');
  await expect(page.getByLabel('Include population')).not.toBeChecked();
  if (process.env.SHOTS) copyFileSync(fromApp, join(process.env.SHOTS, 'YFV_glm.xml'));

  // a template keeps the predictors, and can ask for them: on the command line they come from a file
  await go(page, 'Save as template');
  await expect(main.getByRole('row', { name: /Predictors of the rates/ })).toContainText('distance, samples, population, same continent');
  await page.getByLabel('Ask for Predictors of the rates').check();
  await expect(main.locator('pre.command')).toContainText('--metadata <metadata.tsv>');
  await expect(main.locator('pre.command')).toContainText('--predictors country=<predictors.tsv>');
  const template = join(dir, 'glm.template.json');
  await saveDownload(page, 'Download YFV_glm.template.json', template);
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.locator('.dropzone input[type=file]').setInputFiles(template);
  await expect(main.getByText('States of "country" from among those its 3 predictors have values for')).toBeVisible();
  await go(page, 'Data');
  await page.locator('.dropzone input[type=file]').setInputFiles([FASTA, METADATA]);
  await go(page, 'Settings');
  await expect(main.getByRole('table', { name: 'Predictors of the rates' }).getByRole('row')).toHaveCount(5);
  await expect(page.getByLabel('Name of predictor 4')).toHaveValue('same continent');
  await expect(issues).toHaveCount(0);
  await expect(preview).toContainText('<parameter id="country.coefficients" dimension="3" value="0"/>');
  // predictors given on the command line take the place of the template's
  const replaced = join(dir, 'replaced.xml');
  execFileSync(
    'node',
    ['packages/cli/dist/beautique.js', 'generate', '-t', template, '-d', FASTA, '--metadata', METADATA, '--predictors', `country=${PREDICTORS[0]}`, '-o', replaced],
    { stdio: 'pipe' },
  );
  expect(readFileSync(replaced, 'utf8')).toContain('<parameter id="country.coefficients" dimension="1" value="0"/>');
  expect(readFileSync(replaced, 'utf8')).toContain('<parameter id="country.YFV_distances" value="');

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
  // the list of what was loaded is put away, which leaves the page to the tables
  await main.getByRole('button', { name: 'Dismiss this list' }).click();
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

test('the table of taxa keeps room for some of its rows, however little the panel has for it', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text());
  });
  page.on('pageerror', (e) => problems.push(e.message));
  const main = page.getByRole('main');
  /** The rows wholly in view in what scrolls them, under the headings. */
  const inView = (): Promise<number> =>
    page.evaluate(() => {
      const scroller = document.querySelector('.card.taxa > .scroller') as HTMLElement;
      const top = scroller.querySelector('thead')!.getBoundingClientRect().bottom;
      const bottom = scroller.getBoundingClientRect().top + scroller.clientHeight;
      return [...scroller.querySelectorAll('tbody tr')].filter((row) => {
        const box = row.getBoundingClientRect();
        return box.top >= top - 0.5 && box.bottom <= bottom + 0.5;
      }).length;
    });
  /** Whether the panel has more in it than it has room for, and so scrolls. */
  const panelScrolls = (): Promise<boolean> => main.evaluate((panel) => panel.scrollHeight > panel.clientHeight);

  await page.goto('/');
  await go(page, 'Data');
  // the list of what was loaded, the sequences and the metadata are all above the table of taxa
  await page.locator('.dropzone input[type=file]').setInputFiles([
    { name: 'YFV_metadata.tsv', mimeType: 'text/plain', buffer: readFileSync(METADATA) },
    { name: 'YFV.fasta', mimeType: 'text/plain', buffer: readFileSync(FASTA) },
  ]);
  await expect(main.getByRole('region', { name: 'Files loaded' })).toBeVisible();
  await expect(main.locator('table.rows tbody tr')).toHaveCount(71);
  // the card of the table gives way no further than twenty rows (MIN_ROWS of the table): the panel scrolls instead
  await expect.poll(inView).toBe(20);
  expect(await panelScrolls()).toBe(true);
  // a part of the card that goes leaves the card shorter, and one that comes does not take its room from the rows
  await page.getByLabel('Taxon names in the BEAST file').selectOption('key');
  await expect(main.getByRole('group', { name: 'Label' })).toHaveCount(0);
  await expect.poll(inView).toBe(20);
  await page.getByLabel('Taxon names in the BEAST file').selectOption('label');
  await expect(main.getByRole('group', { name: 'Label' })).toBeVisible();
  await expect.poll(inView).toBe(20);
  // nor does a smaller window
  await page.setViewportSize({ width: 800, height: 480 });
  await expect.poll(inView).toBe(20);
  // with room for more, the table takes it, and the panel does not scroll
  await main.getByRole('button', { name: 'Dismiss this list' }).click();
  await page.setViewportSize({ width: 1280, height: 1600 });
  await expect.poll(inView).toBeGreaterThan(20);
  expect(await panelScrolls()).toBe(false);
  // the table of the Tip dates step is kept as tall
  await page.setViewportSize({ width: 1280, height: 520 });
  await go(page, 'Tip dates');
  await expect.poll(inView).toBe(20);
  expect(await panelScrolls()).toBe(true);
  // a table of fewer rows than that is as tall as its rows, and no taller
  await go(page, 'Data');
  await main.getByRole('button', { name: 'Remove' }).first().click();
  await main.getByRole('button', { name: 'Remove' }).first().click();
  await page
    .locator('.dropzone input[type=file]')
    .setInputFiles({ name: 'three.fasta', mimeType: 'text/plain', buffer: Buffer.from('>a\nACGT\n>b\nACGA\n>c\nACGC\n') });
  await expect(main.locator('table.rows tbody tr')).toHaveCount(3);
  await expect.poll(inView).toBe(3);
  const spare = await page.evaluate(() => {
    const scroller = document.querySelector('.card.taxa > .scroller') as HTMLElement;
    return scroller.clientHeight - scroller.querySelector('table')!.offsetHeight;
  });
  expect(Math.abs(spare)).toBeLessThanOrEqual(1);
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
  // what was loaded from each file is said in outline; the file that could not be read is not among them
  const loaded = main.getByRole('region', { name: 'Files loaded' });
  await expect(loaded.getByRole('heading', { level: 3 })).toHaveText(['YFV_metadata.tsv', 'YFV.fasta']);
  await expect(loaded.getByRole('listitem')).toHaveText([
    'The table of metadata "YFV_metadata": 71 rows and 5 columns',
    'The alignment "YFV": 71 sequences of 654 sites',
    '1 partition: YFV',
  ]);
  // a NEXUS file says the partitions that its character sets were made; the list is of the files last loaded
  const nexus = '#NEXUS\nbegin data;\ndimensions ntax=2 nchar=6;\nformat datatype=dna;\nmatrix\nA ACGTAC\nB ACGTAA\n;\nend;\nbegin sets;\ncharset first = 1-3;\ncharset second = 4-6;\nend;\n';
  await page.locator('.dropzone input[type=file]').setInputFiles({ name: 'two genes.nex', mimeType: 'text/plain', buffer: Buffer.from(nexus) });
  const one = main.getByRole('region', { name: 'File loaded' });
  await expect(one.getByRole('heading', { level: 3 })).toHaveText(['two genes.nex']);
  await expect(one.getByRole('listitem')).toHaveText(['The alignment "two_genes": 2 sequences of 6 sites', '2 partitions: first and second']);
  await one.getByRole('button', { name: 'Dismiss this list' }).click();
  await expect(main.getByRole('region', { name: /loaded/ })).toHaveCount(0);
});
