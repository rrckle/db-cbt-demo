'use strict';

// items の各組は追加入力欄の数と解答例のページ数。設問の入力欄は下で定義する。
const catalog = {
  'sky-1': {
    pages:3, start:[1,2,3], items:[[1,1],[1,1],[1,1]],
    topics:[
      ['上映会の予約','関係・記述'],
      ['機材の点検','属性・キー'],
      ['配布カードの集計','集計・SQL']
    ]
  },
  'sky-2': {
    pages:3, start:[1,2], items:[[1,1],[1,1]],
    topics:[
      ['台本の改訂履歴','関係・属性・記述'],
      ['星座投票の集計','表の結合・SQL']
    ]
  }
};

const notation = {
  title:'図の読み方',
  text:'枠はエンティティを表します。矢印は1から多に向けます。左が1なら「→」、右が1なら「←」です。1対1には「―」を使います。\n\n同じ関係を逆向きに書き直す必要はありません。入力欄の行数は解答数を表しません。'
};
const keys = {
  title:'列とキー',
  text:'1行に1列ずつ入力します。表の行を一意に識別する列には「主キー」、別の表のキーを参照する列には「外部キー」を選びます。どちらにも当たらない列の役割は空欄にします。'
};
const query = tables => ({
  title:'SQLの書き方',
  text:`表名は${tables}です。列名は表の見出しに合わせてください。SQLは複数行で入力できます。文末のセミコロンは省略しても構いません。入力したSQLは実行しません。`
});
const numberField = (id, label, unit) => ({
  id, type:'number', label:`${label}（${unit}）`, hint:'数字のみ'
});

DBForms.add('sky-1-1', {
  end:1, references:[notation],
  figures:{'図1':{page:1,names:['会場','会員','予約','上映回']}},
  parts:[
    {id:'1', page:1, title:'予約の関係', fields:[
      {id:'edges', type:'rel', label:'図1　予約に直接つながる関係', figure:'図1'}
    ]},
    {id:'2', page:1, title:'二重予約の防止', fields:[
      {id:'rule', type:'long', label:'一意にする列の組とその理由', max:60}
    ]}
  ]
});

DBForms.add('sky-1-2', {
  end:2, references:[keys],
  parts:[
    {id:'1', page:2, title:'点検表の設計', fields:[
      {id:'columns', type:'attr', label:'点検表の列とキー'}
    ]},
    {id:'2', page:2, title:'機材名の変更', fields:[
      {id:'reason', type:'long', label:'機材名を点検表に持たない理由', max:60}
    ]}
  ]
});

DBForms.add('sky-1-3', {
  end:3, references:[query('「配布」')],
  parts:[
    {id:'1', page:3, title:'配布枚数', fields:[
      numberField('total','配布枚数の合計','枚')
    ]},
    {id:'2', page:3, title:'会場ごとの集計', fields:[
      {id:'query', type:'sql', label:'会場IDと配布枚数の合計を求めるSQL'}
    ]}
  ]
});

DBForms.add('sky-2-1', {
  end:1, references:[notation,keys],
  figures:{'図1':{page:1,names:['投影記録','台本','改訂版']}},
  parts:[
    {id:'1', page:1, title:'改訂版と他の表の関係', fields:[
      {id:'edges', type:'rel', label:'図1　改訂版に直接つながる関係', figure:'図1'}
    ]},
    {id:'2', page:1, title:'改訂版の列', fields:[
      {id:'columns', type:'attr', label:'改訂版の列とキー'}
    ]},
    {id:'3', page:1, title:'投影記録の外部キー', fields:[
      {id:'link', type:'long', label:'投影記録に残す外部キーとその理由', max:80}
    ]}
  ]
});

DBForms.add('sky-2-2', {
  end:3, references:[query('「星座」と「投票」')],
  parts:[
    {id:'1', page:3, ref:2, title:'集計結果', fields:[
      numberField('a','Aの有効票数','票'),
      numberField('b','Bの有効票数','票'),
      numberField('c','Cの有効票数','票')
    ]},
    {id:'2', page:3, ref:2, title:'星座ごとの得票数', fields:[
      {id:'query', type:'sql', label:'星座IDと有効票数を求めるSQL'}
    ]},
    {id:'3', page:3, ref:2, title:'条件を指定する場所', fields:[
      {id:'reason', type:'long', label:'WHERE句で有効票だけに絞ると困る理由', max:80}
    ]}
  ]
});
