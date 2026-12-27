'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');

const code = ['edition.js', 'session.js'].map(name =>
  readFileSync(join(__dirname, '..', name), 'utf8')).join('\n');
const Session = runInNewContext(code + '\nSession');

// 開始前の科目には since = 0 を使うので、時計は0以外から始める。
const start = 1_000_000;
const at = seconds => start + seconds * 1000;
function begin() {
  const subjects = [1, 2].map(p => ({p, ms:0, since:0}));
  return Session.create({id:'1', y:'sky', created:start, start}, subjects);
}

test('休憩をまたいで再開しても、B-2は模試開始から4分10秒で終わる', () => {
  for (const [seconds, stage, until] of [
    [119,'b1',120], [120,'break',130], [129,'break',130],
    [130,'b2',250], [249,'b2',250], [250,'complete',250], [360,'complete',250]
  ]) {
    // 途中の画面更新を挟まず、再開した時刻まで一度に進める。
    const exam = begin();
    Session.advance(exam, at(seconds));
    const [first, second] = exam.subjects;
    assert.equal(exam.stage, stage, seconds + '秒後');
    assert.equal(exam.until, at(until));
    if (seconds >= 120) {
      assert.equal(first.done, at(120));
      assert.equal(first.expired, true);
    }
    if (stage === 'b2') assert.equal(second.since, at(130));
    if (stage === 'complete') {
      assert.equal(second.ms, 120_000);
      assert.equal(second.expired, true);
      assert.equal(exam.done, at(250));
    }
    assert.equal(Session.advance(exam, at(seconds)), false);
  }
});

test('B-1を手動で終えると、その10秒後にB-2が始まる', () => {
  const exam = begin();
  Session.advance(exam, at(8), true);
  assert.equal(exam.stage, 'break');
  assert.equal(exam.until, at(18));
  assert.equal(exam.subjects[0].expired, false);
  assert.equal(Session.advance(exam, at(8), true), false);
  Session.advance(exam, at(18));
  assert.equal(exam.stage, 'b2');
  assert.equal(exam.until, at(138));
  Session.advance(exam, at(32), true);
  assert.equal(exam.done, at(32));
  assert.equal(exam.subjects[1].ms, 14_000);
  assert.equal(exam.subjects[1].expired, false);
});

test('B-1の終了操作が休憩明けに届いても、B-2は続く', () => {
  const exam = begin();
  Session.advance(exam, at(143), true);
  assert.equal(exam.stage, 'b2');
  assert.equal(exam.subjects[0].expired, true);
  assert.equal(exam.subjects[1].since, at(130));
  assert.equal(exam.subjects[1].done, undefined);
  assert.equal(exam.until, at(250));
});
