'use strict';

// 模試は休憩中も再開できるように、両科目を一つの履歴に保存する。
let exam=null;
let mockSetup=false;

const stageName = e => ({wait:'開始待ち',b1:'科目B-1',break:'休憩中',b2:'科目B-2',complete:'終了'})[e.stage];
function previewRecord(entry){
  if(entry.record.kind!=='exam')return entry;
  const record={...entry.record,subjects:entry.record.subjects.map(item=>({...item}))};
  Session.advance(record,now());
  return {...entry,record};
}
function simulationHistory(r){
  return `<span class="badge ${r.done?'done':''}">${stageName(r)}</span>
    <strong>${Edition.series(r.y)}　模擬試験</strong><span>科目B-1・B-2</span>
    <small>${new Date(r.created).toLocaleDateString('ja-JP')}</small>`;
}
function startSimulation(method='roman'){
  const time=now();
  const start=Edition.startTime?.(time)??time;
  const subjects=[1,2].map(p=>makeSubject({y:config.y,p,q:0,untimed:false,inputMethod:method},time,0));
  exam=Session.create({id:historyStore.open(),y:config.y,created:time,start},subjects);
  if(!exam){
    modal('受験できません','<p>開始予定時刻を確認してください。科目B-1の終了時刻以降は、科目B-2だけを受験することはできません。</p>',btn('戻る','cancel'));
    return false;
  }
  exam.inputMethod=method;
  loadSimulation(true);
  return true;
}
function loadSimulation(created=false){
  const changed=Session.advance(exam,now());
  showStage(created||changed);
}
function showStage(changed){
  resetTools();dia.close();
  s=Session.subject(exam);
  if(changed)save(true);
  if(Session.active(exam)){
    openExam();
    if(Session.active(exam) && (changed||!s.selectionSeen))chooseQuestions();
    return;
  }
  document.body.className='';
  window.scrollTo(0,0);
  if(exam.done){examList();return}
  const waiting=exam.stage==='wait';
  root.innerHTML=`<main class="stage panel" data-stage="${exam.stage}">
    <small>${Edition.series(exam.y)}　模擬試験</small>
    <h1>${waiting?'科目B-1　開始待ち':'科目B-1 終了　休憩中'}</h1>
    <div class="clock-card"><p>科目B-${waiting?1:2} 開始まで</p><strong id="clock"></strong></div>
    <p>${new Date(exam.until).toLocaleString('ja-JP')} に自動で始まります。</p>
    <p>${waiting?'開始時に問題選択画面を表示します。':Edition.breakNote}</p>
    <button type="button" id="saved" data-do="saved" class="flat muted">${savedLabel()}</button>
  </main>`;
  updateExamClock();
}
function updateExamClock(){
  const clock=$('#clock');
  if(clock)clock.textContent=fmt(Math.max(0,Math.ceil((exam.until-now())/1000)));
}
function advanceSimulation(manual=false){
  if(!exam || exam.done || !Session.advance(exam,now(),manual))return false;
  showStage(true);
  return true;
}
function examList(){
  if(!exam?.done)return;
  resetTools();
  dia.close();
  document.body.className='';
  root.innerHTML=`<main class="stage panel" data-stage="complete">
    <small>${Edition.series(exam.y)}　模擬試験</small><h1>受験一覧</h1><p>全ての科目が終了しました。</p>
    ${exam.subjects.map(item=>`<div class="statusrow">
      <b>科目B-${item.p}</b><span>${item.expired?'時間切れ':'終了'}　${fmt(item.ms/1000)}</span>
      <span>選択　${item.selected.map(n=>'問'+n).join('、')||'なし'}</span>
    </div>`).join('')}
    <div class="row between"><button type="button" id="saved" data-do="saved" class="flat muted">${savedLabel()}</button>
      ${Edition.reception?btn('ログアウト','logout','primary'):''}</div>
    <hr><p class="hint">練習用の振り返り　選択した大問の解答例を開けます。</p>
    <div class="row">${[1,2].map(p=>btn('科目B-'+p+'を振り返る','review:'+p,'outline')).join('')}
      ${btn('演習設定','home','flat')}</div>
    </main>`;
}
// 「選択」を押すまではチェックの変更を履歴に反映しない。
function chooseQuestions(){
  const required=count(s);
  modal('問題選択',`<p>解答する問題を ${required} 問選んでください。</p>
    <div class="choice-list">${questions(s).map(n=>`<label>
      <input type="checkbox" data-choice value="${n}" ${s.selected.includes(n)?'checked':''}>
      問${n} <small>${s.selected.includes(n)?'確定済み':''}</small>
    </label>`).join('')}</div>
    <div class="row"><b>選択数</b><strong id="selectionCount" aria-live="polite"></strong>
      <span class="urgent" id="selectionError" role="alert"></span></div>
    <p class="hint">「選択」を押すと${Edition.choiceTarget}が変わります。後から何度でも変更できます。</p>`,
    btn('取消','cancel')+btn('選択','commit','primary'),'selection');
  if(!s.selectionSeen){s.selectionSeen=true;save()}
  updateSelection();
}
function updateSelection(){
  const draft=$$('dialog [data-choice]:checked').map(el=>+el.value);
  const excess=draft.length>count(s);
  $('#selectionCount').textContent=draft.length+' / '+count(s);
  $('#selectionError').textContent=excess?'選択数が上限を超えています。':'';
  $('dialog [data-do="commit"]').disabled=excess;
  return draft;
}
function confirmEnd(shortage){
  const body=shortage
    ? `確定した問題は ${s.selected.length} / ${count(s)} 問です。${Edition.shortage}終了の確認に進みますか？`
    : `終了後はこの科目の解答を変更できません。${s.p===1?Edition.breakLabel+'間の休憩後、科目B-2が自動で始まります。':''}`;
  modal(shortage?'選択数が不足しています':'科目B-'+s.p+'を終了しますか？','<p>'+body+'</p>',
    btn('いいえ','cancel')+btn('はい',shortage?'continueEnd':'confirmEnd','primary'),shortage?'shortage':'final');
}

function partsFor(n) {
  const form=DBForms.get(s,n);
  return form?.parts || s.answers[n].map((_,i)=>({id:String(i+1)}));
}
const flagKey=(n,id)=>n+'/'+id;
const hasFlag=(n,id)=>s.flags.includes(flagKey(n,id));
const flaggedQuestion=(n,subject=s)=>subject.flags.some(id=>id===n || String(id).startsWith(n+'/'));
function renderFlags(){
  const articles=$$('.sheet article');
  partsFor(q).forEach((part,i)=>{
    const article=articles[i];
    article.dataset.part=part.id;
    if(!s.done||hasFlag(q,part.id))article.insertAdjacentHTML('afterbegin',
      `<label class="part-flag"><input type="checkbox" data-flag="${esc(part.id)}" ${hasFlag(q,part.id)?'checked':''} ${s.done?'disabled':''}>
      ${esc(DBForms.number(part))}を見直す</label>`);
  });
}
function setFlag(id,on){
  const key=flagKey(q,id);
  s.flags=s.flags.filter(flag=>flag!==key);
  if(on)s.flags.push(key);
}
function examStatus(){
  modal('解答状況一覧',`<div class="legend">
    <span>未解答</span><span class="answered">解答済</span>
    <span class="marked">✓ 見直し</span><span class="current">解答中</span></div>
    ${questions(s).map(n=>{
      const states=progress(n);
      return `<div class="status-group"><b>問${n}</b>　<small>${s.selected.includes(n)?'選択済み':'未選択'}</small>
        <div class="status-parts">${partsFor(n).map((part,i)=>{
          const flag=hasFlag(n,part.id);
          const classes=['status-cell',states[i]?'answered':'',flag?'marked':'',q===n?'current':''].join(' ');
          return btn((flag?'✓ ':'')+esc(DBForms.number(part)),'jump:'+n+':'+part.id,classes);
        }).join('')}</div></div>`;
    }).join('')}
    <p class="hint">緑は入力が一部でもある設問です。解答の正誤や不足は判定しません。</p>`,
    btn('一覧を閉じる','cancel'),'overview');
}
function jumpPart(n,id){
  if(!questions(s).includes(n))return;
  const part=partsFor(n).find(part=>part.id===id);
  if(!part)return;
  q=n;dia.close();showQ();
  const target=$('[data-part="'+CSS.escape(id)+'"]');
  target.scrollIntoView({block:'start'});
  if(part.page)Reader.goTo(part.page);
  target.tabIndex=-1;target.focus({preventScroll:true});
}
function simulationAction(act,i,z,el){
  if(exam.done){
    if(act==='logout')Edition.reception?.logout();
    else if(act==='examList')examList();
    else if(act==='review'&&[1,2].includes(i)){s=exam.subjects[i-1];openExam()}
    else return false;
    return true;
  }
  if(!Session.active(exam))return true;
  switch(act){
    case 'choose':chooseQuestions();break;
    case 'commit':{
      if(!dia.open || !dia.classList.contains('selection'))break;
      const draft=updateSelection();
      if(draft.length>count(s))break;
      s.selected=draft;
      dia.close();drawNav();save(true);
      break;
    }
    case 'end':confirmEnd(s.selected.length<count(s));break;
    case 'continueEnd':
      if(dia.open&&dia.classList.contains('shortage')&&dia.contains(el))confirmEnd(false);
      break;
    case 'confirmEnd':
      if(dia.open&&dia.classList.contains('final')&&dia.contains(el))advanceSimulation(true);
      break;
    case 'flag':
      for(const input of $$('[data-flag]')){
        input.checked=true;
        setFlag(input.dataset.flag,true);
      }
      drawNav();save(true);break;
    case 'status':examStatus();break;
    case 'jump':jumpPart(i,z);break;
    case 'pause':case 'resume':case 'select':case 'swap':case 'finish':
    case 'entities':case 'apply':case 'home':case 'help':break;
    default:return false;
  }
  return true;
}
