'use strict';

// 画面内の別ウィンドウ用。タイトルバーと枠だけがドラッグを開始する。
const Floating=(()=>{
  let topLayer=100;
  const between=(v,low,high)=>Math.min(Math.max(low,high),Math.max(low,v));

  function place(panel,x,y){
    const rect=panel.getBoundingClientRect();
    panel.style.left=between(x,0,innerWidth-rect.width)+'px';
    panel.style.top=between(y,0,innerHeight-rect.height)+'px';
    panel.style.right='auto';
    panel.style.bottom='auto';
  }
  function fit(panel){
    if(!panel||!panel.getClientRects().length)return;
    const {left,top}=panel.getBoundingClientRect();
    place(panel,left,top);
  }
  function bringToFront(panel){
    if(Number(panel.style.zIndex)!==topLayer)panel.style.zIndex=String(++topLayer);
  }
  function attach(panel,handle,{resizable=true}={}){
    if(panel.classList.contains('floating'))return;
    panel.classList.add('floating');
    handle.classList.add('floating-grip');
    bringToFront(panel);
    fit(panel);
    panel.addEventListener('focusin',()=>bringToFront(panel));
    panel.addEventListener('pointerdown',()=>bringToFront(panel),true);

    function grip(el,dir=''){
      el.addEventListener('pointerdown',e=>{
        if(e.button!==0||e.target.closest('button,a,select,input,textarea,[contenteditable="true"]'))return;
        e.preventDefault();
        const x=e.clientX,y=e.clientY;
        const {left,top,width,height,right,bottom}=panel.getBoundingClientRect();
        const css=getComputedStyle(panel);
        const minW=Math.min(innerWidth,parseFloat(css.minWidth)||180);
        const minH=Math.min(innerHeight,parseFloat(css.minHeight)||100);
        el.setPointerCapture(e.pointerId);
        function move(v){
          if(v.pointerId!==e.pointerId)return;
          const dx=v.clientX-x,dy=v.clientY-y;
          if(!dir){place(panel,left+dx,top+dy);return}
          const L=dir.includes('w')?between(left+dx,0,right-minW):left;
          const T=dir.includes('n')?between(top+dy,0,bottom-minH):top;
          const W=dir.includes('e')?between(width+dx,minW,innerWidth-left):right-L;
          const H=dir.includes('s')?between(height+dy,minH,innerHeight-top):bottom-T;
          panel.style.width=W+'px';
          panel.style.height=H+'px';
          place(panel,L,T);
        }
        el.addEventListener('pointermove',move);
        el.addEventListener('lostpointercapture',()=>el.removeEventListener('pointermove',move),{once:true});
      });
    }
    grip(handle);
    if(resizable)for(const dir of ['n','s','w','e','nw','ne','sw','se']){
      const edge=document.createElement('i');
      edge.className='resize-handle resize-'+dir;
      edge.setAttribute('aria-hidden','true');
      edge.style.cursor=dir+'-resize';
      panel.append(edge);
      grip(edge,dir);
    }
  }
  window.addEventListener('resize',()=>document.querySelectorAll('.floating').forEach(fit));
  return {attach,fit,bringToFront};
})();

// 計算機は試験の入力欄やOSのクリップボードから独立させる。
const Calculator=(()=>{
  let panel;
  const maxDigits=14;
  const reset=()=>{panel?.remove();panel=null};
  function create(){
    const symbols=['AC','BS','±','÷','7','8','9','×','4','5','6','−','1','2','3','+','0','00','.','='];
    panel=document.createElement('section');
    panel.id='calculator';
    panel.role='dialog';
    panel.ariaLabel='電卓';
    panel.dataset.size='1';
    panel.innerHTML=`<div class="row between calc-head"><strong data-grip>電卓</strong>
      <div class="row">${['小','中','大'].map((label,i)=>btn(label,'calcSize:'+i,'mini'+(i===1?' selected':''))).join('')}</div>
      ${btn(ic('close'),'calculator','flat mini','電卓を閉じる')}</div>
      <div class="calc-display"><small></small><output aria-live="polite">0</output></div>
      <div class="calc-keys">${symbols.map(k=>`<button type="button" data-key="${k}" class="${k==='='?'primary':isNaN(k)&&k!=='.'?'outline':''}">${k}</button>`).join('')}</div>`;
    $('.room').append(panel);
    Floating.attach(panel,panel.firstElementChild,{resizable:false});
    const display=panel.querySelector('output');
    const waiting=panel.querySelector('.calc-display small');
    let stored=null,op='',replace=false,input='0';
    function clear(){stored=null;op='';replace=false;input='0'}
    function evaluate(value){
      if(!op)return value;
      switch(op){
        case '+':return stored+value;
        case '−':return stored-value;
        case '×':return stored*value;
        case '÷':return stored/value;
      }
    }
    const format=value=>Number.isFinite(value)?String(Number(value.toPrecision(maxDigits))):'エラー';
    function press(k){
      if(input==='エラー')clear();
      if(k==='AC')clear();
      else if(k==='BS'){
        if(!replace)input=input.slice(0,-1).replace(/^-?$/,'0');
      }else if(k==='±'){
        if(replace&&op)input='0';
        input=input.startsWith('-')?input.slice(1):'-'+input;
        replace=false;
      }else if(!isNaN(k)||k==='.'){
        if(replace){input='0';replace=false}
        if(k==='.'&&input.includes('.'))return;
        if(k!=='.'&&/^-?0$/.test(input))input=input.startsWith('-')?'-0':'0';
        const next=(input+k).replace(/^(-?)0+(?=\d)/,'$1');
        if(next.replace(/[.-]/g,'').length<=maxDigits)input=next;
      }else if(replace&&op&&k!=='=')op=k;
      else{
        input=format(evaluate(Number(input)));
        op=k==='='||input==='エラー'?'':k;
        stored=op?Number(input):null;
        replace=true;
      }
      waiting.textContent=op?stored+' '+op:'';
      display.textContent=input;
      display.classList.toggle('compact',input.length>14);
    }
    panel.querySelector('.calc-keys').addEventListener('click',e=>{
      const k=e.target.closest('[data-key]')?.dataset.key;
      if(k)press(k);
    });
  }
  function toggle(){
    if(!panel)create();
    else panel.hidden=!panel.hidden;
    if(!panel.hidden){Floating.fit(panel);Floating.bringToFront(panel)}
  }
  function resize(size){
    if(!panel)return;
    panel.dataset.size=String(size);
    panel.querySelectorAll('[data-do^="calcSize:"]').forEach((b,i)=>b.classList.toggle('selected',i===size));
    Floating.fit(panel);
  }
  return {reset,toggle,resize};
})();
