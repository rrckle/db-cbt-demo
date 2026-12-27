'use strict';

// B-1を早く終えた場合も、終了から10秒後にB-2を始める。
const duration = {b1:120000, break:10000, b2:120000};
const mockRestrictions = '模試中はコピー・貼り付け・検索のショートカットと右クリックを使えません。';
const Edition = {
  initial: {y:'sky', p:1, q:1, untimed:true},
  series: () => '星めぐり',
  title: subject => '星めぐり　B-' + subject.p,
  heading: subject => subject.q ? book(subject).topics[subject.q-1][0] : '星めぐり',
  validSet: id => id === 'sky',
  history: {current:'db-practice.sky.v1.'},
  duration,
  minutes: () => 5,
  warningSeconds: 30,
  breakLabel: duration.break / 1000 + '秒',
  breakNote: '休憩は10秒です。次の科目が始まったら、解答する問題を1問選んでください。',
  choiceTarget: '解答例を開ける問題',
  shortage: '選んでいない問題の解答例は開けません。',
  optionalExtras: {
    oneToOne:'―',
    help:'1対1は「―」です。設問の属性欄では、キーでない列の役割は空欄にします。追加欄では「非キー」や「主キー兼外部キー」も選べます。'
  },
  paper: {
    width:900, height:760, wholeBook:false,
    image(subject, page, solution) {
      const folder = solution ? 'solutions' : 'sheets';
      return `${folder}/b${subject.p}-${solution || page}.svg`;
    },
    solutionLabel: '解答例と考え方',
    error: '画像を読み込めませんでした。ファイルの配置を確認してください。'
  },
  setup: demoSetup,
  credit: () => '自作サンプル　星めぐり',
  footer: `<footer class="source">解答とメモはこのブラウザに保存します。入力内容は送信しません。
    サイトデータを消すと履歴も消えます。</footer>`,
  helpIntro: `<h3>単問と通し演習</h3>
    <p>単問なら、選んだ1問から始まります。通し演習では各問の「解答に選ぶ」を押してください。問題を切り替えても選択は変わりません。</p>
    <h3>短縮模試</h3>
    <p>B-1は3問から2問、B-2は2問から1問を選びます。「問題選択」でチェックして「選択」を押すと確定します。選び直しても入力は残ります。</p>
    <p>各科目は2分です。B-1が終わると10秒後にB-2が始まります。模試は一時停止できません。</p>
    <p>${mockRestrictions}</p>`,
  helpMore: `<p>「解答保存」を押すと、その科目で入力した内容をテキストで保存できます。選ばなかった問題の入力も残ります。このファイルからは再開できません。</p>
    <p>自動採点はありません。解答例と見比べて、気づいたことを振り返り欄に残せます。</p>`,
  dbNote: '<p>矢印は「1」から「多」に向けます。最後の行に入力すると、次の5行が増えます。キーに当たらない列の役割は空欄のままにします。</p>'
};

function optionButton(action, text, selected) {
  return `<button type="button" data-do="${action}" aria-pressed="${selected}">${text}</button>`;
}

function practiceOptions(c) {
  const parts = [1,2].map(p => optionButton('part:'+p, '科目 B-'+p, c.p === p));
  const list = book(c).topics.map(([name,skill], i) =>
    optionButton('pick:'+(i+1), `<span>問${i+1}</span> ${name}<small>${skill}</small>`, c.q === i+1));
  return `<div class="subjects" role="group" aria-label="科目">${parts.join('')}</div>
    ${c.q ? `<div class="topics" role="group" aria-label="問題">${list.join('')}</div>`
      : `<p class="instruction">「解答に選ぶ」で${4-c.p}問から${count(c)}問を選びます。途中で選び直しても、入力は残ります。</p>`}
    <label class="untimed"><input type="checkbox" id="untimed" ${c.untimed?'checked':''}>時間制限なしで解く</label>`;
}

function mockOptions() {
  return `<ol class="steps">
    <li><b>科目 B-1</b><span>3問から2問を選ぶ</span><strong>2分</strong></li>
    <li><b>休憩</b><span>自動で次の科目へ</span><strong>10秒</strong></li>
    <li><b>科目 B-2</b><span>2問から1問を選ぶ</span><strong>2分</strong></li>
  </ol>
  <p class="instruction">「問題選択」でチェックし、「選択」で確定します。両科目が終わると、選んだ問題の解答例を開けます。</p>
  <p class="instruction">${mockRestrictions}メモと複数行の解答欄の間で文章をコピーするときは、各欄の「コピー」と「ペースト」を使ってください。</p>`;
}

function demoSetup(c) {
  const choices = [
    optionButton('mode:1','単問',!mockSetup && c.q > 0),
    optionButton('mode:0','通し演習',!mockSetup && !c.q),
    optionButton('mock','短縮模試',mockSetup)
  ];
  const topic = c.q ? book(c).topics[c.q-1][0] : '通し演習';
  const detail = c.q ? '問'+c.q : count(c)+'問を選択';
  return `<div class="lead">
    <div class="eyebrow">非公式　/　自作サンプル 5問　/　PC向け</div>
    <h1>データベース設計の練習</h1>
    <p>移動プラネタリウム「星めぐり」の図や表を見ながら、関係やキーを入力します。</p>
  </div>
  <div class="demo-setup">
    <section class="panel options" aria-label="演習設定">
      <div class="formats" role="group" aria-label="演習モード">${choices.join('')}</div>
      ${mockSetup ? mockOptions() : practiceOptions(c)}
    </section>
    <aside class="panel preview">
      <img src="sky.svg" alt="">
      <div class="summary" aria-live="polite">
        <small>${mockSetup ? '科目 B-1 ＋ B-2' : '科目 B-'+c.p+'　/　'+detail}</small>
        <h2>${mockSetup ? '短縮模試' : topic}</h2>
        <p>${ic('clock')}${mockSetup ? '休憩を含めて4分10秒' : limit(c) ? '制限時間 '+limit(c)+'分' : '時間制限なし'}</p>
      </div>
      ${btn(ic('play')+(mockSetup?'模試を開始':'演習を開始'),mockSetup?'examStart':'start','primary start')}
    </aside>
  </div>`;
}

const icons = {
  history:'M4 9a8.5 8.5 0 1 1 1 8M4 4v5h5M12 7v6l4 1',
  help:'M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18M9 9q0-4 5-2q3 2 0 4l-2 2v1M12 17v.3',
  clock:'M12 3a9 9 0 1 0 .1 0M12 7v5l-3 3',
  pen:'m4 16 12-12 4 4L8 20l-5 1Zm10-10 4 4',
  eraser:'M4 14 15 3l6 6-10 11H9ZM9 9l6 6m-4 5h10',
  undo:'M10 5 4 11l6 6M4 11h10q6 0 6 7',
  play:'M6 3 20 12 6 21Z', pause:'M6 4h3v16H6zM15 4h3v16h-3z',
  flag:'M5 21V4h15l-4 5 4 5H5', check:'m3 13 6 5L21 6',
  close:'M6 6l12 12M6 18 18 6', mouse:'m5 3 15 11-8 1-4 6z',
  save:'M4 14v6h16v-6M12 3v12m-4-4 4 4 4-4',
  list:'M4 6h2m4 0h10M4 12h2m4 0h10M4 18h2m4 0h10'
};
