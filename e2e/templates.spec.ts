import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const FASTA = 'examples/data/YFV.fasta';
const CLI = 'packages/cli/dist/beautique.js';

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

test('build an analysis from blocks, one of each kind, keeping the data and the rest of the design', async ({ page }) => {
  const problems = watchConsole(page);
  const main = page.getByRole('main');
  const steps = page.getByRole('navigation').getByRole('listitem');
  const preview = page.getByLabel('XML preview').locator('pre');
  const dir = mkdtempSync(join(tmpdir(), 'beautique-e2e-'));
  const block = (name: RegExp) => main.getByRole('button', { name });
  const pressed = main.locator('ul.templates button[aria-pressed="true"] strong');

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Project', level: 1 })).toBeVisible();
  await expect(steps).toHaveCount(14);
  // the blocks are listed by kind, and those the analysis is made of are shown pressed
  await expect(main.getByRole('heading', { level: 3 })).toHaveText(['Substitution process', 'Molecular clock', 'Tree model', 'Trait evolution']);
  await expect(pressed).toHaveText(['HKY + gamma', 'Strict clock', 'Constant population']);
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'template-chooser.png'), fullPage: true });

  // a block of each kind: each takes the place of the one of its kind, every step stays, and the page stays where it is
  await block(/^GTR \+ gamma/).click();
  await block(/^Relaxed clock/).click();
  await block(/^Skygrid/).click();
  await expect(pressed).toHaveText(['GTR + gamma', 'Relaxed clock', 'Skygrid']);
  await expect(page.getByRole('heading', { name: 'Project', level: 1 })).toBeVisible();
  await expect(steps).toHaveCount(14);

  await go(page, 'Data');
  await page.locator('.dropzone input[type=file]').setInputFiles(FASTA);
  await expect(page.getByText('71 taxa in total')).toBeVisible();
  await expect(page.locator('.doc-name')).toHaveText('YFV');

  // what the blocks set is in the steps, to see and change
  await go(page, 'Clock');
  await expect(page.getByLabel('Model', { exact: true })).toHaveValue('clock.uncorrelated');
  // the skygrid has a timeline made for it when the data came, fitted to their dates: one to see and change
  await go(page, 'Tree prior');
  await expect(page.getByLabel('Number of population sizes')).toHaveCount(0);
  await expect(page.getByLabel('Timeline', { exact: true })).toHaveValue('timeline-skygrid');
  await expect(preview).toContainText('<parameter id="skygrid.logPopSize" dimension="50"');
  await go(page, 'Timelines');
  await main.getByRole('button', { name: 'skygrid', exact: true }).click();
  await expect(page.getByLabel('Duration of each epoch')).toHaveValue('2.1');
  await page.getByLabel('Number of epochs').fill('20');
  await go(page, 'MCMC');
  await page.getByLabel('Chain length').fill('2000');
  await go(page, 'Project');
  await page.getByLabel('Analysis name').fill('YFV_skygrid');
  await expect(page.getByRole('navigation').getByTitle('Problems to fix')).toHaveCount(0);
  await expect(preview).toContainText('<gtrModel id="gtr">');
  await expect(preview).toContainText('<discretizedBranchRates id="branchRates">');
  await expect(preview).toContainText('<parameter id="skygrid.logPopSize" dimension="20"');
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'template-settings.png') });

  // the built-in template of the same design, with the same answers on the command line, gives the same file
  await go(page, 'Generate');
  const fromApp = join(dir, 'app.xml');
  const fromCli = join(dir, 'cli.xml');
  await saveDownload(page, 'Download YFV_skygrid.xml', fromApp);
  execFileSync(
    'node',
    [CLI, 'generate', '-t', 'skygrid-relaxed', '-d', FASTA, '-n', 'YFV_skygrid', '--timeline', 'skygrid=20x2.1years', '-s', 'mcmc.chainLength=2000', '-o', fromCli],
    { stdio: 'pipe' },
  );
  expect(readFileSync(fromCli, 'utf8')).toBe(readFileSync(fromApp, 'utf8'));

  // another block of a kind takes over, with the data that is loaded and the rest as it was
  await go(page, 'Project');
  await block(/^Exponential growth/).click();
  await expect(pressed).toHaveText(['GTR + gamma', 'Relaxed clock', 'Exponential growth']);
  await expect(preview).toContainText('<exponentialGrowth id="exponential"');
  await expect(preview).not.toContainText('gmrfSkyGridLikelihood');
  await expect(preview).toContainText('<gtrModel id="gtr">');
  await expect(preview).toContainText('ntax=71');

  // a block that adds something is taken out by choosing it again
  await block(/^Codon positions/).click();
  await expect(preview).toContainText('<gtrModel id="CP1+2.gtr">');
  await block(/^Discrete phylogeography/).click();
  await expect(pressed).toHaveText(['GTR + gamma', 'Codon positions (1+2), 3', 'Relaxed clock', 'Exponential growth', 'Discrete phylogeography']);
  await go(page, 'Traits');
  await expect(main.getByRole('cell', { name: 'location' }).first()).toBeVisible();
  await go(page, 'Project');
  await block(/^Discrete phylogeography/).click();
  await block(/^Codon positions/).click();
  await expect(pressed).toHaveText(['GTR + gamma', 'Relaxed clock', 'Exponential growth']);
  await expect(preview).toContainText('<gtrModel id="gtr">');
  await expect(preview).not.toContainText('location');
  // changing the design in its own step changes which blocks it is made of
  await go(page, 'Clock');
  await page.getByLabel('Model', { exact: true }).selectOption('clock.strict');
  await go(page, 'Project');
  await expect(pressed).toHaveText(['GTR + gamma', 'Strict clock', 'Exponential growth']);

  expect(problems).toEqual([]);
});

test('load a module file, save the design as a template and use the template', async ({ page }) => {
  const problems = watchConsole(page);
  const main = page.getByRole('main');
  const preview = page.getByLabel('XML preview').locator('pre');
  const dir = mkdtempSync(join(tmpdir(), 'beautique-e2e-'));
  const template = join(dir, 'tn93.template.json');

  await page.goto('/');
  // a file that is not a module is refused with a reason
  await page.getByLabel('Load module files').setInputFiles({ name: 'broken.js', mimeType: 'text/javascript', buffer: Buffer.from('export const x = 1;') });
  await expect(main.getByRole('alert')).toContainText('broken.js: Not a BEAUtique module file');
  // the message can be cleared with the button beside it
  await main.getByRole('button', { name: 'Dismiss this message' }).click();
  await expect(main.getByRole('alert')).toHaveCount(0);
  await page.getByLabel('Load module files').setInputFiles('examples/modules/tn93.module.js');
  await expect(main.getByRole('row', { name: /TN93 substitution\.tn93 Substitution model tn93\.module\.js/ })).toBeVisible();
  await expect(main.getByRole('alert')).toHaveCount(0);

  // a module file can offer a block, which is listed with those of its kind and uses the module
  await page.getByLabel('Load module files').setInputFiles('examples/modules/tn93-block.module.js');
  await expect(main.getByRole('row', { name: /TN93 substitution\.tn93 Block tn93-block\.module\.js/ })).toBeVisible();
  await main.getByRole('button', { name: /^TN93 Two rates of transition/ }).click();
  await expect(main.locator('ul.templates button[aria-pressed="true"] strong')).toHaveText(['TN93', 'Strict clock', 'Constant population']);
  await main.getByRole('button', { name: /^HKY \+ gamma/ }).click();

  await go(page, 'Data');
  await page.locator('.dropzone input[type=file]').setInputFiles(FASTA);
  await expect(page.getByText('71 taxa in total')).toBeVisible();
  await go(page, 'Partitions');
  await page.getByLabel('Substitution model', { exact: true }).selectOption('substitution.tn93');
  await expect(preview).toContainText('<TN93Model id="tn93">');
  await page.getByLabel('Start both transition rates at the same value').uncheck();
  await page.getByLabel('Initial C-T transition rate').fill('3.5');
  await expect(preview).toContainText('<parameter id="kappa2" value="3.5" lower="0"/>');
  await go(page, 'MCMC');
  await page.getByLabel('Chain length').fill('2000');

  // the design, without the data, with one more setting to ask for
  await go(page, 'Save as template');
  await page.getByLabel('What the template is for').fill('TN93 with a strict clock, for testing.');
  await expect(page.getByLabel('Ask for Analysis name')).toBeChecked();
  await page.getByLabel('Ask for Base frequencies').check();
  // the command that uses the template: the module it needs, the data, and each setting that is asked for
  const command = main.locator('pre.command');
  await expect(command).toContainText('beautique generate \\\n  --module tn93.module.js \\\n  --template YFV.template.json \\\n  --data <sequences.fasta> \\\n  --name YFV');
  await expect(command).toContainText('--set models.substitution.frequencies=estimated');
  await expect(command).toContainText('--set mcmc.chainLength=2000');
  await expect(command).toContainText('--output YFV.xml');
  await expect(command).not.toContainText('--metadata');
  await page.getByLabel('Ask for Base frequencies').uncheck();
  await expect(command).not.toContainText('frequencies');
  await page.getByLabel('Ask for Base frequencies').check();
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'template-save.png') });
  await saveDownload(page, 'Download YFV.template.json', template);
  const saved = JSON.parse(readFileSync(template, 'utf8'));
  expect(saved.kind).toBe('template');
  expect(saved.name).toBe('analysis');
  expect(saved.data.alignments).toEqual([]);
  expect(saved.partitions).toMatchObject([{ alignment: null, name: '' }]);
  expect(saved.template).toEqual({
    description: 'TN93 with a strict clock, for testing.',
    ask: ['name', 'mcmc.chainLength', 'models.substitution.frequencies'],
  });

  // used again: it asks for those three settings and keeps the rest
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.locator('.dropzone input[type=file]').setInputFiles(template);
  await expect(main.getByText('TN93 with a strict clock, for testing.')).toBeVisible();
  // the Project step says a template is in use, and is where it is taken away
  await go(page, 'Project');
  await expect(main.getByRole('heading', { name: 'Template', level: 2 })).toBeVisible();
  await expect(main.getByRole('button', { name: 'Remove template' })).toBeVisible();
  await go(page, 'Data');
  await page.locator('.dropzone input[type=file]').setInputFiles(FASTA);
  await go(page, 'Settings');
  await expect(main.locator('.field > label')).toHaveText(['Analysis name', 'Base frequencies', 'Chain length']);
  await expect(page.getByLabel('Chain length')).toHaveValue('2,000');
  await page.getByLabel('Base frequencies').selectOption('equal');
  await expect(preview).toContainText('<parameter id="kappa2" value="3.5" lower="0"/>');
  await expect(preview).not.toContainText('<deltaExchange');

  await go(page, 'Generate');
  const fromApp = join(dir, 'app.xml');
  const fromCli = join(dir, 'cli.xml');
  await saveDownload(page, 'Download YFV.xml', fromApp);
  execFileSync(
    'node',
    [CLI, 'generate', '-m', 'examples/modules/tn93.module.js', '-t', template, '-d', FASTA, '-s', 'models.substitution.frequencies=equal', '-o', fromCli],
    { stdio: 'pipe' },
  );
  expect(readFileSync(fromCli, 'utf8')).toBe(readFileSync(fromApp, 'utf8'));

  expect(problems).toEqual([]);
});
