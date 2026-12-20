import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const CLI = 'packages/cli/dist/beautique.js';
const FASTA = 'examples/data/YFV.fasta';
const METADATA = 'examples/data/YFV_metadata.tsv';
/** A file from BEAUti, cut down: HKY, a relaxed clock, a population of constant size. */
const BEAUTI = 'packages/modules/test/fixtures/beauti-10.5.xml';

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

test('load a BEAST file as an analysis: its data and its models, with a report of what was loaded', async ({ page }) => {
  const problems = watchConsole(page);
  const dir = mkdtempSync(join(tmpdir(), 'beautique-import-'));

  // an analysis with something of everything, written by the command line
  const written = join(dir, 'yellow fever.xml');
  const design = [
    ['--discrete-trait', 'country=country'],
    ['--continuous-trait', 'place=latitude,longitude'],
    ['--codon', '1+2+3'],
    ['--codon-link', 'substitution'],
    ['--clade', 'Americas=Brazil|Peru|Trinidad|Venezuela|Colombia|Ecuador|Bolivia|Panama'],
    ['-s', 'models.substitution.module=substitution.gtr'],
    ['-s', 'models.clock.module=clock.uncorrelated'],
    ['-s', 'models.treePrior.module=treePrior.skygrid'],
    ['-s', 'models.treePrior.gridPoints=20'],
    ['-s', 'mcmc.chainLength=2000000'],
    ['-n', 'Yellow fever'],
  ].flat();
  execFileSync('node', [CLI, 'generate', '-d', FASTA, '--metadata', METADATA, ...design, '-o', written]);

  await page.goto('/');
  const main = page.getByRole('main');
  await expect(main.getByText('Open a project or a BEAST XML file')).toBeVisible();
  await page.locator('.dropzone input[type=file]').setInputFiles(written);

  // the analysis is there, and the Project panel says what it was made from
  await expect(page.locator('.doc-name')).toHaveText('Yellow fever');
  const report = main.getByRole('region', { name: 'Loaded from the BEAST file yellow fever.xml' });
  await expect(report).toBeVisible();
  await expect(report).toContainText('Written by BEAUtique v');
  await expect(report).toContainText('For BEAST 10.7.0.');
  await expect(report.getByRole('listitem')).toHaveText([
    '71 taxa, 71 with a date',
    'The alignment "YFV": 71 sequences of 654 sites',
    'A table of what the file says of each taxon, "yellow_fever_taxa": date, country, place.1 and place.2',
    '1 partition: YFV',
    '1 taxon set: Americas',
    'Substitution model: GTR',
    'Among-site rate heterogeneity: Gamma',
    'Molecular clock: Uncorrelated relaxed clock',
    'Tree prior: Coalescent: Bayesian skygrid',
    '2 traits: country and place',
    'The length of the chain (2,000,000 states) and how often it is logged',
    'The operators, with their weights and tuning: the analysis has its own',
  ]);
  await expect(report.getByRole('heading', { name: 'Not loaded' })).toBeVisible();
  await expect(report.getByRole('heading', { name: 'Elements of the file that were not read' })).toHaveCount(0);
  await expect(page.getByRole('navigation').getByTitle('Problems to fix')).toHaveCount(0);

  // it writes the file it was loaded from
  const again = join(dir, 'again.xml');
  await go(page, 'Generate');
  await saveDownload(page, 'Download Yellow_fever.xml', again);
  expect(readFileSync(again, 'utf8')).toBe(readFileSync(written, 'utf8'));

  // the data are in the steps as any other data are
  await go(page, 'Data');
  await expect(page.getByText('71 taxa in total')).toBeVisible();
  await go(page, 'Tip dates');
  await expect(page.getByText('71 of 71 taxa dated, from 1940.000 to 2009.000')).toBeVisible();
  await go(page, 'Partitions');
  await expect(page.getByLabel('Partition into codon positions')).toHaveValue('1+2+3');
  await expect(page.getByLabel('Unlink substitution rate parameters across codon positions')).not.toBeChecked();
  await expect(page.getByLabel('Unlink base frequencies across codon positions')).toBeChecked();

  // the report stays until it is dismissed
  await go(page, 'Project');
  await expect(report).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'import-report.png'), fullPage: true });
  await report.getByRole('button', { name: 'Dismiss this report' }).click();
  await expect(report).toHaveCount(0);

  // what was loaded is work that is not saved until it is saved as a project, which the command line reads
  const dialogs: string[] = [];
  page.on('dialog', (dialog) => {
    dialogs.push(dialog.type());
    void dialog.dismiss();
  });
  await page.getByRole('button', { name: 'New', exact: true }).click();
  expect(dialogs).toEqual(['confirm']);
  const project = join(dir, 'project.json');
  await saveDownload(page, 'Save project', project);
  const fromProject = join(dir, 'from-project.xml');
  execFileSync('node', [CLI, 'generate', '-t', project, '-o', fromProject]);
  expect(readFileSync(fromProject, 'utf8')).toBe(readFileSync(written, 'utf8'));

  // the command line makes the same project from the file
  const imported = join(dir, 'imported.json');
  execFileSync('node', [CLI, 'import', written, '-o', imported], { stdio: 'pipe' });
  expect(JSON.parse(readFileSync(imported, 'utf8'))).toEqual(JSON.parse(readFileSync(project, 'utf8')));

  expect(problems).toEqual([]);
});

test('a BEAST file from elsewhere gives its data, and says what was not made anything of', async ({ page }) => {
  const problems = watchConsole(page);
  const dir = mkdtempSync(join(tmpdir(), 'beautique-import-'));

  await page.goto('/');
  const main = page.getByRole('main');
  // the Open button of the header takes a BEAST file too, from whichever step
  await go(page, 'Clock');
  await page.locator('header input[type=file]').setInputFiles(BEAUTI);
  const report = main.getByRole('region', { name: 'Loaded from the BEAST file beauti-10.5.xml' });
  await expect(report).toBeVisible();
  await expect(report).toContainText('Written by BEAUti v10.5.0. For BEAST 10.5.0.');
  await expect(report.getByRole('listitem')).toHaveText([
    '6 taxa, 6 with a date',
    'The alignment "beauti-10.5": 6 sequences of 60 sites',
    'A table of what the file says of each taxon, "beauti-10.5_taxa": date',
    '1 partition: beauti-10.5',
    'Substitution model: HKY',
    'Molecular clock: Uncorrelated relaxed clock',
    'Tree prior: Coalescent: constant size',
    'The length of the chain (10,000,000 states) and how often it is logged',
    'The priors or initial values of 1 parameter: ucld.mean',
    'The operators, with their weights and tuning: the analysis has its own',
  ]);
  const preview = page.getByLabel('XML preview');
  await expect(preview).toContainText('<taxon id="WG007_Hs_31.82_106.56_2005.59">');
  await expect(preview).toContainText('<date value="2005.59" direction="forwards" units="years"/>');
  await expect(preview).toContainText('<discretizedBranchRates id="branchRates">');
  await expect(preview).toContainText('fileName="WNV.log"');
  await expect(preview).not.toContainText('gammaShape');

  // a file with a model that is not known, and something of its own
  const text = readFileSync(BEAUTI, 'utf8');
  const odd = join(dir, 'odd.xml');
  writeFileSync(
    odd,
    text
      .replace('<HKYModel id="hky">', '<TN93Model id="hky">')
      .replace('</HKYModel>', '</TN93Model>')
      .replace('<HKYModel idref="hky"/>', '<TN93Model idref="hky"/>')
      .replace('<operators id="operators1"', '<somethingNew id="thing"/>\n\t<somethingNew id="other"/>\n\t<operators id="operators1"'),
  );
  await page.locator('.dropzone input[type=file]').setInputFiles(odd);
  const second = main.getByRole('region', { name: 'Loaded from the BEAST file odd.xml' });
  await expect(second.getByRole('listitem').filter({ hasText: 'TN93Model' })).toHaveText([
    'Substitution model: <TN93Model> is not a model that can be read, so it is left as "HKY"',
    '<TN93Model> hky',
  ]);
  await expect(second.getByRole('heading', { name: 'Elements of the file that were not read' })).toBeVisible();
  await expect(second.getByRole('listitem').filter({ hasText: 'somethingNew' })).toHaveText('<somethingNew> ×2 thing, other');
  // the data are loaded all the same
  await expect(preview).toContainText('<HKYModel id="hky">');
  await expect(page.getByRole('navigation').getByTitle('Problems to fix')).toHaveCount(0);

  // XML that is not a BEAST file is refused, and what is loaded stays
  await page.locator('.dropzone input[type=file]').setInputFiles({ name: 'page.xml', mimeType: 'text/xml', buffer: Buffer.from('<html><body/></html>') });
  await expect(main.getByRole('alert')).toHaveText(/Not a BEAST file: its root element is "html", not "beast"/);
  await expect(second).toBeVisible();
  await expect(page.locator('.doc-name')).toHaveText('odd');

  // opening a project puts the report away
  const project = join(dir, 'project.json');
  await saveDownload(page, 'Save project', project);
  await page.locator('.dropzone input[type=file]').setInputFiles(project);
  await expect(page.getByRole('heading', { name: 'Data', level: 1 })).toBeVisible();
  await go(page, 'Project');
  await expect(main.getByRole('region')).toHaveCount(0);
  await expect(preview).toContainText('<taxon id="WG007_Hs_31.82_106.56_2005.59">');

  expect(problems).toEqual([]);
});

test('add the data of a BEAST file to an analysis from the Data step: its taxa, sequences and traits, and none of its models', async ({ page }) => {
  const problems = watchConsole(page);
  const dir = mkdtempSync(join(tmpdir(), 'beautique-import-'));

  // an analysis whose models and settings are not those of a new one
  const written = join(dir, 'yfv.xml');
  const design = [
    ['--discrete-trait', 'country=country'],
    ['--continuous-trait', 'place=latitude,longitude'],
    ['--codon', '1+2+3'],
    ['--codon-link', 'substitution'],
    ['--clade', 'Americas=Brazil|Peru|Trinidad|Venezuela|Colombia|Ecuador|Bolivia|Panama'],
    ['-s', 'models.substitution.module=substitution.gtr'],
    ['-s', 'models.clock.module=clock.uncorrelated'],
    ['-s', 'models.treePrior.module=treePrior.skygrid'],
    ['-s', 'models.trait-country.structure=asymmetric'],
    ['-s', 'mcmc.chainLength=2000000'],
    ['-n', 'Yellow fever'],
  ].flat();
  execFileSync('node', [CLI, 'generate', '-d', FASTA, '--metadata', METADATA, ...design, '-o', written]);

  await page.goto('/');
  const main = page.getByRole('main');
  await go(page, 'Data');
  await expect(main.getByText('Choose FASTA, NEXUS, CSV, TSV or BEAST XML files')).toBeVisible();
  await page.locator('.dropzone input[type=file]').setInputFiles(written);

  // the data are there, in the Data step, with what was loaded from the file in outline, as for any file of data
  await expect(page.getByRole('heading', { name: 'Data', level: 1 })).toBeVisible();
  const report = main.getByRole('region', { name: 'File loaded' });
  await expect(report.getByRole('heading', { level: 3 })).toHaveText(['yfv.xml']);
  await expect(report.getByRole('listitem')).toHaveText([
    '71 taxa, 71 with a date',
    'The alignment "YFV": 71 sequences of 654 sites',
    'A table of what the file says of each taxon, "yfv_taxa": date, country, place.1 and place.2',
    '1 partition: YFV',
    '2 traits: country and place',
  ]);
  await expect(report.getByRole('heading', { name: 'Not loaded' })).toHaveCount(0);
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'data-report.png'), fullPage: true });
  await expect(page.locator('.doc-name')).toHaveText('yfv');
  await expect(main.getByRole('cell', { name: 'YFV', exact: true })).toBeVisible();
  await expect(main.getByRole('cell', { name: 'yfv_taxa', exact: true })).toBeVisible();
  await expect(page.getByText('71 taxa in total')).toBeVisible();
  await expect(page.getByRole('navigation').getByTitle('Problems to fix')).toHaveCount(0);

  // the models and the settings are those of a new analysis
  const preview = page.getByLabel('XML preview');
  await expect(preview).toContainText('<HKYModel id="CP1.hky">');
  await expect(preview).toContainText('<strictClockBranchRates id="branchRates">');
  await expect(preview).toContainText('chainLength="10000000"');
  await expect(preview).not.toContainText('gtrModel');
  await expect(preview).not.toContainText('gmrfSkyGridLikelihood');
  await expect(preview).not.toContainText('monophylyStatistic');

  // the partition is split as it is in the file, its positions sharing nothing; the traits are traits, and the dates are read
  await go(page, 'Partitions');
  await expect(page.getByLabel('Partition into codon positions')).toHaveValue('1+2+3');
  await expect(page.getByLabel('Unlink substitution rate parameters across codon positions')).toBeChecked();
  await go(page, 'Tip dates');
  await expect(page.getByText('71 of 71 taxa dated, from 1940.000 to 2009.000')).toBeVisible();
  await go(page, 'Traits');
  await expect(main.getByRole('button', { name: 'country', exact: true })).toBeVisible();
  await expect(main.getByRole('button', { name: 'place', exact: true })).toBeVisible();
  await go(page, 'Taxon sets');
  await expect(main.getByText('Americas')).toHaveCount(0);

  // the command line makes the same file of the data, given as data
  const fromApp = join(dir, 'app.xml');
  await go(page, 'Generate');
  await saveDownload(page, 'Download yfv.xml', fromApp);
  const fromCli = join(dir, 'cli.xml');
  const said = execFileSync('node', [CLI, 'generate', '-d', written, '-o', fromCli], { stdio: 'pipe', encoding: 'utf8' });
  expect(said).toBe('');
  expect(readFileSync(fromApp, 'utf8')).toBe(readFileSync(fromCli, 'utf8'));

  // another file is added to what there is: where the dates are read from is as it was, which is said with what was loaded
  await go(page, 'Data');
  await expect(report).toBeVisible();
  await page.locator('.dropzone input[type=file]').setInputFiles(BEAUTI);
  await expect(report.getByRole('heading', { level: 3 })).toHaveText(['beauti-10.5.xml']);
  await expect(report.getByRole('heading', { name: 'Not loaded' })).toBeVisible();
  await expect(report.getByRole('listitem')).toHaveText([
    '6 taxa, 6 with a date',
    'The alignment "beauti-10.5": 6 sequences of 60 sites',
    'A table of what the file says of each taxon, "beauti-10.5_taxa": date',
    '1 partition: beauti-10.5',
    'The dates of the taxa: they are in the "date" column of the table "beauti-10.5_taxa", and the analysis is not set to read its dates from there',
  ]);
  await expect(page.locator('.doc-name')).toHaveText('yfv');
  await expect(page.getByText('77 taxa in total')).toBeVisible();
  await expect(main.getByRole('cell', { name: 'YFV', exact: true })).toBeVisible();
  await expect(main.getByRole('cell', { name: 'beauti-10.5', exact: true })).toBeVisible();
  // the new taxa have dates in the file, and the analysis asks where theirs are to be read from
  await expect(preview).toContainText('No date could be read for 6 of 77 taxa (WG007_Hs_31.82_106.56_2005.59,');
  await go(page, 'Tip dates');
  await expect(page.getByText('71 of 77 taxa dated')).toBeVisible();

  // XML that is not a BEAST file is refused, and what is loaded stays; the list of what was loaded is put away when it is dismissed
  await go(page, 'Data');
  await page.locator('.dropzone input[type=file]').setInputFiles({ name: 'page.xml', mimeType: 'text/xml', buffer: Buffer.from('<html><body/></html>') });
  await expect(main.getByRole('alert')).toHaveText(/Not a BEAST file: its root element is "html", not "beast"/);
  await expect(page.getByText('77 taxa in total')).toBeVisible();
  await expect(report.getByRole('heading', { level: 3 })).toHaveText(['beauti-10.5.xml']);
  await report.getByRole('button', { name: 'Dismiss this list' }).click();
  await expect(main.getByRole('region')).toHaveCount(0);

  expect(problems).toEqual([]);
});
