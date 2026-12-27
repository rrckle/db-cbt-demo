'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)],root=$('#root'),dia=$('#dialog');
const ic=(k,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true"><path d="${icons[k]}"/></svg>`;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const range=n=>Array.from({length:n},(_,i)=>i+1), btn=(label,act,cls='',title='')=>`<button type="button" class="${cls}" data-do="${act}" ${title?`title="${title}" aria-label="${title}"`:''}>${label}</button>`;
const opt=(v,t,sel)=>`<option value="${esc(v)}" ${v==sel?'selected':''}>${esc(t)}</option>`;
const title=Edition.title, label=s=>s.q?'問'+s.q:'通し演習';
const key=s=>s.y+'-'+s.p,book=s=>catalog[key(s)],questions=s=>s.q?[s.q]:range(4-s.p);
const fmt=t=>[Math.floor(t/3600),Math.floor(t/60)%60,Math.floor(t)%60].map(x=>String(x).padStart(2,'0')).join(':');
const limit=s=>s.untimed?0:Edition.minutes(s);
const count=s=>s.q?1:3-s.p;
const now=()=>Date.now(),elapsed=(s,time=now())=>s.ms+(s.since?Math.max(0,time-s.since):0);
let config={...Edition.initial},s,q,toastT,saveT,mode='book',dirty=false;
function toast(msg){let t=$('#toast');t.textContent=msg;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('on'),3400)}
function modal(head,body,foot='',cls=''){
 dia.className=cls;dia.innerHTML=`<header><h2>${head}</h2>${btn(ic('close'),'cancel','flat','閉じる')}</header><section>${body}</section>${foot?`<footer>${foot}</footer>`:''}`;if(!dia.open)dia.showModal()
}
let saveError='',deleting=null;
const conflict='別の画面で履歴が変更または削除されました。上書きを中止しました。';
window.addEventListener('storage',event=>{
 if(!s || !historyStore.changed(exam||s,event.key))return;
 clearTimeout(saveT);
 dirty=true;saveError=conflict;
 showSaveState();toast(conflict);
});
function savedLabel(){
 return saveError?'未保存':dirty?'保存中…':'保存済み';
}
function showSaveState(){
 const el=$('#saved');
 if(el){el.textContent=savedLabel();el.classList.toggle('urgent',!!saveError)}
}
function flush(){
 clearTimeout(saveT);
 if(!s||!dirty)return true;
 const before=saveError;
 try {
   const record=exam||s;
   record.updated=now();
   if(historyStore.write(record)){dirty=false;saveError=''}
   else saveError=conflict;
 } catch {
   saveError='保存できません。ブラウザの保存設定と空き容量を確認してください。';
 }
 showSaveState();
 if(saveError&&before!==saveError)toast(saveError);
 return !dirty;
}
function save(immediate=false){
 dirty=true;clearTimeout(saveT);
 if(immediate)return flush();
 showSaveState();saveT=setTimeout(flush,280);
}
function recovery(){
 modal('未保存の解答があります',`<p>${saveError}</p><p>この画面を閉じると未保存の内容は失われます。再試行するか、別の履歴として保存してください。</p>`,
   btn('テキストを退避','backup')+btn('別の履歴に保存','copy')+btn('再試行','retry','primary'),'recovery');
}
window.addEventListener('beforeunload',e=>{if(!flush()){e.preventDefault();e.returnValue=true}});
window.addEventListener('pagehide',flush);document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();else tick()})
function home(){
 if(!flush()){recovery();return}
 resetTools();s=null;exam=null;dia.close();document.body.className='';deleting=null;
 const c=config,{items:list,invalid,unavailable}=historyStore.list();
 root.innerHTML=`<nav><div class="wrap"><div class="brand"><img src="mark.svg" width="37" alt="">DB演習室</div><div class="row">${btn(ic('history')+'演習履歴','history','flat')+btn(ic('help')+'使い方','help','flat')}</div></div></nav>
 <main class="wrap">${Edition.setup(c)}
 <section id="history"><div class="row between"><h2>${ic('history',22)}演習履歴</h2><span class="muted">このブラウザに自動保存</span></div>
 ${invalid?`<p class="urgent">読み込めない履歴が${invalid}件あります。元のデータは保持しています。</p>`:''}
 ${unavailable?'<p class="urgent">保存領域を利用できません。設定を確認してください。</p>':''}
 <div class="panel hist">${list.length?list.map(previewRecord).map(({record:r,id,old})=>`<div class="record">${r.kind==='exam'?simulationHistory(r):`<span class="badge ${r.done?'done':''}">${r.done?'終了':'演習中'}</span><strong>${title(r)}</strong><span>${label(r)}</span><small>${new Date(r.created).toLocaleDateString('ja-JP')}</small><span class="time">${fmt(Math.min(elapsed(r)/1000,limit(r)*60||Infinity))}</span>`}${btn(old?'旧版を複製して開く':r.done?'振り返る':'再開する','open:'+id,'outline')+(old?'':btn('削除','delete:'+id,'flat'))}</div>`).join(''):'<div class="empty">演習を開始すると、ここに履歴が表示されます。</div>'}</div></section>
 ${Edition.footer}</main>`
}
function help(){
 modal('使い方',`${Edition.helpIntro}
 <h3>問題と解答</h3>
 <p>「別画面」を開くと、問題文と図表を並べて読めます。マーカーの線は画面ごとに残ります。</p>
 <p>関係の両端と接続線、属性の役割はリストから選びます。行数は解答の数を表しません。最後の行に入力すると行が増えます。</p>
 <p>模試でメモを解答に移すには、メモと複数行の解答欄にある編集ボタンを使います。詳しい使い方は画面上部の「注意事項」か「参考資料」で確認できます。</p>
 <h3>保存と終了</h3>
 <p>一時停止せずに画面を閉じると、時間は進みます。同じブラウザで同じURLを開き、「演習履歴」から再開してください。同じ履歴を複数のタブで編集すると、片方の変更を保存できません。「未保存」を押すと、保存の再試行やテキストへの退避ができます。</p>
 <p>練習を終えると、選んだ問題の解答例を開けます。模試では両科目が終わるまで開けません。</p>${Edition.helpMore}`)
}
function makeSubject(settings,t,since){
 const s={...settings,created:t,ms:0,since,current:settings.q||1,selected:settings.q?[settings.q]:[],flags:[],marks:[],scroll:{},memo:'',answers:{},entries:{},notes:{},grades:{},entities:{}};
 for(const n of questions(s)){
  s.answers[n]=range(book(s).items[n-1][0]).map(()=>({text:'',blocks:[]}));
  const form=DBForms.get(s,n);
  // 追加欄の候補は初回だけ図から集める。再開時は編集済みの候補を使う。
  s.entities[n]=form ? [...new Set(Object.values(form.figures||{}).flatMap(fig=>fig.names))]
    : Edition.fallbackNames?.(s,n)??[];
 }
 return s;
}
function create(){
 const t=now();
 s=makeSubject(config,t,t);
 s.id=historyStore.open();
 save(true);openExam()
}
function resetTools(){
 Reader.reset();Calculator.reset();Guide.reset();Edition.reception?.reset();Editor.reset();
}
function openExam(){
 resetTools();q=s.current;mode='book';
 document.body.className='testing';window.scrollTo(0,0);render();tick();
 if(!exam&&!s.done&&!s.since)pause()
}
function practiceExpired(time){
 if(!s?.since||s.done)return false;
 const minutes=limit(s);
 return minutes>0&&elapsed(s,time)>=minutes*60000;
}
function tick(){
 if(exam){
  if(!exam.done&&!advanceSimulation())updateExamClock();
  return;
 }
 if(!s||s.done||!s.since)return;
 const time=now();
 if(practiceExpired(time)){finish(time);return}
 const max=limit(s)*60,t=elapsed(s,time)/1000,left=max?Math.ceil(max-t):t;
 if($('#clock')){$('#clock').textContent=fmt(left);$('#clock').classList.toggle('urgent',!!max&&left<=Edition.warningSeconds)}
}
setInterval(tick,500);
function pause(){
 if(exam||s.done)return;
 const time=now();
 if(practiceExpired(time)){finish(time);return}
 if(s.since){s.ms=elapsed(s,time);s.since=0;save(true)}
 modal('一時停止中','<p>時間の計測を止めました。解答とマーカーは履歴から再開できます。</p>',btn('演習設定に戻る','home')+btn('再開する','resume','primary'),'paused')
}
function finish(time=now()){
 if(exam||s.done)return;
 const auto=practiceExpired(time);
 s.ms=auto?limit(s)*60000:elapsed(s,time);s.since=0;s.done=time;s.expired=auto;
 if(s.selected.length)s.current=s.selected[0];
 save(true);dia.close();openExam();
 modal(auto?'制限時間になりました':'演習を終了しました',`<p>${title(s)}　${label(s)}</p><p>所要時間　${fmt(s.ms/1000)}<br>選択した問題　${s.selected.map(n=>'問'+n).join('、')||'なし'}</p>
 <p>選択した問題だけ「解答例」を開けます。選択外の入力も振り返ることができます。</p>`,btn('履歴へ','home')+btn('振り返る','cancel','primary'))
}
function filled(a){return !!a.text.trim()||a.blocks.some(b=>b.rows.some(r=>b.type==='short'?r[1].trim():r.some(x=>x.trim())))}
function canReview(){return !!s?.done && (!exam||!!exam.done) && s.selected.includes(q)}
function progress(n){
 const form=DBForms.get(s,n);
 if(form)return form.parts.map(part=>DBForms.filled(s,n,part));
 return s.answers[n].map(filled)
}
function practiceProgress(n){
 const states=progress(n);
 const primary=`入力あり　${states.filter(Boolean).length} / ${states.length}`;
 if(!DBForms.get(s,n))return primary;
 if(Edition.optionalExtras){
  const state=s.answers[n].some(hasExtraInput)?'入力あり':'未使用';
  return primary+`<br><small>追加入力（任意）　${state}</small>`;
 }
 return primary+`<br><small>追加欄の入力あり　${s.answers[n].filter(filled).length} / ${s.answers[n].length}</small>`;
}
function status(end){
 const enough=s.selected.length===count(s);
 modal(end?'演習を終了しますか？':'解答状況',`<p>選択済み　${s.selected.length} / ${count(s)} 問　　設問ごとの入力を確認できます。</p>`+questions(s).map(n=>`<div class="statusrow">${btn('問'+n,'q:'+n,'outline')}<b>${s.selected.includes(n)?'選択中':'未選択'}</b><span>${practiceProgress(n)}</span>${s.flags.includes(n)?'要見直し':''}</div>`).join('')+(end?`<p>${!enough?'選択数が不足しています。終了前に選択を確認してください。':s.selected.some(n=>progress(n).includes(false))?'入力のない設問があります。':''} 終了後は解答を変更できません。</p>`:''),btn('戻る','cancel')+(end?btn(enough?'終了する':'選択不足のまま終了','finish','primary'):''))
}
function render(){
 const d=s.done,testing=exam&&!d;
 root.innerHTML=`<div class="room">
 <header class="examhead"><img src="mark.svg" width="33" alt=""><div class="heading"><b>${Edition.heading?.(s)??title(s)}</b><small>${d?'振り返り':testing?'模擬試験':label(s)}　科目B-${s.p}</small></div>
 ${testing?btn('問題選択','choose','outline'):''}
 <button id="saved" class="flat muted" data-do="saved" type="button">${savedLabel()}</button>
 <div class="timer">${ic('clock')}<small>${d?'所要時間':limit(s)?'残り時間':'経過時間'}</small><strong id="clock">${fmt(elapsed(s)/1000)}</strong></div>
 ${btn(Guide.label(),'guide')}
 <button type="button" data-do="contrast" aria-pressed="false">白黒反転</button>
 ${btn(ic('pen')+'メモ','memo')+ (d?btn(ic('save')+'解答保存','export')+(exam?btn('受験一覧','examList','primary'):btn('演習設定','home','primary')):testing?btn('科目終了','end','primary'):btn(ic('pause'),'pause','','一時停止')+btn('演習終了','end','primary'))}</header>
 <div class="space"><section class="paper"><div class="tools"></div><div class="reader"></div></section>
 <div class="divider" title="ドラッグで幅を調整"></div>
 <section class="answer"><div class="qs"></div><div class="ansbar"></div><div class="sheet"></div></section></div>
 <div class="foot"><div class="row">${d?Edition.commentary?.(s)??'':btn(ic('list')+'解答状況','status','outline')+(testing?'':btn('使い方','help','flat'))}
 ${btn('電卓','calculator')+btn('別画面','secondPaper')}
 ${testing?'':Edition.original?.(s)??''}</div>
 <small class="cite">${Edition.credit(s)} <span id="sourceQ"></span></small>
 <div class="row" id="moves"></div></div>
 ${Editor.memo()}</div>`
 showQ();splitter();Editor.mount()
}
function splitter(){
 const bar=$('.divider');
 bar.onpointerdown=e=>{bar.setPointerCapture(e.pointerId);bar.onpointermove=v=>$('.space').style.setProperty('--split',Math.min(70,Math.max(30,v.clientX/innerWidth*100))+'%')};bar.onlostpointercapture=()=>bar.onpointermove=null
}
function showQ(){
 if(s.current!==q){s.current=q;save()}
 drawNav();Reader.render();answers();$('.sheet').scrollTop=0
}
function drawNav(){
 Guide.refresh();
 const qs=questions(s),pick=s.selected.includes(q),flag=flaggedQuestion(q);
 $('.qs').innerHTML=qs.map(n=>btn('問'+n+(s.selected.includes(n)?ic('check',16):'')+(flaggedQuestion(n)?ic('flag',14):''),'q:'+n,n==q?'active':'')).join('')+`<small>${s.q?'単問演習':s.selected.length+' / '+count(s)+' 問選択'}</small>`
 const editCandidates=Edition.optionalExtras&&DBForms.get(s,q)?'':btn('候補編集','entities','flat push');
 $('.ansbar').innerHTML=s.done?`<b>自分の解答</b> <span class="muted">${pick?'選択した問題':'選択外'}</span>`+(canReview()?btn(mode==='solution'?'問題に戻る':'解答例','solution','outline push'):''):`<b>解答欄</b>`+(exam?`<span class="muted">${pick?'選択済み':'未選択'}</span>`:(s.q?'':btn(pick?ic('check')+'選択中':'解答に選ぶ','select',pick?'selected':'outline'))+editCandidates)
 $('#sourceQ').textContent=mode==='solution'?'問'+q:pageSource(+$('#pg')?.value||book(s).start[q-1]);
 $('#moves').innerHTML=(!s.done?btn(ic('flag')+(flag&&!exam?'見直し中':'後で見直す'),'flag',flag?'flagged':''):'')+(q>qs[0]?btn('前の問題','q:'+(q-1)):'')+(q<qs.at(-1)?btn('次の問題','q:'+(q+1),'primary'):'')
}
// HTMLでは textarea の直後の改行が1個消える。先に1個置いて旧履歴の先頭を保つ。
const areaText=value=>'\n'+esc(value);
function manualFields(){
 return s.answers[q].map((a,i)=>`<article><div class="row between"><h3>${s.answers[q].length===1?'解答':('設問 '+(i+1))}</h3>
 ${!s.done&&!exam?`<div class="row">${btn('＋ 記述','short:'+i,'mini','小問ごとの記述欄を追加')+btn('＋ 関係','rel:'+i,'mini','リレーションシップを追加')+btn('＋ 属性','attr:'+i,'mini','属性名と役割の入力欄を追加')}</div>`:''}</div>
 <textarea class="response" rows="4" data-text="${i}" placeholder="小問番号や空欄記号を添えて入力" ${s.done?'readonly':''}>${areaText(a.text)}</textarea>
 <small class="counter">${[...a.text].length} 字</small>
 ${a.blocks.map((b,j)=>block(b,i,j)).join('')}</article>`).join('');
}
function extraFields(form){
 if(exam&&form)return '';
 const fields=manualFields();
 if(!form||!Edition.optionalExtras){
  return (form?'<h3 class="extra-label">練習用の追加入力</h3>':'')+fields+
   (!s.done&&!exam?`<div class="tips">「＋ 記述」で小問別の記述欄、「＋ 関係」でリレーションシップ、「＋ 属性」で主キー・外部キーの入力欄を追加できます。欄の数は正解数を示しません。</div>`:'');
 }
 const previous=$('.extras');
 const open=previous?.dataset.question===String(q)?previous.open:s.answers[q].some(a=>a.text||a.blocks.length);
 return `<details class="extras" data-question="${q}" ${open?'open':''}>
  <summary>練習用の追加入力（任意）</summary>
  ${s.done?'':`<div class="row">${btn('候補編集','entities','mini')}<small>ここで編集した候補は、手動で追加した関係欄だけに反映します。</small></div>`}
  <p>${Edition.optionalExtras.help}</p>
  <div class="manual">${fields}</div>
 </details>`;
}
function sizeResponses(){
 for(const field of $$('.shorttext')){
  field.style.height='auto';
  field.style.height=field.scrollHeight+4+'px';
 }
 if(s.done)for(const field of $$('.response')){
  field.style.height='auto';
  field.style.height=Math.max(80,field.scrollHeight+6)+'px';
 }
}
function answers(){
 const sheet=$('.sheet'),old=sheet.scrollTop;
 sheet.innerHTML=(s.done?`<div class="review"><div class="row"><b>自己評価</b>${['○','△','×'].map((x,i)=>btn(x,'rate:'+i,s.grades[q]===x?'selected':'')).join('')}</div><textarea rows="2" id="review" placeholder="間違えた原因、次に気をつけること">${areaText(s.notes[q])}</textarea></div>`:'')+
 DBForms.render(s,q)+extraFields(DBForms.get(s,q));
 if(exam)renderFlags();
 Editor.refresh();
 sheet.scrollTop=old;
 const extras=$('.extras');
 if(extras)extras.ontoggle=()=>{if(extras.open)sizeResponses()};
 if(!extras||extras.open)sizeResponses();
}
function refreshExtras(focus){
 const extras=$('.extras');
 if(!extras){answers();return}
 // 設問の入力欄や検索語はそのまま残し、追加欄の操作先にフォーカスを移す。
 extras.querySelector('.manual').innerHTML=manualFields();
 Editor.refresh();
 sizeResponses();
 extras.querySelector(focus)?.focus({preventScroll:true});
}
function block(b,i,j){
 const rel=b.type==='rel',id=i+':'+j;
 if(b.type==='short')return `<div class="block short" id="b${i}-${j}"><div class="row between"><b>小問ごとの記述</b>${s.done?'':btn('削除','remove:'+id,'flat mini')}</div>
 ${b.rows.map((r,k)=>s.done&&!r.some(Boolean)?'':`<div class="shortrow"><input aria-label="小問番号 ${k+1}" data-cell="${id}:${k}:0" type="text" value="${esc(r[0])}" placeholder="番号・記号" ${s.done?'readonly':''}><textarea class="shorttext" rows="1" aria-label="小問の解答 ${k+1}" data-cell="${id}:${k}:1" placeholder="解答" ${s.done?'readonly':''}>${areaText(r[1])}</textarea><small>${[...r[1]].length} 字</small></div>`).join('')}
 ${s.done?'':btn('＋ 5行追加','more:'+id,'mini')}</div>`;
 // 古い関係欄の「ー」は保存値を変えず、表示だけ設問の「―」に揃える。
 const oneToOne=Edition.optionalExtras?.oneToOne||'ー';
 const lines=value=>['→','←',value==='ー'?value:oneToOne,'↔'];
 function selector(options,value,row,column){
  const label=rel?['左のエンティティ','対応関係','右のエンティティ'][column]:'役割';
  const choices=new Set(['',...options]);
  if(value)choices.add(value);
  const items=[...choices].map(item=>{
   const text=rel&&column===1&&item==='ー'?oneToOne:item;
   return opt(item,text,value);
  });
  return `<select data-cell="${id}:${row}:${column}" aria-label="${label} ${row+1}" ${s.done?'disabled':''}>${items.join('')}</select>`;
 }
 return `<div class="block" id="b${i}-${j}"><div class="row between"><b>${rel?'リレーションシップ':'属性名・役割'}</b>${s.done?'':btn('削除','remove:'+id,'flat mini')}</div>
 <input type="text" data-block="${id}" value="${esc(b.label)}" placeholder="${rel?'小問番号・図番号':'小問番号・関係名'}（任意）" ${s.done?'readonly':''}>
 ${rel&&!s.entities[q].length&&!s.done&&!Edition.optionalExtras?btn('エンティティ名を登録','entities','outline'):''}
 <div class="cells ${rel?'relations':''}"><small>${rel?'エンティティ 1':'属性名・列名'}</small>${rel?'<small>対応関係</small>':''}<small>${rel?'エンティティ 2':'役割'}</small></div>
 ${b.rows.map((r,k)=>s.done&&!r.some(Boolean)?'':`<div class="cells ${rel?'relations':''}">${rel?selector(s.entities[q],r[0],k,0)+selector(lines(r[1]),r[1],k,1)+selector(s.entities[q],r[2],k,2):`<input data-cell="${id}:${k}:0" type="text" aria-label="属性名 ${k+1}" value="${esc(r[0])}" ${s.done?'readonly':''}>`+selector(['主キー','外部キー','主キー兼外部キー','非キー'],r[1],k,1)}</div>`).join('')}
 ${s.done?'':btn('＋ 5行追加','more:'+id,'mini')}</div>`
}
function editNames(){
 modal('エンティティ候補の編集',`<p>この問で手動追加した関係欄に反映します。図の名称や空欄記号を1行に1つずつ入力してください。選択済みの値は保持されます。</p><textarea rows="10" id="names">${esc(s.entities[q].join('\n'))}</textarea>`,btn('戻る','cancel')+btn('反映する','apply','primary'))
}
function pageSource(n){
 const question=book(s).start.filter(first=>n>=first).length;
 const end=DBForms.paper(s,question)?.end;
 return question&&(!end||n<=end)?'問'+question:'共通';
}
// 小問番号や任意のラベルだけでも、退避時には入力として残す。
function hasBlockInput(block){
 return !!block.label||block.rows.some(row=>row.some(Boolean));
}
function hasExtraInput(answer){
 return !!answer.text||answer.blocks.some(hasBlockInput);
}
function subjectText(s){
 const txt=[title(s)+'　'+(exam?'模試 科目B-'+s.p:label(s)),fmt(elapsed(s)/1000),'選択　'+s.selected.map(x=>'問'+x).join('、')];
 for(const n of questions(s)){
  txt.push('','■ 問'+n+'　'+(s.grades[n]||'')+(flaggedQuestion(n,s)?'　要見直し':''))
  const form=DBForms.get(s,n);
  txt.push(...DBForms.exportLines(s,n));
  // 設問別の欄がない旧履歴では、手入力欄が本来の解答欄になる。
  s.answers[n].forEach((a,i)=>{
   if(form&&!hasExtraInput(a))return;
   txt.push('',(form?'追加入力':'設問')+(i+1),a.text);
   for(const b of a.blocks){
    if(form&&!hasBlockInput(b))continue;
    const kind=b.type==='rel'?'関係':b.type==='short'?'小問':'属性';
    txt.push(b.label+' '+kind,...b.rows.filter(row=>row.some(Boolean)).map(row=>row.join('　')));
   }
  });
  txt.push('振り返り',s.notes[n]||'')
 }
 txt.push('','メモ',s.memo);
 return txt;
}
function exportText(backup=false){
 const multiple=backup&&exam;
 const subjects=multiple?exam.subjects.filter(item=>item.since||item.done):[s];
 const txt=subjects.flatMap(subject=>[...subjectText(subject),'']);
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+txt.join('\n')],{type:'text/plain;charset=utf-8'}));a.download='DB-'+(multiple?s.y+'-backup':key(s))+'-'+s.created+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
// 時計の更新を待たず、入力欄やマーカーに操作が届く前に期限を判定する。
for(const name of ['click','input','change','compositionstart','compositionend','pointerdown','pointermove','pointerup','keydown','beforeinput']){
 document.addEventListener(name,e=>{
  if(exam){
   if(exam.done||!advanceSimulation())return;
  }else{
   const time=now();
   if(!practiceExpired(time))return;
   finish(time);
  }
  e.preventDefault();e.stopImmediatePropagation();
 },true);
}
document.addEventListener('input',e=>{
 const f=e.target,d=f.dataset;
 if(!s)return;
 if(exam&&!s.done&&d.flag!==undefined){
   setFlag(d.flag,f.checked);drawNav();save(true);return
 }
 if(exam&&d.choice!==undefined){updateSelection();return}
 if(f.id==='review')s.notes[q]=f.value;
 else if(s.done)return;
 else if(DBForms.input(s,q,f,e.isComposing)){save();return}
 else if(d.text!==undefined){s.answers[q][+d.text].text=f.value;f.nextElementSibling.textContent=[...f.value].length+' 字'}
 else if(d.block){const [i,j]=d.block.split(':');s.answers[q][i].blocks[j].label=f.value}
 else if(d.cell){const [i,j,k,a]=d.cell.split(':');s.answers[q][i].blocks[j].rows[k][a]=f.value;if(f.classList.contains('shorttext')){f.nextElementSibling.textContent=[...f.value].length+' 字';f.style.height='auto';f.style.height=f.scrollHeight+4+'px'}}
 else return;
 save()
});
document.addEventListener('compositionend',e=>{
 if(s && e.target.closest('[data-entry]') && DBForms.input(s,q,e.target))save();
});
document.addEventListener('change',e=>{
 if(e.target.id==='untimed'){config.untimed=e.target.checked;home()}
})
dia.oncancel=e=>{if(!exam&&s&&!s.done&&!s.since)e.preventDefault()}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-do]');if(!el)return;
 const [act,v,z]=el.dataset.do.split(':'),i=+v,j=+z;
 const toggle=(arr,n)=>arr.includes(n)?arr.filter(x=>x!==n):[...arr,n];
 if(act==='cancel'){if(!exam&&s&&!s.done&&!s.since){if(dia.classList.contains('recovery'))pause();return}dia.close();return}
 if(s&&act==='saved'){if(!flush())recovery();else toast('このブラウザに保存しました');return}
 if(s&&dia.classList.contains('recovery')&&dia.open){
  if(act==='backup'){exportText(true);return}
  if(act==='retry'||act==='copy'){
   if(act==='copy')(exam||s).id=historyStore.open();
   if(!flush()){recovery();return}
   dia.close();if(!s.since&&!s.done)pause()
  }
  return
 }
 if(exam&&simulationAction(act,i,z,el))return;
 if(Guide.action(act,v,z,el)||Edition.reception?.action(act))return;
 if(act==='home'){home();return}
 if(act==='help'){help();return}
 if(!s){
  if(act==='mock'||act==='practice'){mockSetup=act==='mock';home();return}
  if(act==='examStart'){startSimulation();return}
  if(act==='start'){create();return}
  if(act==='history'){$('#history').scrollIntoView({behavior:'smooth'});return}
  if(act==='open'||act==='delete'){
   const entry=historyStore.list().items.find(r=>r.id===v);
   if(!entry){home();toast('履歴を読み込めませんでした');return}
   if(act==='open'){
    const record=historyStore.open(entry);
    if(record.kind==='exam'){exam=record;loadSimulation()}
    else{
      s=record;
      if(entry.old)save(true);
      openExam()
    }
    return
   }
   if(entry.old)return;
   deleting=entry;
   modal('この履歴を削除しますか？','<p>解答・メモ・書込みも削除されます。元に戻せません。</p>',btn('戻る','cancel')+btn('削除する','del:'+v,'primary'));return
  }
  if(act==='del'&&v===deleting?.id){
   try{if(!historyStore.remove(deleting))toast('履歴の変更を検出し、削除を中止しました')}
   catch{toast('履歴を削除できませんでした')}
  }
  if(act==='part'){config.p=i;if(config.q>4-i)config.q=1}
  if(act==='mode'){mockSetup=false;config.q=i}
  if(act==='pick')config.q=i
  home();return
 }
 if(act==='resume'){s.since=now();save(true);dia.close();return}
 if(act==='pause'){pause();return}
 if(act==='end'||act==='status'){status(act==='end');return}
 if(act==='finish'){finish();return}
 if(act==='q'){q=i;dia.close();mode='book';showQ();return}
 if(Reader.action(act,v,z,el))return;
 if(act==='single'){if(DBForms.input(s,q,el))save();return}
 if(act==='calculator'){Calculator.toggle();return}
 if(act==='calcSize'){Calculator.resize(i);return}
 if(act==='contrast'){
   const state=document.body.classList.toggle('inverse');
   el.setAttribute('aria-pressed',String(state));
   return;
 }
 if(Editor.action(act,v,z,el))return;
 if(s.done){
  if(act==='export')exportText()
  if(act==='rate'){const r=['○','△','×'][i];s.grades[q]=s.grades[q]===r?'':r;answers();save()}
  return
 }
 if(act==='select'){
  if(!s.selected.includes(q)&&s.selected.length>=count(s)){
   modal('解答する問題を入れ替える',`<p>問${q}と入れ替える問題を選んでください。入力内容は残ります。</p>`,s.selected.map(x=>btn('問'+x+'を外す','swap:'+x,'outline')).join(''));return
  }
  s.selected=toggle(s.selected,q)
 }
 if(act==='swap'){s.selected=s.selected.map(x=>x===i?q:x);dia.close()}
 if(act==='flag')s.flags=toggle(s.flags,q);
 if(['flag','select','swap'].includes(act)){drawNav();save(true);return}
 if(act==='entities'){editNames();return}
 if(act==='apply'){
  s.entities[q]=[...new Set($('#names').value.split(/[\n、,]+/).map(t=>t.trim()).filter(Boolean))];
  dia.close();refreshExtras('[data-do="entities"]');save();return
 }
 const blocks=s.answers[q][i]?.blocks;
 if(act==='rel'||act==='attr'||act==='short'){
  blocks.push({type:act,label:'',rows:range(5).map(()=>Array(act==='rel'?3:2).fill(''))});
  const id='#b'+i+'-'+(blocks.length-1);
  refreshExtras(id+' input');save();
  $(id).scrollIntoView({block:'nearest'});
  if(act==='rel'&&!s.entities[q].length)editNames();return
 }
 if(act==='more'){
  const b=blocks[j],first=b.rows.length;
  b.rows.push(...range(5).map(()=>Array(b.type==='rel'?3:2).fill('')));
  refreshExtras(`[data-cell="${i}:${j}:${first}:0"]`);save();
  $('#b'+i+'-'+j+' [data-do^="more:"]').scrollIntoView({block:'nearest'})
 }
 if(act==='remove')modal('入力欄を削除しますか？','この欄の入力内容も削除されます。',btn('戻る','cancel')+btn('削除する','drop:'+v+':'+z,'primary'))
 if(act==='drop'){
  const type=blocks[j].type;
  blocks.splice(j,1);dia.close();
  refreshExtras(`[data-do="${type}:${i}"]`);save()
 }
})
Edition.bind?.();
home();
