import { chromium, webkit } from '@playwright/test';
const [url, dir, kind, sort] = process.argv.slice(2);
const browser = kind === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ locale: 'en-GB' });
async function timed(name, act) {
  await page.evaluate(() => (window.__t0 = performance.now()));
  await act();
  const ms = await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => setTimeout(() => r(Math.round(performance.now() - window.__t0)), 0))),
  );
  console.log(kind, 'sorted by', sort, '-', name.padEnd(8), ms, 'ms');
}
await page.goto(url);
await page.getByRole('navigation').getByRole('button', { name: /^Data/ }).click();
await page.locator('.dropzone input[type=file]').setInputFiles([dir + '/big.fasta', dir + '/big.tsv']);
await page.getByText('1224 taxa in total').waitFor();
await timed('sort', () => page.getByRole('button', { name: sort, exact: true }).click());
await page.getByLabel('Select taxa containing').fill('uganda');
for (const name of ['Exclude', 'Include', 'Exclude', 'Include']) {
  await timed(name, () => page.getByRole('button', { name: new RegExp('^' + name + ' \\d+') }).click());
}
await browser.close();
