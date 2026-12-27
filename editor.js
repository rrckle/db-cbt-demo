'use strict';

// メモと複数行の解答欄で使うクリップボードは、科目が変わるたびに空にする。
const Editor = (() => {
  let clipboard = '';
  let guards, rows;
  const colors = {red:'赤', blue:'青', yellow:'黄', white:'白（解除）'};
  const editorButton = (text, action, title) => btn(text, 'editor:'+action, 'mini', title);

  function controls(locked) {
    return `<div class="edit-tools">
      ${locked?'':`<div class="edit-buttons">
        ${editorButton('カット','cut')+editorButton('コピー','copy')+editorButton('ペースト','paste')}
      </div>`}
      <div class="edit-find">
        <input class="edit-query" type="search" aria-label="欄内を検索" placeholder="検索" autocomplete="off">
        <small class="edit-hits" role="status"></small>
        ${editorButton('↑','prev','前を検索')+editorButton('↓','next','次を検索')}
      </div>
    </div>`;
  }

  function content(attrs, value, locked) {
    // HTML では textarea 直後の改行が一つ取り除かれるため、値の先頭の改行を保護する。
    return `<div class="edit-area">
      <div class="edit-layer" aria-hidden="true"></div>
      <textarea ${attrs} ${locked?'readonly':''} spellcheck="false">
${esc(value)}</textarea>
    </div>
    <small class="edit-count"></small>
    ${controls(locked)}`;
  }
  function multiline(field,value,locked) {
    const max=field.max ? 'data-max="'+field.max+'"' : '';
    const attrs=`data-answer ${max} aria-label="${esc(field.label)}" rows="5"`;
    return `<div class="text-editor">${content(attrs,value,locked)}</div>`;
  }
  function memo() {
    const tools=Object.entries(colors).map(([tone,label])=>
      `<button type="button" data-do="editor:mark:${tone}" title="${label}" aria-label="${label}">
        <i data-tone="${tone}"></i>
      </button>`).join('');
    return `<aside class="notes text-editor" id="memoPanel" aria-label="メモ" hidden>
      <div class="memo-title row">
        <strong>メモ</strong>
        <button type="button" class="mini" data-do="editor:opacity" aria-pressed="false">半透明</button>
        ${btn(ic('close'),'memo','flat','メモを閉じる')}
      </div>
      <div class="memo-body">
        ${!s.done?`<div class="memo-tools">
          <div class="edit-buttons" role="group" aria-label="文字のマーク">マーク ${tools}</div>
          <div class="edit-buttons" role="group" aria-label="入力方式">
            ${editorButton('ローマ字','roman')+editorButton('かな','kana')}
          </div>
        </div>`:''}
        ${content('id="memo" aria-label="メモ本文" placeholder="見直す設問や計算の途中式など"',s.memo,s.done)}
        <div class="memo-footer">
          <small>アプリ内の入力設定です。OSのIMEは変更できません。</small>
          ${editorButton('閉じる','close')}
        </div>
      </div>
    </aside>`;
  }

  // start/end は textarea.selectionStart/End と同じ UTF-16 オフセット。
  // 置換された範囲の色を外し、残りの区間だけを新しい位置に移す。
  function replaceMarks(start,end,delta,color) {
    const keep=[];
    for (const mark of s.memoMarks || []) {
      if (mark.start<start) keep.push({...mark,end:Math.min(start,mark.end)});
      if (mark.end>end) keep.push({...mark,start:Math.max(end,mark.start)+delta,end:mark.end+delta});
    }
    if(color && color!=='white')keep.push({start,end,color});
    s.memoMarks=keep.sort((a,b)=>a.start-b.start);
  }
  function editMemo(value,selection) {
    const old=s.memo;
    if(old===value)return;
    if(s.memoMarks?.length) {
      const delta=value.length-old.length;
      let a=0, b=old.length;
      // 同じ文字が続くと差分だけでは編集位置が分からないので、直前の選択範囲を優先する。
      const left=Math.min(selection?.[0]??b,b), right=selection?.[1]??0;
      while(a<left && old[a]===value[a])a++;
      while(b>a && b+delta>a && b>right && old[b-1]===value[b+delta-1])b--;
      replaceMarks(a,b,delta);
    }
    s.memo=value;
    save();
  }

  function sync(area) {
    const layer=area.previousElementSibling;
    layer.style.width=area.clientWidth+'px';
    layer.style.height=area.clientHeight+'px';
    layer.scrollTop=area.scrollTop;
    layer.scrollLeft=area.scrollLeft;
  }

  // textarea が入力と文字描画を担当する。背後の同じ位置には色だけを描画する。
  function paint(box,step=0) {
    const area=box.querySelector('textarea'), layer=area.previousElementSibling;
    const query=box.querySelector('.edit-query').value, value=area.value;
    const hits=[];
    if(query)for(let i=value.indexOf(query);i!==-1;i=value.indexOf(query,i+query.length))hits.push(i);
    const index=hits.length ? ((step ? Number(box.dataset.hit)+step : 0)+hits.length)%hits.length : 0;
    box.dataset.hit=index;
    box.querySelector('.edit-hits').textContent=query ? (hits.length?index+1:0)+' / '+hits.length : '';
    const fragment=document.createDocumentFragment();
    const marks=area.id==='memo' ? s.memoMarks||[] : [];
    let from=0, m=0;
    function append(end,tone) {
      if(end<=from)return;
      const part=value.slice(from,end);
      if(tone){
        const mark=document.createElement('mark');
        mark.dataset.tone=tone;
        mark.textContent=part;
        fragment.append(mark);
      }else fragment.append(part);
      from=end;
    }
    function paintTo(end){
      while(m<marks.length && marks[m].start<end){
        const mark=marks[m];
        append(mark.start);
        append(Math.min(end,mark.end),mark.color);
        if(mark.end>end)break;
        m++;
      }
      append(end);
    }
    hits.forEach((pos,i)=>{
      paintTo(pos);
      append(pos+query.length,'yellow');
      fragment.lastChild.className='edit-hit'+(index===i?' current-hit':'');
    });
    paintTo(value.length);
    fragment.append('\u200b');
    layer.replaceChildren(fragment);
    const current=layer.querySelector('.current-hit');
    if(current){
      area.scrollTop=current.offsetTop-(area.clientHeight-current.offsetHeight)/2;
    }
    sync(area);
  }
  const resize=new ResizeObserver(entries=>entries.forEach(({target})=>sync(target)));

  // textarea の選択範囲は UTF-16 の位置で指定する。字数の上限はコードポイント数で判定する。
  function limitInsertion(area,max,edit) {
    const value=area.value;
    if([...value].length<=max)return;
    let start=0,end=value.length;
    // 全文置換などで前後が一致しない場合は欄全体が今回の入力。
    if(edit && edit.left.length+edit.right.length<=value.length &&
       value.startsWith(edit.left) && value.endsWith(edit.right)){
      start=edit.left.length;
      end-=edit.right.length;
    }
    const remaining=max-[...value.slice(0,start)].length-[...value.slice(end)].length;
    const insert=[...value.slice(start,end)].slice(0,Math.max(0,remaining)).join('');
    area.setRangeText(insert,start,end,'end');
  }

  function attach(box) {
    const area=box.querySelector('textarea'), find=box.querySelector('.edit-query');
    resize.observe(area);
    if(box.dataset.ready)return;
    box.dataset.ready='true';
    const isNote=area.id==='memo', max=Number(area.dataset.max);
    let composing=false, selection, edit, committedLength;
    function count() {
      const length=[...area.value].length;
      box.querySelector('.edit-count').textContent=length+(max?' / '+max:'')+' 字'+
        (isNote?Edition.memoNote??'':'');
      return length;
    }
    find.oninput=e=>{e.stopPropagation();paint(box)};
    find.onkeydown=e=>{
      if(e.key==='Enter'&&!e.isComposing){e.preventDefault();paint(box,e.shiftKey?-1:1)}
    };
    area.onscroll=()=>sync(area);
    function rememberEdit(){
      if(max && !composing){
        edit={left:area.value.slice(0,area.selectionStart),right:area.value.slice(area.selectionEnd)};
      }
      if(isNote)selection=[area.selectionStart,area.selectionEnd];
    }
    area.onbeforeinput=rememberEdit;
    area.addEventListener('compositionstart',()=>{
      // 変換途中のbeforeinputで変換開始時の範囲を上書きしない。
      rememberEdit();
      composing=true;
    });
    area.addEventListener('compositionend',()=>{
      composing=false;
      area.dispatchEvent(new Event('input',{bubbles:true}));
    });
    area.oninput=e=>{
      if(area.readOnly)return;
      if(composing || e.isComposing){count();e.stopPropagation();return}
      // 旧履歴の上限を超えた文は切り捨てない。上限に戻るまでは字数を増やせないようにする。
      if(max)limitInsertion(area,Math.max(max,committedLength),edit);
      edit=null;
      if(isNote)editMemo(area.value,selection);
      selection=null;
      committedLength=count();
      paint(box);
    };
    committedLength=count();
    paint(box);
  }

  // 切り貼りは端末のクリップボードから独立させる。
  function transfer(area,action) {
    const a=area.selectionStart,b=area.selectionEnd;
    if(action==='paste'){
      if(!clipboard){toast('先にカットまたはコピーしてください。');return}
    }else{
      if(a===b){toast('文字を選択してください。');return}
      clipboard=area.value.slice(a,b);
    }
    area.focus({preventScroll:true});
    if(action==='copy')return;
    area.onbeforeinput();
    area.setRangeText(action==='paste'?clipboard:'',a,b,'end');
    area.dispatchEvent(new Event('input',{bubbles:true}));
  }
  function method(){
    return (exam?.inputMethod || s.inputMethod)==='kana'?'kana':'roman';
  }
  function applyMethod() {
    const current=method();
    for(const el of $$('.sheet input, .sheet textarea, #memo')){
      el.dataset.ime=current;
    }
    for(const key of ['roman','kana']){
      const button=$('[data-do="editor:'+key+'"]');
      button?.setAttribute('aria-pressed',String(key===current));
    }
  }
  function refresh(){
    resize.disconnect();
    $$('.text-editor').forEach(attach);
    applyMethod();
  }
  function reset(){
    clipboard='';
    guards?.abort();
    resize.disconnect();
    rows?.disconnect();
  }
  function mount(){
    const panel=$('#memoPanel');
    Floating.attach(panel,panel.querySelector('.memo-title'));
    refresh();
    // 最終行の入力で DB 欄が増えた場合も、同じ設定を適用する。
    rows?.disconnect();
    rows=new MutationObserver(changes=>{
      if(changes.some(change=>change.target.classList?.contains('db-grid')))applyMethod();
    });
    rows.observe($('.sheet'),{childList:true,subtree:true});
    guards?.abort();
    if(!exam || s.done)return;
    guards=new AbortController();
    const listen=(name,handler)=>document.addEventListener(name,handler,{signal:guards.signal,capture:true});
    const block=e=>e.preventDefault();
    for(const name of ['copy','cut','paste','drop','dragstart','contextmenu'])listen(name,block);
    listen('beforeinput',e=>{
      if(['insertFromPaste','insertFromPasteAsQuotation','insertFromDrop','deleteByCut','deleteByDrag'].includes(e.inputType))block(e);
    });
    listen('keydown',e=>{
      const key=e.key.toLowerCase();
      if(((e.ctrlKey||e.metaKey)&&['c','v','x','f','g','insert'].includes(key)) ||
         (e.shiftKey&&['insert','delete'].includes(key)) || key==='f3')block(e);
    });
  }
  function action(act,v,z,el) {
    if(act!=='memo' && act!=='editor')return false;
    const panel=$('#memoPanel');
    if(!panel)return true;
    if(act==='memo'||v==='close'){
      panel.hidden=v==='close'||!panel.hidden;
      if(!panel.hidden){
        Floating.fit(panel);
        $('#memo').focus({preventScroll:true});
        sync($('#memo'));
      }
      return true;
    }
    const box=el.closest('.text-editor');
    if(!box)return true;
    const area=box.querySelector('textarea');
    if(v==='opacity'){
      const translucent=panel.classList.toggle('translucent');
      el.setAttribute('aria-pressed',String(translucent));
    }else if(v==='prev'||v==='next'){
      paint(box,v==='next'?1:-1);
    }else if(!area.readOnly && !s.done){
      if(v==='roman'||v==='kana'){
        s.inputMethod=v;
        if(exam){
          exam.inputMethod=v;
          for(const subject of exam.subjects)subject.inputMethod=v;
        }
        applyMethod();save(true);
      }else if(v==='mark' && Object.hasOwn(colors,z)){
        const a=area.selectionStart,b=area.selectionEnd;
        if(a===b)toast('マークする文字を選択してください。');
        else{
          replaceMarks(a,b,0,z);
          box.querySelector('.edit-query').value='';
          paint(box);
          save();
        }
      }else if(['cut','copy','paste'].includes(v))transfer(area,v);
    }
    return true;
  }
  return {memo,multiline,mount,refresh,reset,action};
})();
