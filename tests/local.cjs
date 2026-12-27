'use strict';

const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const {createServer} = require('node:http');
const {existsSync, readFileSync} = require('node:fs');
const {join} = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium, firefox} = require('playwright');

const root = join(__dirname, '..');
const direct = process.env.TEST_FILE === '1';
const prefix = '/db-lab/';
let server, browser, target;

function serve(req, res) {
  const types = {html:'text/html', js:'text/javascript', css:'text/css', svg:'image/svg+xml'};
  const path = req.url === prefix ? 'index.html' : req.url.slice(prefix.length);
  const match = /^(?:(?:sheets|solutions)\/)?[a-z0-9-]+\.(html|css|js|svg)$/.exec(path);
  if (req.method !== 'GET' || !req.url.startsWith(prefix) || !match) {
    res.writeHead(403).end();
    return;
  }
  try {
    const body = readFileSync(join(root, path));
    res.writeHead(200, {'Content-Type':types[match[1]] + '; charset=utf-8'}).end(body);
  } catch {
    res.writeHead(404).end();
  }
}

before(async () => {
  if (process.env.TEST_URL) throw new Error('テスト先を指定せずに実行してください。');
  if (direct) {
    target = pathToFileURL(join(root, 'index.html')).href;
  } else {
    // サブパスで配信し、ルートから始まる参照が紛れ込んだら検出する。
    server = createServer(serve);
    await new Promise((resolve, reject) => {
      server.once('error', reject).listen(0, '127.0.0.1', resolve);
    });
    target = 'http://127.0.0.1:' + server.address().port + prefix;
  }
  const executablePath = process.env.CHROMIUM_PATH ||
    (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  browser = process.env.TEST_BROWSER === 'firefox'
    ? await firefox.launch() : await chromium.launch({executablePath});
});

after(async () => {
  await browser?.close();
  server?.close();
});

async function watchImages(page, record) {
  // ファイルを直接開くと、Firefoxでは画像の読み込みが request に現れない。
  // すぐに削除した画像や、途中で差し替えた参照先も記録する。
  await page.exposeFunction('recordImage', record);
  await page.addInitScript(() => {
    function observe(url) {
      if (url) window.recordImage(new URL(url, document.baseURI).href);
    }
    new MutationObserver(changes => {
      for (const change of changes) {
        if (change.type === 'attributes') {
          observe(change.oldValue);
          observe(change.target.getAttribute(change.attributeName));
        }
        for (const node of change.addedNodes) {
          if (node.nodeType !== 1) continue;
          if (node.matches('img,link')) observe(node.src || node.href);
          for (const child of node.querySelectorAll('img,link')) observe(child.src || child.href);
        }
      }
    }).observe(document, {
      subtree:true, childList:true, attributeFilter:['src','href'], attributeOldValue:true
    });
  });
}

function scenario(name, run, {pauseClock=false}={}) {
  test(name, async () => {
    const context = await browser.newContext({
      locale:'ja-JP', viewport:{width:1440, height:900}, serviceWorkers:'block'
    });
    const errors = [];
    const opened = new Set();
    const solutions = new Set();
    const base = new URL('.', target).href;
    function record(url) {
      if (!url.startsWith(base + 'solutions/')) return;
      const file = url.slice(base.length);
      if (!opened.has(file)) errors.push('操作前に読み込んだ解答例 ' + file);
      solutions.add(file);
    }
    try {
      await context.route('**/*', route => {
        const req = route.request();
        if (req.method() !== 'GET' || !req.url().startsWith(base)) {
          errors.push('テスト先以外への通信またはGET以外のリクエスト');
          return route.abort();
        }
        return route.continue();
      });
      await context.routeWebSocket('**/*', socket => {
        errors.push('WebSocketへの接続');
        return socket.close();
      });
      async function openTab() {
        const page = await context.newPage();
        page.setDefaultTimeout(6500);
        page.on('pageerror', e => errors.push(e.message));
        page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
        page.on('response', r => { if (r.status() >= 400) errors.push('HTTP ' + r.status()); });
        page.on('request', r => record(r.url()));
        if (direct) await watchImages(page, record);
        if (pauseClock) {
          // 期限ちょうどの操作を、時計の定期更新より先に届ける。
          await page.clock.install({time:start - 1000});
          await page.clock.pauseAt(start);
        } else {
          await page.clock.setFixedTime(start);
        }
        await page.goto(target);
        return page;
      }

      const start = 1_000_000_000_000;
      const page = await openTab();
      const loc = selector => page.locator(selector);
      const act = id => loc('[data-do="' + id + '"]').first().click();
      const setElapsed = ms => page.clock.setFixedTime(start + ms);
      async function time(seconds) {
        await setElapsed(seconds * 1000);
        // タブに戻ったときと同じ経路で、次の定期更新を待たずに時計を合わせる。
        await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      }
      async function images(selector) {
        return loc(selector).evaluateAll(async nodes => {
          await Promise.all(nodes.map(img => img.decode()));
          return nodes.map(img => img.getAttribute('src'));
        });
      }
      async function solution(id) {
        const file = 'solutions/' + id + '.svg';
        assert.equal(await loc('.ansbar [data-do="solution"]').textContent(), '解答例');
        assert.deepEqual([...solutions], [...opened]);
        opened.add(file);
        await act('solution');
        assert.deepEqual(await images('.paper img'), [file]);
        assert.deepEqual([...solutions], [...opened]);
        await act('solution');
      }

      assert.deepEqual(errors, []);
      assert.equal(await loc('[data-do="start"]').count(), 1);
      await run({page, loc, act, images, solution, time, setElapsed, openTab});
      assert.deepEqual(errors, []);
      assert.deepEqual([...solutions], [...opened]);
    } finally {
      await context.close();
    }
  });
}

module.exports = {scenario};
