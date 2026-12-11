// Run with Node and Chrome (override the executable with CHROME_BIN if needed).
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {spawnSync} = require('node:child_process');
const assert = require('node:assert/strict');
const root = path.join(__dirname, '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'dvpp-resource-order-'));
const chrome = process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
try {
  for (const name of ['ideas.js', 'idea-markdown.js', 'style.css']) {
    fs.copyFileSync(path.join(root, 'docs', name), path.join(temp, name));
  }
  for (const name of ['assets', 'fonts']) {
    fs.cpSync(path.join(root, 'docs', name), path.join(temp, name), {recursive: true});
  }
  const html = fs.readFileSync(path.join(root, 'docs/index.html'), 'utf8');
  const start = html.indexOf('<script src="config.js">');
  assert.ok(start > 0);
  fs.writeFileSync(path.join(temp, 'index.html'), html.slice(0, start) + '<script type="module" src="qa.js"></script></body></html>');
  fs.copyFileSync(path.join(__dirname, 'resource-order.browser.js'), path.join(temp, 'qa.js'));
  for (const viewport of ['1440,1000', '500,1000']) {
    const result = spawnSync(chrome, ['--headless', '--no-sandbox', '--allow-file-access-from-files',
      '--user-data-dir=' + path.join(temp, 'chrome-' + viewport), '--window-size=' + viewport,
      '--virtual-time-budget=5000', '--dump-dom', require('node:url').pathToFileURL(path.join(temp, 'index.html')).href],
      {encoding: 'utf8', timeout: 30000, maxBuffer: 8 * 1024 * 1024});
    if (result.error) throw result.error;
    const outcome = result.stdout.match(/data-qa="([^"]+)"/)?.[1];
    assert.ok(outcome?.startsWith('PASS '), viewport + ': ' + (outcome || 'browser test did not finish'));
    console.log(viewport + ': ' + outcome);
  }
} finally {
  fs.rmSync(temp, {recursive: true, force: true, maxRetries: 5, retryDelay: 100});
}
