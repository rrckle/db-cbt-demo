'use strict';

const Guide = (() => {
  let panel,lastField,shownQuestion;
  function reset(){
    lastField=null;
    closePanel(false);
  }

  const example=`<div class="guide-diagram" role="img" aria-label="架空の図。棚から箱への関係">
    <b>棚</b><span aria-hidden="true">→</span><b>箱</b></div>`;
  const dbHelp=`<p>左のエンティティタイプ、接続線、右のエンティティタイプの順に選びます。矢印の向きを図と照らし合わせてください。</p>
    ${example}<p>属性名や列名はキーボードで入力します。主キーや外部キーの指定が必要なときは役割を選びます。入力行の数は解答する個数を示しません。</p>`;
  const references=()=>s&&q ? DBForms.get(s,q)?.references : undefined;
  const label=()=>s&&q&&references()?.length!==0?'参考資料':'注意事項';
  function referenceTabs(){
    const extra=references();
    if(extra)return extra.map((item,i)=>['ref'+i,item.title,`<div class="guide-text">${esc(item.text)}</div>`]);
    return Edition.referenceTabs?.()??[];
  }
  function topics(){
    return [
      ['notice','注意事項',exam?
        `各科目の残り時間は画面上部で確認してください。時間切れで自動終了します。科目B-1終了から${Edition.breakLabel}後に科目B-2が始まります。`:
        '単問と通し演習では、画面を閉じても時計は進みます。中断するときは画面上部の一時停止ボタンを押してください。'],
      ['choose','問題選択',exam?
        '上部の「問題選択」から大問をチェックし、「選択」を押して確定します。何度でも変更できます。チェックだけでは確定しません。科目B-1は2問、科目B-2は1問を選びます。':
        '通し演習では各問の「解答に選ぶ」で指定します。単問演習では指定した問題が選ばれています。'],
      ['window','問題（別画面）','画面下部の「別画面」を押すと、図と問題文を並べて読めます。マーカーの線は画面ごとに残ります。'],
      ['mark','マーカーと解答欄','問題の上で赤・青・黄を選び、太さを調整してドラッグします。消しゴムで線を消せます。通常のポインターに戻すと描画を終了します。右側の解答欄で入力します。'+
        (exam?'各設問に見直しの印を付けられます。下部の「後で見直す」で表示中の大問内の全設問に印が付きます。':'「後で見直す」で大問に印を付けられます。')],
      ['db','DBの解答方法',dbHelp+
        Edition.dbNote],
      ['editing','メモと編集','メモは上部、電卓は下部から開きます。どちらもタイトル部分をドラッグして移動できます。メモのマークは文字を選んで色を指定し、白で解除します。'+
        (exam?'切り貼りにはメモと複数行欄の専用ボタンを使います。欄内の検索は上下の矢印で移動できます。':'')],
      ...referenceTabs()
    ];
  }

  function changeTab(id){
    const topic=topics().find(item=>item[0]===id);
    if(!topic)return;
    for(const tab of panel.querySelectorAll('[role="tab"]')){
      const selected=tab.dataset.do==='guideTab:'+id;
      tab.setAttribute('aria-selected',String(selected));
      tab.tabIndex=selected?0:-1;
      if(selected)tab.focus();
    }
    const page=panel.querySelector('#guidePage');
    page.setAttribute('aria-labelledby','guide-tab-'+id);
    page.innerHTML=`<h3>${esc(topic[1])}</h3>${topic[2]}`;
    page.parentElement.scrollTop=0;
  }
  function refresh(){
    const trigger=$('[data-do="guide"]');
    if(trigger){
      trigger.textContent=label();
      trigger.setAttribute('aria-expanded',String(!!panel));
    }
    if(!panel || shownQuestion===q)return;
    shownQuestion=q;
    $('#guideTitle').textContent=label();
    $('#guideTabs').innerHTML=topics().map(([id,title])=>
      `<button type="button" role="tab" id="guide-tab-${id}" aria-controls="guidePage" data-do="guideTab:${id}">${esc(title)}</button>`).join('');
    changeTab('notice');
  }
  function closePanel(restore=true){
    if(!panel)return;
    panel.remove();
    panel=null;
    shownQuestion=null;
    const trigger=$('[data-do="guide"]');
    trigger?.setAttribute('aria-expanded','false');
    if(restore)(lastField?.isConnected?lastField:trigger)?.focus({preventScroll:true});
  }
  function openPanel(){
    if(panel)return closePanel();
    panel=document.createElement('aside');
    panel.id='guidePanel';
    panel.setAttribute('aria-labelledby','guideTitle');
    panel.innerHTML=`<header class="row between"><h2 id="guideTitle"></h2>${btn('閉じる','guideClose','flat')}</header>
      <div id="guideTabs" role="tablist" aria-label="資料の切替"></div>
      <div class="guide-scroll"><div id="guidePage" tabindex="0" role="tabpanel"></div></div>
      <label class="row">倍率<input type="range" id="guideZoom" min="50" max="200" step="10" value="100">
        <output for="guideZoom">100%</output></label>`;
    $('.room').append(panel);
    Floating.attach(panel,panel.querySelector('header'));
    $('#guideZoom').oninput=e=>{
      $('#guidePage').style.zoom=e.target.value+'%';
      panel.querySelector('output').value=e.target.value+'%';
    };
    $('#guideTabs').onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
      e.preventDefault();
      const keys=topics().map(item=>item[0]);
      const index=keys.indexOf(e.target.dataset.do?.split(':')[1]);
      changeTab(keys[(index+(e.key==='ArrowLeft'?-1:1)+keys.length)%keys.length]);
    };
    refresh();
  }
  document.addEventListener('focusin',e=>{
    if(e.target.matches('.sheet input,.sheet textarea,.sheet select'))lastField=e.target;
  });
  document.addEventListener('keydown',e=>{
    if(panel&&!dia.open&&e.key==='Escape')closePanel();
  });
  function action(act,v){
    switch(act){
      case 'guide':openPanel();break;
      case 'guideTab':changeTab(v);break;
      case 'guideClose':closePanel();break;
      default:return false;
    }
    return true;
  }
  return {action,reset,refresh,label,dbHelp};
})();
