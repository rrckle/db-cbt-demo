'use strict';

const assert = require('node:assert/strict');
const {readFile} = require('node:fs/promises');
const {join} = require('node:path');
const {scenario} = require('./local.cjs');

const samples = [
  {part:1, question:1, fields:['rel','long'], pages:[1], refs:['図の読み方']},
  {part:1, question:2, fields:['attr','long'], pages:[2], refs:['列とキー']},
  {part:1, question:3, fields:['number','sql'], pages:[3], refs:['SQLの書き方']},
  {part:2, question:1, fields:['rel','attr','long'], pages:[1], refs:['図の読み方','列とキー']},
  {part:2, question:2, fields:['number','number','number','sql','long'], pages:[2,3], refs:['SQLの書き方']}
];

async function fillField(field, type) {
  if (type === 'attr' || type === 'rel') {
    const rows = field.locator('[data-col="0"]');
    assert.equal(await rows.count(), 5);
    if (type === 'attr') {
      await rows.first().fill('仮の列名');
      await field.locator('select').nth(0).selectOption('主キー');
      await field.locator('select').nth(1).selectOption('外部キー');
      await rows.nth(4).fill('追加行');
    } else {
      const options = row => row.locator('option').allTextContents();
      assert.deepEqual(await options(rows.first()), await options(field.locator('[data-col="2"]').first()));
      await rows.first().selectOption({index:1});
      await field.locator('[data-col="1"]').first().selectOption('←');
      await field.locator('[data-col="2"]').first().selectOption({index:2});
      await rows.nth(4).selectOption({index:2});
    }
    assert.equal(await rows.count(), 10);
  } else if (type === 'number') {
    await field.locator('input').fill('007');
  } else {
    await field.locator('textarea').fill(type === 'sql' ? 'SELECT 1\n  AS 仮の列' : '練習中のメモ');
  }
}

function values(loc) {
  return loc('.form-field input:not([type=search]), .form-field select, textarea[data-answer]')
    .evaluateAll(nodes => nodes.map(el => el.value).filter(Boolean));
}

async function endPractice(act) {
  await act('end');
  await act('finish');
  await act('cancel');
}

async function reopen(loc) {
  await loc('.record [data-do^="open:"]').first().click();
}

function savedRecord(page) {
  return page.evaluate(() => {
    const key = Object.keys(localStorage).find(key => key.startsWith('db-practice.sky.v1.'));
    return JSON.parse(localStorage.getItem(key));
  });
}

async function download(page, act, action) {
  const pending = page.waitForEvent('download');
  await act(action);
  return readFile(await (await pending).path(), 'utf8');
}

async function svgText(path) {
  return readFile(join(__dirname, '..', path), 'utf8');
}

function headings(svg) {
  return [...svg.matchAll(/<text [^>]*>(設問\d+　[^<]+)<\/text>/g)].map(match => match[1]);
}

for (const {part, question, fields, pages, refs} of samples) {
  scenario('B-' + part + ' 問' + question + 'の図表と入力が残り、単問を終えると解答例を開ける',
    async ({page, loc, act, images, solution}) => {
      await act('part:' + part);
      await act('pick:' + question);
      await act('start');
      assert.equal(await loc('.extras summary').textContent(), '練習用の追加入力（任意）');
      assert.equal(await loc('.extras[open], .ansbar [data-do="entities"]').count(), 0);
      assert.ok(await loc('[data-do="entities"]').isHidden());
      assert.equal(await loc('[data-do="solution"]').count(), 0);
      assert.equal(await loc('.form-field').count(), fields.length);
      for (const page of pages) {
        await act('source:' + page);
        assert.equal(await loc('#pg').inputValue(), String(page));
      }
      const paths = pages.map(page => 'sheets/b' + part + '-' + page + '.svg');
      assert.deepEqual(await images('.paper img'), paths);
      const sheets = await Promise.all(paths.map(svgText));
      const titles = await loc('.form-part h3').allTextContents();
      assert.equal(titles.length, part === 1 ? 2 : 3);
      assert.deepEqual(sheets.flatMap(headings), titles);
      if (part === 2 && question === 1) assert.equal(titles[2], '設問3　投影記録の外部キー');
      if (pages.length > 1) {
        await act('secondPaper');
        assert.deepEqual(await images('.other-paper img'), paths);
        assert.equal(await loc('#otherPg').inputValue(), String(pages[0]));
        await act('paperClose');
      }
      await act('guide');
      for (const [i, name] of refs.entries()) {
        await act('guideTab:ref' + i);
        assert.equal(await loc('#guidePage h3').textContent(), name);
        const guide = await loc('.guide-text').innerText();
        assert.ok(guide);
        if (name === 'SQLの書き方') {
          const tables = part === 1 ? '「配布」' : '「星座」と「投票」';
          assert.ok(guide.includes('表名は' + tables));
          for (const sheet of sheets) assert.ok(sheet.includes('SQLで使う表名は' + tables));
        }
      }
      await act('guideClose');
      for (const [i, type] of fields.entries()) {
        const field = loc('.form-field').nth(i);
        assert.ok(await field.evaluate((el, t) => el.classList.contains('kind-' + t), type));
        await fillField(field, type);
      }
      const entered = await values(loc);
      assert.ok(entered.length >= fields.length);
      const labels = await loc('.kind-number .field-caption').allTextContents();
      if (fields.includes('number')) {
        assert.deepEqual(labels, part === 1
          ? ['配布枚数の合計（枚）'] : ['Aの有効票数（票）','Bの有効票数（票）','Cの有効票数（票）']);
        assert.deepEqual(await loc('.kind-number small').allTextContents(), labels.map(() => '数字のみ'));
        await act('saved');
        await page.reload();
        await reopen(loc);
        assert.deepEqual(await values(loc), entered);
      }
      await endPractice(act);
      assert.deepEqual(await values(loc), entered);
      assert.equal(await loc('.form-field select:enabled, .form-field textarea:read-write').count(), 0);
      const id = 'b' + part + '-' + question;
      await solution(id);
      const example = await svgText('solutions/' + id + '.svg');
      assert.deepEqual(headings(example), titles);
      if (labels.length) {
        assert.ok(example.includes(part === 1 ? '31枚' : 'Aは2票、Bは0票、Cは0票'));
        const text = await download(page, act, 'export');
        for (const label of labels) assert.ok(text.includes(label + '\n007\n'));
      }
      assert.deepEqual(await images('.paper img'), paths);
    });
}

scenario('通し演習で選択を外した問題は、入力が残っても解答例を開けない',
  async ({page, loc, act, solution}) => {
    await act('mode:0');
    await act('start');
    await act('select');
    await loc('textarea[data-answer]').fill('選択を外す前の入力');
    await act('flag');
    await act('q:2');
    await act('select');
    await act('q:3');
    await act('select');
    await act('swap:1');
    await act('status');
    assert.match(await loc('.statusrow').first().textContent(), /未選択.*要見直し/);
    await act('cancel');
    await endPractice(act);
    await act('q:1');
    assert.equal(await loc('textarea[data-answer]').inputValue(), '選択を外す前の入力');
    assert.equal(await loc('[data-do="solution"]').count(), 0);
    await act('q:2');
    await solution('b1-2');
    await act('q:3');
    await solution('b1-3');
    await loc('#review').fill('次は表を見直す');
    const text = await download(page, act, 'export');
    assert.match(text, /星めぐり/);
    assert.match(text, /選択を外す前の入力/);
    assert.match(text, /次は表を見直す/);
    await act('home');
    await reopen(loc);
    assert.equal(await loc('#review').inputValue(), '次は表を見直す');
  });

scenario('一時停止中に開き直すと、解答とマーカーが残り、残り時間は減らない',
  async ({page, loc, act, time}) => {
    await loc('#untimed').uncheck();
    await act('start');
    await loc('textarea[data-answer]').fill('再開テスト');
    await act('tool:yellow');
    const box = await loc('.paper svg[data-page]').boundingBox();
    await page.mouse.move(box.x + 90, box.y + 90);
    await page.mouse.down();
    await page.mouse.move(box.x + 260, box.y + 90, {steps:5});
    await page.mouse.up();
    await time(12);
    await act('pause');
    await page.reload();
    await time(1000);
    await reopen(loc);
    await act('resume');
    await time(1001);
    assert.equal(await loc('#clock').textContent(), '00:04:47');
    assert.equal(await loc('textarea[data-answer]').inputValue(), '再開テスト');
    assert.equal(await loc('.paper polyline').count(), 1);
    await time(1288);
    assert.equal(await loc('dialog h2').textContent(), '制限時間になりました');
  });

for (const [operation, delay] of [['入力',0], ['入力',1], ['変換確定',0], ['一時停止',1], ['マーカー',0]]) {
  const when = delay ? '期限の1ミリ秒後' : '期限ちょうど';
  scenario(when + 'の' + operation + 'は反映せず、直前の解答を残して5分で終了する',
    async ({page, loc, act, setElapsed, time}) => {
      await loc('#untimed').uncheck();
      if (operation === '一時停止') await act('mode:0');
      await act('start');
      const field = loc('textarea[data-answer]');
      if (operation === 'マーカー') {
        await act('tool:yellow');
        const box = await loc('.paper svg[data-page]').boundingBox();
        await page.mouse.move(box.x + 80, box.y + 80);
      }
      await setElapsed(299999);
      await field.fill('期限前');
      assert.equal(await field.inputValue(), '期限前');
      if (operation === '変換確定') {
        await field.evaluate(el => {
          el.dispatchEvent(new CompositionEvent('compositionstart', {bubbles:true}));
          el.value = '変換中';
          el.dispatchEvent(new InputEvent('input', {bubbles:true, isComposing:true}));
        });
      }
      await setElapsed(300000 + delay);
      assert.equal(await loc('dialog[open]').count(), 0);
      if (operation === '一時停止') await loc('[data-do="pause"]').evaluate(button => button.click());
      if (operation === 'マーカー') {
        await page.mouse.down();
        await page.mouse.up();
      }
      if (operation === '変換確定') await field.dispatchEvent('compositionend', {data:'確定'});
      if (operation === '入力') {
        await field.evaluate(el => {
          el.value = '期限後';
          el.dispatchEvent(new InputEvent('input', {bubbles:true}));
        });
      }
      assert.equal(await loc('dialog[open] h2').count(), 1);
      assert.equal(await loc('dialog h2').textContent(), '制限時間になりました');
      assert.equal(await field.inputValue(), '期限前');
      assert.equal(await loc('.paper polyline').count(), 0);
      const record = await savedRecord(page);
      assert.equal(record.expired, true);
      assert.equal(record.ms, 300000);
      assert.equal(record.since, 0);
      assert.equal(record.entries[1]['2/rule'], '期限前');
      assert.deepEqual(record.marks, []);
      await act('cancel');
      await time(310);
      assert.equal(await loc('dialog[open]').count(), 0);
      assert.equal((await savedRecord(page)).done, record.done);
      await loc('#review').fill('時間配分を見直す');
      await act('home');
      await page.reload();
      await reopen(loc);
      assert.equal(await loc('#clock').textContent(), '00:05:00');
      assert.equal(await field.inputValue(), '期限前');
      assert.equal(await loc('#review').inputValue(), '時間配分を見直す');
      assert.equal(await loc('.paper polyline').count(), 0);
    }, {pauseClock:true});
}

scenario('時間制限なしなら5分を過ぎても解答を変更できる', async ({act, loc, time}) => {
  await act('start');
  await time(301);
  await loc('textarea[data-answer]').fill('5分後に入力');
  await endPractice(act);
  assert.equal(await loc('textarea[data-answer]').inputValue(), '5分後に入力');
  assert.equal(await loc('#clock').textContent(), '00:05:01');
});

async function checkShortcuts(field, restricted) {
  const blocked = await field.evaluate(el => {
    const keys = ['c','v','f'].flatMap(key => ['ctrlKey','metaKey'].map(modifier =>
      new KeyboardEvent('keydown', {key, [modifier]:true, bubbles:true, cancelable:true})));
    const menu = new MouseEvent('contextmenu', {bubbles:true, cancelable:true});
    return [...keys,menu].map(event => !el.dispatchEvent(event));
  });
  assert.deepEqual(blocked, Array(7).fill(restricted));
}

scenario('短縮模試の開始前に操作制限を案内し、模試中だけショートカットと右クリックを止める',
  async ({loc, act}) => {
    const answer = loc('textarea[data-answer]');
    await act('start');
    await checkShortcuts(answer, false);
    await act('pause');
    await act('home');
    await act('mock');
    const notice = /コピー・貼り付け・検索のショートカットと右クリック/;
    assert.match(await loc('.options').innerText(), notice);
    assert.match(await loc('.options').innerText(), /メモと複数行の解答欄.*「コピー」と「ペースト」/);
    await act('help');
    assert.match(await loc('dialog').innerText(), notice);
    await act('cancel');
    await act('examStart');
    await act('cancel');
    await checkShortcuts(answer, true);
    await act('memo');
    await loc('#memo').fill('メモから転記');
    await loc('#memo').selectText();
    await loc('.notes [data-do="editor:copy"]').click();
    await act('editor:close');
    await loc('.sheet [data-do="editor:paste"]').click();
    assert.equal(await answer.inputValue(), 'メモから転記');
  });

scenario('模試を休憩中に再開すると、両科目の終了後に確定した問題だけの解答例を開ける',
  async ({page, loc, act, time, solution}) => {
    await act('mock');
    await act('examStart');
    const choice = n => loc('[data-choice][value="' + n + '"]');
    assert.equal(await loc('.extras, .response, [data-do="entities"]').count(), 0);
    await choice(1).check();
    await choice(3).check();
    await choice(2).check();
    assert.ok(await loc('[data-do="commit"]').isDisabled());
    await choice(2).uncheck();
    await act('commit');
    await loc('textarea[data-answer]').fill('選んだ問題');
    await loc('[data-flag="1"]').check();
    await act('q:2');
    await act('choose');
    await choice(1).uncheck();
    await choice(2).check();
    await act('cancel');
    await act('choose');
    assert.ok(await choice(1).isChecked());
    assert.ok(!await choice(2).isChecked());
    await act('cancel');
    await act('status');
    await act('jump:1:1');
    assert.equal(await loc('textarea[data-answer]').inputValue(), '選んだ問題');
    assert.ok(await loc('[data-flag="1"]').isChecked());
    await time(13);
    await act('end');
    await act('confirmEnd');
    assert.equal(await loc('[data-stage="break"]').count(), 1);
    await page.reload();
    await time(19);
    await reopen(loc);
    assert.equal(await loc('#clock').textContent(), '00:00:04');
    await time(23);
    await choice(2).check();
    await act('commit');
    assert.equal(await loc('[data-do="solution"]').count(), 0);
    assert.equal(await loc('[data-do^="review:"]').count(), 0);
    await time(29);
    await act('end');
    await act('confirmEnd');
    await act('review:1');
    assert.equal(await loc('.extras, .response, [data-do="entities"]').count(), 0);
    await act('q:2');
    assert.equal(await loc('[data-do="solution"]').count(), 0);
    await act('q:1');
    await solution('b1-1');
    await act('q:3');
    await solution('b1-3');
    await act('examList');
    await act('review:2');
    assert.equal(await loc('[data-do="solution"]').count(), 0);
    await act('q:2');
    await solution('b2-2');
  });

scenario('短縮模試で両科目の解答を保存すると、未解答を含む全設問が順に1回ずつ並ぶ',
  async ({page, loc, act, time}) => {
    await act('mock');
    await act('examStart');
    await act('cancel');
    await loc('textarea[data-answer]').fill('選択しなかった問の記述');
    await time(130);
    await act('cancel');
    await time(250);
    const headings = [];
    for (const part of [1,2]) {
      await act('review:' + part);
      const text = await download(page, act, 'export');
      assert.doesNotMatch(text, /追加入力/);
      if (part === 1) {
        assert.match(text, /選択しなかった問の記述/);
        assert.match(text, /機材名を点検表に持たない理由\n\n/);
      } else {
        assert.match(text, /星座IDと有効票数を求めるSQL\n\n/);
      }
      for (const block of text.split(/^■ 問/m).slice(1)) {
        headings.push(block.match(/^設問\d+$/gm));
      }
      await act('examList');
    }
    assert.deepEqual(headings, [
      ['設問1','設問2'], ['設問1','設問2'], ['設問1','設問2'],
      ['設問1','設問2','設問3'], ['設問1','設問2','設問3']
    ]);
    const record = await savedRecord(page);
    for (const subject of record.subjects) {
      for (const answers of Object.values(subject.answers)) {
        assert.deepEqual(answers, [{text:'',blocks:[]}]);
      }
    }
  });

scenario('練習の解答保存では追加入力の記述・小問・関係・属性を設問と区別する',
  async ({page, loc, act}) => {
    await act('start');
    await loc('.extras summary').click();
    await loc('.response').fill('任意の記述');
    await act('short:0');
    await loc('.shortrow input').first().fill('ア');
    await loc('.shorttext').first().fill('追加の小問');
    await act('rel:0');
    await loc('[data-block="0:1"]').fill('補足図');
    await loc('[data-cell="0:1:0:0"]').selectOption('会場');
    await loc('[data-cell="0:1:0:1"]').selectOption('→');
    await loc('[data-cell="0:1:0:2"]').selectOption('会員');
    await act('attr:0');
    await loc('[data-block="0:2"]').fill('仮の表');
    await loc('[data-cell="0:2:0:0"]').fill('仮の列');
    await loc('[data-cell="0:2:0:1"]').selectOption('主キー兼外部キー');
    await act('memo');
    await loc('#memo').fill('メモの内容');
    await act('editor:close');
    await endPractice(act);
    await loc('#review').fill('振り返りの内容');
    const text = await download(page, act, 'export');
    assert.deepEqual(text.match(/^設問\d+$/gm), ['設問1','設問2']);
    for (const entry of ['追加入力1\n任意の記述','ア　追加の小問','補足図 関係\n会場　→　会員',
      '仮の表 属性\n仮の列　主キー兼外部キー','メモの内容','振り返りの内容']) {
      assert.ok(text.includes(entry), entry);
    }
  });

scenario('模試の画面を閉じたまま時間切れになると、未確定のチェックは残らない',
  async ({page, loc, act, time}) => {
    await act('mock');
    await act('examStart');
    await loc('[data-choice]').first().check();
    await page.reload();
    await time(260);
    await reopen(loc);
    const rows = await loc('.statusrow').allTextContents();
    assert.equal(rows.length, 2);
    for (const row of rows) {
      assert.match(row, /時間切れ.*00:02:00/);
      assert.match(row, /選択　なし/);
    }
    await act('review:1');
    assert.equal(await loc('[data-do="solution"]').count(), 0);
  });

scenario('通し演習の候補編集は追加した関係欄だけに反映し、再開後も入力済みの欄を開く',
  async ({page, loc, act}) => {
    await page.setViewportSize({width:1366,height:768});
    await act('mode:0');
    await act('start');
    const summary = loc('.extras summary');
    const open = () => loc('.extras').evaluate(el => el.open);
    const focused = field => field.evaluate(el => document.activeElement === el);
    const cell = (row, col) => loc(`[data-cell="0:0:${row}:${col}"]`);
    const entities = loc('.extras [data-do="entities"]');
    const choices = loc('.kind-rel [data-col="0"]').first().locator('option');
    const initial = await choices.allTextContents();
    assert.equal(await open(), false);
    await act('status');
    const progress = loc('.statusrow').first();
    assert.match(await progress.textContent(), /入力あり\s*0 \/ 2.*追加入力（任意）\s*未使用/);
    assert.doesNotMatch(await progress.textContent(), /0 \/ 1/);
    await act('cancel');
    await loc('textarea[data-answer]').fill('設問の記述');
    await loc('.sheet .edit-query').fill('記述');
    await summary.click();
    assert.ok(await open());
    assert.match(await loc('.extras').innerText(), /手動で追加した関係欄だけ/);
    await loc('.response').fill('補足');
    await act('rel:0');
    assert.ok(await focused(loc('[data-block="0:0"]')));
    await cell(0,0).selectOption('会員');
    await cell(0,1).selectOption('―');
    await act('entities');
    await loc('#names').fill('仮の候補');
    await act('apply');
    assert.ok(await focused(entities));
    assert.deepEqual(await choices.allTextContents(), initial);
    assert.equal(await cell(0,0).inputValue(), '会員');
    await cell(0,2).selectOption('仮の候補');
    await act('more:0:0');
    assert.ok(await focused(cell(5,0)));
    assert.equal(await loc('.sheet .edit-query').inputValue(), '記述');
    await summary.press('Enter');
    assert.equal(await open(), false);
    assert.ok(await focused(summary));
    await summary.press('Enter');
    assert.equal(await loc('.response').inputValue(), '補足');
    assert.equal(await cell(0,2).inputValue(), '仮の候補');
    await act('status');
    assert.match(await progress.textContent(), /入力あり\s*1 \/ 2.*追加入力（任意）\s*入力あり/);
    await act('cancel');
    await act('q:3');
    assert.equal(await open(), false);
    assert.equal(await loc('.ansbar [data-do="entities"]').count(), 0);
    await act('q:1');
    assert.ok(await open());
    await act('pause');
    await page.reload();
    await reopen(loc);
    await act('resume');
    assert.ok(await open());
    assert.equal(await loc('textarea[data-answer]').inputValue(), '設問の記述');
    assert.equal(await cell(0,1).inputValue(), '―');
    assert.equal(await cell(0,2).inputValue(), '仮の候補');
    await endPractice(act);
    assert.ok(await open());
    assert.ok(await cell(0,0).isDisabled());
    assert.equal(await loc('.response').inputValue(), '補足');
    assert.equal(await entities.count(), 0);
  });

scenario('以前の「ー」は値を変えず「―」と表示し、「非キー」は追加欄だけで選べる',
  async ({page, loc, act}) => {
    await act('pick:2');
    await act('start');
    await loc('.extras summary').click();
    await act('attr:0');
    const roles = loc('.kind-attr select').first().locator('option');
    assert.deepEqual(await roles.allTextContents(), ['', '主キー', '外部キー']);
    const role = loc('[data-cell="0:0:0:1"]');
    await role.selectOption('非キー');
    await act('pause');
    await page.evaluate(() => {
      const key = Object.keys(localStorage).find(key => key.startsWith('db-practice.sky.v1.'));
      const record = JSON.parse(localStorage.getItem(key));
      record.answers[2][0].blocks.push({type:'rel',label:'仮の図',rows:[['左','ー','右']]});
      localStorage.setItem(key, JSON.stringify(record));
    });
    await page.reload();
    await reopen(loc);
    await act('resume');
    const line = loc('[data-cell="0:1:0:1"]');
    assert.ok(await line.isVisible());
    assert.equal(await line.locator('option:checked').textContent(), '―');
    assert.deepEqual(await line.locator('option').allTextContents(), ['', '→', '←', '―', '↔']);
    assert.equal(await role.inputValue(), '非キー');
    await endPractice(act);
    assert.equal((await savedRecord(page)).answers[2][0].blocks[1].rows[0][1], 'ー');
    assert.equal(await role.inputValue(), '非キー');
  });

scenario('保存容量が足りなくても、未保存の入力をテキストに退避してから保存し直せる',
  async ({page, loc, act}) => {
    await act('start');
    // 実際の保存領域を埋めずに、書き込みだけを失敗させる。
    await page.evaluate(() => {
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = () => { throw new DOMException('', 'QuotaExceededError'); };
      window.enableSave = () => { Storage.prototype.setItem = write; };
    });
    await loc('textarea[data-answer]').fill('残したい入力');
    await loc('.extras summary').click();
    await act('attr:0');
    await loc('[data-block="0:0"]').fill('ラベルだけの欄');
    await act('saved');
    assert.equal(await loc('#saved').textContent(), '未保存');
    const backup = await download(page, act, 'backup');
    assert.match(backup, /残したい入力/);
    assert.deepEqual(backup.match(/^設問\d+$/gm), ['設問1','設問2']);
    assert.match(backup, /追加入力1\n\nラベルだけの欄 属性/);
    await page.evaluate(() => window.enableSave());
    await act('retry');
    assert.equal(await loc('#saved').textContent(), '保存済み');
    await page.reload();
    await reopen(loc);
    assert.equal(await loc('textarea[data-answer]').inputValue(), '残したい入力');
    assert.equal(await loc('[data-block="0:0"]').inputValue(), 'ラベルだけの欄');
  });

scenario('別のタブが先に保存したときは、上書きせず別の履歴に残せる',
  async ({page, act, loc, openTab}) => {
    await act('start');
    const other = await openTab();
    await other.locator('.record [data-do^="open:"]').click();
    await other.locator('textarea[data-answer]').fill('先に保存した入力');
    await other.locator('#saved').click();
    assert.equal(await other.locator('#saved').textContent(), '保存済み');
    await loc('#saved').filter({hasText:'未保存'}).waitFor();
    // Firefoxでタブを切り替えた直後も、解答欄にフォーカスが移ってから入力する。
    await page.bringToFront();
    await act('saved');
    assert.match(await loc('dialog.recovery[open] section').textContent(), /上書きを中止/);
    await act('cancel');
    const answer = loc('textarea[data-answer]');
    await answer.click();
    assert.ok(await answer.evaluate(el => el === document.activeElement));
    await answer.fill('別の履歴に残す入力');
    assert.equal(await answer.inputValue(), '別の履歴に残す入力');
    await act('saved');
    await act('copy');
    assert.equal(await loc('#saved').textContent(), '保存済み');
    await page.reload();
    assert.equal(await loc('.record').count(), 2);
    const answers = await page.evaluate(() => Object.keys(localStorage)
      .filter(key => key.startsWith('db-practice.sky.v1.'))
      .map(key => JSON.parse(localStorage.getItem(key)).entries[1]['2/rule']));
    assert.deepEqual(answers.sort(), ['先に保存した入力', '別の履歴に残す入力'].sort());
  });

async function openVotingQuestion(act) {
  await act('part:2');
  await act('pick:2');
  await act('start');
}

async function drawLine(page, panel, number) {
  const paper = panel.locator('svg[data-page="' + number + '"]');
  const box = await paper.boundingBox();
  const x = box.x + box.width * 0.25;
  const y = box.y + box.height * 0.3;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 70, y, {steps:4});
  await page.mouse.up();
  assert.equal(await paper.locator('polyline').count(), 1);
}

const markedPages = panel => panel.locator('polyline').evaluateAll(lines =>
  lines.map(line => Number(line.closest('svg').dataset.page)));

async function drag(page, handle, dx, dy) {
  const box = await handle.boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, {steps:5});
  await page.mouse.up();
}

for (const [width,height] of [[1366,768],[1440,900],[1920,1080],[920,720]]) {
  scenario(`別画面を開くと表の下の条件まで読め、右の解答欄に入力できる（${width}×${height}）`,
    async ({page, loc, act, images}) => {
      await page.setViewportSize({width,height});
      await openVotingQuestion(act);
      await act('source:3');
      await act('secondPaper');
      const panel = loc('.other-paper');
      assert.equal(await loc('#pg').inputValue(), '3');
      assert.equal(await loc('#otherPg').inputValue(), '2');
      assert.equal(await panel.locator('.zoom-slider').inputValue(), '100');
      await images('.other-paper img');
      const rect = await panel.boundingBox();
      const left = await loc('.paper').boundingBox();
      assert.ok(rect.x >= left.x && rect.x + rect.width <= left.x + left.width);
      const reader = await panel.locator('.reader').boundingBox();
      const sheet = await panel.locator('img').first().boundingBox();
      // 高さ760の紙面で表2の最終行はy=524。条件文の最終行（y=650）の下まで確認する。
      assert.ok(sheet.y >= reader.y);
      assert.ok(sheet.y + sheet.height * 665 / 760 <= reader.y + reader.height);
      assert.ok(sheet.x >= reader.x && sheet.x + sheet.width <= reader.x + reader.width);
      const input = loc('.kind-number input').first();
      await input.click();
      await page.keyboard.type('007');
      assert.equal(await input.inputValue(), '007');
      await act('paperClose');
      assert.equal(await panel.count(), 0);
    });
}

scenario('狭い画面でも別画面をスクロールし、拡大して閉じられる', async ({page,loc,act}) => {
  await page.setViewportSize({width:390,height:844});
  await openVotingQuestion(act);
  await act('source:3');
  await act('secondPaper');
  const panel = loc('.other-paper');
  const rect = await panel.boundingBox();
  assert.ok(rect.x >= 0 && rect.x + rect.width <= 390);
  assert.ok(rect.y + rect.height <= (await loc('.answer').boundingBox()).y);
  await panel.locator('[data-do="plus"]').click();
  assert.equal(await panel.locator('.zoom-slider').inputValue(), '110');
  const scrolled = await panel.locator('.reader').evaluate(el => {
    el.scrollTop = el.scrollHeight;
    return el.scrollTop;
  });
  assert.ok(scrolled > 0);
  await page.waitForFunction(() => document.querySelector('#otherPg').value === '3');
  await panel.locator('footer button').click();
  assert.equal(await panel.count(), 0);
});

scenario('分割幅と倍率を変えても別画面の取り消し・消去は主画面の線に影響しない',
  async ({page,loc,act}) => {
    await page.setViewportSize({width:1366,height:768});
    await openVotingQuestion(act);
    const main = loc('.paper'), other = loc('.other-paper');
    const action = id => other.locator('[data-do="' + id + '"]').click();
    await act('source:3');
    await act('tool:yellow');
    await drawLine(page, main, 3);
    await act('secondPaper');
    await action('tool:blue');
    await drawLine(page, other, 2);
    await loc('#otherPg').selectOption('3');
    await drawLine(page, other, 3);
    await other.locator('.zoom-slider').press('Home');
    await drag(page, loc('.divider'), -170, 0);
    const initial = await other.boundingBox();
    assert.ok(initial.x + initial.width <= (await main.boundingBox()).width);
    assert.equal(await loc('#otherPg').inputValue(), '3');
    assert.equal(await main.locator('.zoom-slider').inputValue(), '100');
    await action('undo');
    assert.deepEqual(await markedPages(other), [2]);
    assert.deepEqual(await markedPages(main), [3]);
    await drag(page, other.locator('.paper-title'), 80, -15);
    const moved = await other.boundingBox();
    assert.ok(moved.x > initial.x + 50 && moved.y < initial.y);
    await drag(page, other.locator('.resize-se'), -60, -50);
    const resized = await other.boundingBox();
    assert.ok(resized.width < moved.width - 40 && resized.height < moved.height - 30);
    await action('paperSize:large');
    assert.ok((await other.boundingBox()).width > initial.width);
    await action('paperSize:normal');
    assert.equal((await other.boundingBox()).width, initial.width);
    assert.equal(await loc('#otherPg').inputValue(), '3');
    await act('paperClose');
    await act('pause');
    await page.reload();
    await reopen(loc);
    await act('resume');
    await act('secondPaper');
    assert.equal(await loc('#otherPg').inputValue(), '3');
    assert.deepEqual(await markedPages(other), [2]);
    assert.deepEqual(await markedPages(main), [3]);
    await loc('#otherPg').selectOption('2');
    await action('clear');
    assert.match(await loc('dialog h2').innerText(), /p\.2/);
    assert.match(await loc('dialog section').innerText(), /別画面/);
    await act('cancel');
    assert.deepEqual(await markedPages(other), [2]);
    await action('clear');
    await act('erase:2:second');
    assert.deepEqual(await markedPages(other), []);
    assert.deepEqual(await markedPages(main), [3]);
    await act('saved');
    const record = await savedRecord(page);
    assert.deepEqual(record.otherMarks, []);
    assert.deepEqual(record.marks.map(mark => mark.page), [3]);
  });

for (const [width, height, zoom] of [[1440,900,100], [1440,900,60], [1280,1080,100], [1366,768,100]]) {
  scenario(`p.3で取り消すと再開後もp.2の線だけが残る（${width}×${height}、${zoom}%）`,
    async ({page, act, loc}) => {
      await page.setViewportSize({width, height});
      await openVotingQuestion(act);
      const main = loc('.paper');
      if (zoom === 60) await main.locator('.zoom-slider').press('Home');
      assert.equal(await main.locator('.zoom-slider').inputValue(), String(zoom));
      await act('tool:yellow');
      await drawLine(page, main, 2);
      await act('source:3');
      await drawLine(page, main, 3);
      await act('undo');
      assert.deepEqual(await markedPages(main), [2]);
      assert.equal(await loc('#pg').inputValue(), '3');
      await act('pause');
      await page.reload();
      await reopen(loc);
      await act('resume');
      assert.deepEqual(await markedPages(main), [2]);
      assert.equal(await loc('#pg').inputValue(), '3');
    });
}

scenario('描いたページと手動で戻ったページで、取り消しと消去の対象が切り替わる',
  async ({page, act, loc}) => {
    await openVotingQuestion(act);
    const main = loc('.paper');
    const picker = loc('#pg');
    await main.locator('.zoom-slider').press('Home');
    await act('tool:red');
    // p.2を表示したまま、下に見えているp.3に直接書き込む。
    await drawLine(page, main, 3);
    assert.equal(await picker.inputValue(), '3');
    await act('undo');
    assert.deepEqual(await markedPages(main), []);
    await drawLine(page, main, 3);
    await act('source:2');
    await act('undo');
    assert.match(await loc('#toast').innerText(), /書込みはありません/);
    assert.deepEqual(await markedPages(main), [3]);
    await drawLine(page, main, 2);
    await act('source:3');
    await act('fit');
    await page.setViewportSize({width:1280, height:1080});
    assert.equal(await picker.inputValue(), '3');
    await act('clear');
    assert.match(await loc('dialog h2').innerText(), /p\.3/);
    await act('cancel');
    assert.deepEqual(await markedPages(main), [2,3]);
    await main.locator('.reader').evaluate(el => { el.scrollTop = 0; });
    await page.waitForFunction(() => document.querySelector('#pg').value === '2');
    await act('clear');
    assert.match(await loc('dialog h2').innerText(), /p\.2/);
    await act('erase:2:main');
    assert.deepEqual(await markedPages(main), [3]);
    await act('source:3');
    await act('undo');
    assert.deepEqual(await markedPages(main), []);
  });
