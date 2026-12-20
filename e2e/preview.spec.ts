import { expect, test, type Locator } from '@playwright/test';

// As someone on a first visit has it: nothing is remembered. (The other tests ask the preview for the whole file.)
test.use({ storageState: { cookies: [], origins: [] } });

/**
 * The lines of the listing from the one with this text in it, as they are on the screen: with each control as
 * the line it is drawn as, which is no text of the listing. A tab is written as the two spaces it is as wide as.
 */
const around = async (listing: Locator, text: string, lines: number): Promise<string[]> => {
  const all = (
    await listing.evaluate((el) => {
      const copy = el.cloneNode(true) as HTMLElement;
      for (const line of copy.querySelectorAll('span.fold')) {
        const depth = Number((line as HTMLElement).style.getPropertyValue('--depth'));
        line.replaceWith(`${'\t'.repeat(depth)}{${line.querySelector('button')?.getAttribute('data-label')}}\n`);
      }
      return copy.textContent ?? '';
    })
  ).split('\n');
  const first = all.findIndex((line) => line.includes(text));
  return all.slice(first, first + lines).map((line) => line.replace(/\t/g, '  '));
};

/** How many times the text of the listing has this in it. */
const count = async (listing: Locator, text: string): Promise<number> => (await listing.innerText()).split(text).length - 1;

test('the XML preview shows an element that is repeated once, and the others when asked', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));

  await page.goto('/');
  await page.getByRole('navigation').getByRole('button', { name: /^Data/ }).click();
  await page.locator('.dropzone input[type=file]').setInputFiles('examples/data/YFV.fasta');
  await expect(page.getByText('71 taxa in total')).toBeVisible();

  const pane = page.getByLabel('XML preview');
  const listing = pane.locator('pre');
  const option = pane.getByRole('checkbox', { name: 'Hide repeated elements' });
  const showTaxa = pane.getByRole('button', { name: 'Show all 71 <taxon> elements' });
  const hideTaxa = pane.getByRole('button', { name: 'Hide the other 70 <taxon> elements' });
  const showSequences = pane.getByRole('button', { name: 'Show all 71 <sequence> elements' });
  const shows = pane.getByRole('button', { name: /^Show all / });

  // the first taxon and the first sequence are shown, and under each a control says how many more there are
  await expect(option).toBeChecked();
  await expect(listing).toContainText('<taxon id="2009_TVP11767_Trinidad">');
  await expect(listing).not.toContainText('1999_BeH613582_Brazil');
  expect(await count(listing, '<taxon id=')).toBe(1);
  expect(await count(listing, '<sequence>')).toBe(1);
  await expect(showTaxa).toBeVisible();
  await expect(showTaxa).toHaveAttribute('data-label', 'Show all');
  await expect(showTaxa.locator('xpath=following-sibling::span')).toHaveAttribute('data-label', '70 more not shown');
  await expect(showSequences).toBeVisible();
  // the control is on the line under the first taxon, as far in as the taxon is
  expect(await around(listing, '<taxon id="2009_TVP11767_Trinidad">', 5)).toEqual([
    '    <taxon id="2009_TVP11767_Trinidad">',
    '      <date value="2009" direction="forwards" units="years"/>',
    '    </taxon>',
    '    {Show all}',
    '  </taxa>',
  ]);
  expect(await showTaxa.evaluate((el) => Math.round(el.getBoundingClientRect().left - (el.closest('pre') as HTMLElement).getBoundingClientRect().left))).toBeGreaterThan(20);
  await expect(showTaxa).toBeInViewport({ ratio: 1 });
  // only a long list is hidden: the five columns of the screen log are all there, and the only controls are those of the taxa and the sequences
  expect(await count(listing, '<column label=')).toBe(5);
  await expect(shows).toHaveCount(2);
  // the option says, to a pointer held over it, how long a list is hidden
  await expect(pane.getByTitle(/repeated 20 times or more in a row is shown once/)).toContainText('Hide repeated elements');
  // what the controls say is not text of the listing: what is copied from it is the XML
  expect(await listing.innerText()).not.toMatch(/Show all|not shown|Hide the other/);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/preview-folded.png` });

  // "Show all" shows the taxa, and only the taxa; the first of them then has the control that hides the others
  await showTaxa.click();
  await expect(listing).toContainText('<taxon id="1999_BeH613582_Brazil">');
  expect(await count(listing, '<taxon id=')).toBe(71);
  expect(await count(listing, '<sequence>')).toBe(1);
  await expect(showTaxa).toHaveCount(0);
  await expect(hideTaxa).toHaveAttribute('data-label', 'Hide the other 70');
  // it is the same control, in the same place: it has not moved from under the pointer, and the keyboard is still on it
  await expect(hideTaxa).toBeFocused();
  expect(await around(listing, '<taxon id="2009_TVP11767_Trinidad">', 5)).toEqual([
    '    <taxon id="2009_TVP11767_Trinidad">',
    '      <date value="2009" direction="forwards" units="years"/>',
    '    </taxon>',
    '    {Hide the other 70}',
    '    <taxon id="1999_BeH613582_Brazil">',
  ]);
  await expect(option).toBeChecked();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/preview-taxa-shown.png` });

  // what was shown stays shown while the analysis changes
  await page.getByRole('navigation').getByRole('button', { name: /^MCMC/ }).click();
  await page.getByLabel('Chain length').fill('2000');
  await expect(listing).toContainText('chainLength="2000"');
  expect(await count(listing, '<taxon id=')).toBe(71);
  await expect(hideTaxa).toBeVisible();

  // hidden again, by the control or from the keyboard
  await hideTaxa.click();
  expect(await count(listing, '<taxon id=')).toBe(1);
  await expect(showTaxa).toBeFocused();
  await page.keyboard.press('Enter');
  expect(await count(listing, '<taxon id=')).toBe(71);
  await expect(hideTaxa).toBeFocused();

  // with the option off the whole file is shown, and each element that is repeated can still be hidden by itself
  await option.uncheck();
  await expect(shows).toHaveCount(0);
  expect(await count(listing, '<taxon id=')).toBe(71);
  expect(await count(listing, '<sequence>')).toBe(71);
  // what is selected in the listing, to copy it, is the file and nothing of the controls
  const selected = await listing.evaluate((el) => {
    const selection = getSelection() as Selection;
    selection.selectAllChildren(el);
    const text = selection.toString();
    selection.removeAllRanges();
    return { text, file: el.textContent ?? '' };
  });
  // (a selection does not take the new line that ends the last line)
  expect(`${selected.text}\n`).toBe(selected.file);
  expect(selected.file).toMatch(/^<\?xml version="1.0" standalone="yes"\?>\n/);
  expect(selected.file).toMatch(/<\/taxon>\n\t\t<taxon id="1999_BeH613582_Brazil">/);
  expect(selected.file.endsWith('</beast>\n')).toBe(true);
  await pane.getByRole('button', { name: 'Hide the other 70 <sequence> elements' }).click();
  expect(await count(listing, '<sequence>')).toBe(1);
  expect(await count(listing, '<taxon id=')).toBe(71);
  await expect(showSequences).toBeFocused();

  // the option is remembered for the next visit
  const again = await page.context().newPage();
  await again.goto('/');
  await expect(again.getByLabel('XML preview').getByRole('checkbox', { name: 'Hide repeated elements' })).not.toBeChecked();
  await again.close();

  // with the option on again everything that is repeated is hidden, whatever was shown one at a time
  await option.check();
  expect(await count(listing, '<taxon id=')).toBe(1);
  expect(await count(listing, '<sequence>')).toBe(1);
  await expect(showTaxa).toBeVisible();
  await expect(pane.getByRole('button', { name: /^Hide the other / })).toHaveCount(0);

  expect(problems).toEqual([]);
});

test('a list of 20 or more of an element is hidden after its first wherever it is, and a shorter list is shown in full', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation').getByRole('button', { name: /^Data/ }).click();
  await page.locator('.dropzone input[type=file]').setInputFiles('examples/data/YFV.fasta');
  await expect(page.getByText('71 taxa in total')).toBeVisible();
  const pane = page.getByLabel('XML preview');
  const listing = pane.locator('pre');
  const shows = pane.getByRole('button', { name: /^Show all / });
  await expect(shows).toHaveCount(2);

  // three codon positions, each with its own model: three of each element where there was one, and all three are shown
  await page.getByRole('navigation').getByRole('button', { name: /^Partitions/ }).click();
  await page.getByLabel('Partition into codon positions').selectOption('1+2+3');
  for (const position of ['CP1', 'CP2', 'CP3']) await expect(listing).toContainText(`<patterns id="${position}.patterns"`);
  await expect(shows).toHaveCount(2);

  /** A taxon set of the taxa whose label has this in it. */
  const addSet = async (name: string, taxa: number): Promise<void> => {
    await page.getByRole('button', { name: 'Add taxon set' }).click();
    await page.getByLabel('Name').fill(name);
    await page.getByLabel('Select taxa not in the set containing').fill(name.toLowerCase());
    await page.getByRole('button', { name: `Add ${taxa}` }).click();
    await expect(page.getByRole('list', { name: 'Taxa in the set' }).getByRole('listitem')).toHaveCount(taxa);
  };
  // the taxa of a set of 12 are listed in full (the one other reference to a taxon is in the first sequence)
  await page.getByRole('navigation').getByRole('button', { name: /^Taxon sets/ }).click();
  await addSet('Peru', 12);
  await expect(listing).toContainText('<taxa id="Peru">');
  expect(await count(listing, '<taxon idref=')).toBe(1 + 12);
  await expect(shows).toHaveCount(2);

  // those of a set of 21 are hidden after the first, like the taxa themselves, and are shown by their own control
  await addSet('Brazil', 21);
  await expect(listing).toContainText('<taxa id="Brazil">');
  const showSet = pane.getByRole('button', { name: 'Show all 21 <taxon> elements' });
  await expect(showSet).toBeVisible();
  await expect(shows).toHaveCount(3);
  expect(await count(listing, '<taxon idref=')).toBe(1 + 12 + 1);
  await showSet.click();
  expect(await count(listing, '<taxon idref=')).toBe(1 + 12 + 21);
  await expect(pane.getByRole('button', { name: 'Hide the other 20 <taxon> elements' })).toBeVisible();
  // the other lists are as they were
  await expect(pane.getByRole('button', { name: 'Show all 71 <taxon> elements' })).toBeVisible();
  expect(await count(listing, '<taxon id=')).toBe(1);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/preview-taxon-set.png` });
});
