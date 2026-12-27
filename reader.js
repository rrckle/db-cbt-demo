'use strict';

// 画面ごとに倍率・ペン・表示位置を持ち、保存する線は冊子のページ番号で管理する。
const Reader=(()=>{
  const {width,height}=Edition.paper;
  const pens={mouse:'ポインター',red:'赤ペン',blue:'青ペン',yellow:'黄色マーカー',eraser:'消しゴム'};
  const strokeByLine=new WeakMap();
  let main,other;

  // 紙面の網掛けは書込みとは別の層に置き、画像の拡大率に合わせて表示する。
  function shading(bookKey,page){
    return (Edition.paper.shades?.(bookKey,page)||[]).map(([x,y,right,bottom])=>
      `<span class="paper-shade" aria-hidden="true" style="left:${100*x/width}%;top:${100*y/height}%;width:${100*(right-x)/width}%;height:${100*(bottom-y)/height}%"></span>`
    ).join('');
  }

  function repaint(svg,marks){
    const page=+svg.dataset.page;
    svg.replaceChildren();
    for(const mark of marks){
      if(mark.page!==page)continue;
      const line=document.createElementNS(svg.namespaceURI,'polyline');
      const color={yellow:'#ffe041',red:'#fb3749',blue:'#236bff'}[mark.tool];
      const attrs={fill:'none',stroke:color,'stroke-linecap':'round','stroke-linejoin':'round',
        opacity:mark.tool==='yellow'?.52:.9,'stroke-width':mark.width,points:mark.points.join(' ')};
      for(const [name,value] of Object.entries(attrs))line.setAttribute(name,value);
      // 他ページで消去しても、配列の添字変化で消去対象がずれない。
      strokeByLine.set(line,mark);
      svg.append(line);
    }
  }

  class PaperView {
    constructor(second){
      this.second=second;
      this.zoom=100;
      this.solutionZoom=100;
      this.tool='mouse';
      this.weight=1;
      this.positions=new Map();
      this.resize=new ResizeObserver(()=>this.restorePosition());
    }
    get marks(){return this.second ? s.otherMarks : s.marks}
    get scroll(){return this.second ? s.otherScroll : s.scroll}
    get active(){return this.panel?.isConnected && this.subject===s}
    get magnification(){return this.solution?this.solutionZoom:this.zoom}

    render(panel){
      this.resize.disconnect();
      this.panel=panel;
      this.subject=s;
      this.number=q;
      this.solution=!this.second&&mode==='solution';
      this.reader=panel.querySelector('.reader');
      this.tools=panel.querySelector('.tools');
      const b=book(s), start=b.start[q-1];
      const end=DBForms.paper(s,q)?.end || (b.start[q]||b.pages+1)-1;
      const wholeBook=!exam && Edition.paper.wholeBook;
      const pages=this.solution ? range(b.items[q-1][1]) :
        wholeBook ? range(b.pages) : range(end-start+1).map(i=>start+i-1);
      this.first=pages[0];
      this.last=pages.at(-1);
      this.reader.onscroll=null;
      // 画像の読み込み前にも全ページの高さを確保し、開始位置のずれを防ぐ。
      const shape=this.solution?'':`aspect-ratio:${width}/${height}`;
      this.reader.innerHTML=`<div class="pages" style="width:${this.magnification}%">${pages.map(n=>
        `<div class="page" data-p="${n}" style="${shape}">
          <img draggable="false" loading="${this.solution||n===start?'eager':'lazy'}"
            src="${Edition.paper.image(s,n,this.solution?q:0)}" alt="${this.solution?'解答例':'問題冊子'} ${n}ページ">
          ${this.solution?'':shading(key(s),n)+`<svg data-page="${n}" viewBox="0 0 ${width} ${height}"></svg>`}
        </div>`).join('')}</div>`;
      this.reader.querySelectorAll('img').forEach(img=>{
        img.onerror=()=>{img.alt=Edition.paper.error};
      });
      this.reader.dataset.tool=s.done?'mouse':this.tool;
      this.toolbar(pages,start,end);
      if(this.solution){
        this.reader.scrollTo(0,0);
        return;
      }
      this.reader.querySelectorAll('svg').forEach(svg=>{
        repaint(svg,this.marks);
        svg.onpointerdown=e=>this.beginStroke(e);
      });
      this.firstPage=this.reader.querySelector('.page');
      if(!this.positions.has(q)){
        const pageHeight=this.firstPage.offsetHeight;
        // 旧履歴の scroll は冊子先頭からのピクセル位置をページ高で割った値。
        const saved=this.scroll[q];
        const y=Number.isFinite(saved)?saved*pageHeight/this.stride():start-1;
        this.positions.set(q,{x:0,y:y>=this.first-1&&y<this.last?y:start-1});
      }
      this.restorePosition();
      this.resize.observe(this.firstPage);
      this.resize.observe(this.reader);
      this.reader.onscroll=()=>this.remember();
    }

    toolbar(pages,start,end){
      const pagePicker=`<select id="${this.second?'otherPg':'pg'}" aria-label="移動先ページ" ${exam?'hidden':''}>${
        pages.map(n=>opt(n,`p.${n} ${book(s).start.includes(n)?pageSource(n):n>=start&&n<=end?'':'・'}`,start)).join('')}</select>`;
      const scale=this.magnification+'%';
      const slider=`<input type="range" class="zoom-slider" aria-label="拡大・縮小" min="${exam?50:60}" max="${exam?200:250}" step="10" value="${this.magnification}">`;
      this.tools.innerHTML=(this.solution?`<b>問${q}　${Edition.paper.solutionLabel}</b>${btn('問題に戻る','solution','mini outline')}`:pagePicker)+
        (exam?`<span class="zoom-controls">拡大・縮小${slider}<output class="scale">${scale}</output></span>`:
          `<span class="zoom-controls">${btn('−','less','sq','縮小')}${slider}${btn('＋','plus','sq','拡大')}${btn(scale,'fit','scale','幅に合わせる')}</span>`)+
        (this.solution||s.done?'':`<span class="pen-controls">${Object.entries(pens).map(([k,label])=>
          btn(icons[k]?ic(k):`<i class="dot ${k}"></i>`,'tool:'+k,'sq',label)).join('')}</span>
          <select id="${this.second?'otherWeight':'weight'}" aria-label="線の太さ">${[.5,1,2,3].map(w=>opt(w,w+'×',this.weight)).join('')}</select>
          ${exam?'':btn(ic('undo'),'undo','sq','1つ戻す')}
          ${btn(exam?'クリア':'消去','clear','mini',exam?'この画面の大問の書込みを消去':'表示ページの書込みを消去')}`);
      this.slider=this.tools.querySelector('.zoom-slider');
      this.slider.oninput=()=>this.setZoom(+this.slider.value);
      if(this.solution)return;
      this.picker=this.tools.querySelector('select');
      this.picker.onchange=()=>this.go(+this.picker.value);
      if(!s.done){
        this.setTool(this.tool);
        this.tools.querySelector('[aria-label="線の太さ"]').onchange=e=>{this.weight=+e.target.value};
      }
    }
    setTool(name){
      this.tool=name;
      this.reader.dataset.tool=name;
      for(const button of this.tools.querySelectorAll('[data-do^="tool:"]')){
        const selected=button.dataset.do==='tool:'+name;
        button.classList.toggle('selected',selected);
        button.setAttribute('aria-pressed',String(selected));
      }
    }
    stride(){
      const next=this.firstPage.nextElementSibling;
      return this.firstPage.getBoundingClientRect().height+(next?parseFloat(getComputedStyle(next).marginTop):0);
    }
    restorePosition(){
      if(!this.active||this.solution)return;
      const {x,y,page}=this.positions.get(this.number);
      this.step=this.stride();
      const top=(y-this.first+1)*this.step;
      this.reader.scrollTo(x*this.firstPage.offsetWidth,top);
      // 画面幅や端数の丸めで位置がずれる。復元による scroll で履歴を書き換えないようにする。
      this.lastTop=this.reader.scrollTop;
      this.lastHeight=this.reader.clientHeight;
      this.showPage(page??this.pageAt(top));
    }
    pageAt(top){
      const offset=top+Math.min(this.reader.clientHeight*.32,this.step*.5);
      return Math.min(this.last,this.first+Math.floor(offset/this.step));
    }
    showPage(n){
      this.positions.get(this.number).page=n;
      this.picker.value=n;
      if(this.second)this.panel.querySelector('.other-source').textContent=pageSource(n);
      else $('#sourceQ').textContent=pageSource(n);
    }
    remember(page){
      if(!this.active||this.solution||!this.firstPage.isConnected)return;
      if(this.step!==this.stride()||this.lastHeight!==this.reader.clientHeight){
        this.restorePosition();
        if(page===undefined)return;
      }
      const pos=this.positions.get(this.number);
      const {scrollTop,scrollLeft,clientHeight,scrollHeight}=this.reader;
      pos.x=scrollLeft/this.firstPage.offsetWidth;
      if(this.lastTop===scrollTop&&(page===undefined||page===pos.page))return;
      this.lastTop=scrollTop;
      // 最終ページの上端までスクロールできないときも、移動先やペンを置いたページを優先する。
      const visible=this.pageAt(scrollTop);
      const bottom=scrollTop>0&&scrollTop+clientHeight>=scrollHeight-1;
      this.showPage(page??(bottom?this.last:visible));
      pos.y=pos.page===visible?this.first-1+scrollTop/this.step:pos.page-1;
      const ratio=pos.y*this.step/this.firstPage.offsetHeight;
      if(this.scroll[this.number]!==ratio){
        this.scroll[this.number]=ratio;
        save();
      }
    }
    go(n){
      if(n<this.first||n>this.last||!Number.isInteger(n))return;
      this.reader.scrollTo(0,(n-this.first)*this.step);
      this.remember(n);
    }
    setZoom(value){
      this.slider.value=value;
      const percent=+this.slider.value;
      const pages=this.reader.querySelector('.pages');
      const relative=this.reader.scrollTop/pages.offsetHeight;
      if(this.solution)this.solutionZoom=percent;
      else this.zoom=percent;
      pages.style.width=percent+'%';
      this.tools.querySelector('.scale').textContent=percent+'%';
      if(this.solution)this.reader.scrollTop=relative*pages.offsetHeight;
      else this.restorePosition();
    }

    beginStroke(e){
      if(this.tool==='mouse'||s.done||e.button!==0||!e.isPrimary)return;
      e.preventDefault();
      const svg=e.currentTarget, page=+svg.dataset.page;
      this.remember(page);
      if(this.tool==='eraser'){
        const index=this.marks.indexOf(strokeByLine.get(e.target.closest('polyline')));
        if(index>=0){this.marks.splice(index,1);repaint(svg,this.marks);save()}
        return;
      }
      svg.setPointerCapture(e.pointerId);
      const point=v=>{
        const r=svg.getBoundingClientRect();
        return [Math.round((v.clientX-r.left)*width/r.width),Math.round((v.clientY-r.top)*height/r.height)];
      };
      const start=point(e);
      const mark={page,tool:this.tool,width:(this.tool==='yellow'?34:5)*this.weight,points:[start,start.slice()]};
      this.marks.push(mark);
      repaint(svg,this.marks);
      const line=svg.lastElementChild;
      svg.onpointermove=v=>{
        if(v.pointerId!==e.pointerId)return;
        const pt=point(v);
        if(v.shiftKey){pt[1]=start[1];mark.points=[start,pt]}
        else if(Math.hypot(pt[0]-mark.points.at(-1)[0],pt[1]-mark.points.at(-1)[1])>3)mark.points.push(pt);
        line.setAttribute('points',mark.points.join(' '));
      };
      svg.onlostpointercapture=()=>{
        svg.onpointermove=null;
        if(this.active&&!s.done)save(true);
      };
    }
    confirmClear(){
      const n=+this.picker.value;
      const scope=exam?'問'+this.number:'p.'+n;
      modal(scope+' の書込みを消去しますか？',
        '<p>'+(this.second?'別画面':'主画面')+'の'+(exam?'この大問':'表示ページ')+'だけを消去します。</p>',
        btn('戻る','cancel')+btn('消去する','erase:'+n+':'+(this.second?'second':'main'),'primary'));
    }
    erase(n,undo){
      if(n<this.first||n>this.last)return;
      if(undo){
        const i=this.marks.findLastIndex(mark=>mark.page===n);
        if(i<0){toast('このページに書込みはありません');return}
        this.marks.splice(i,1);
      }else{
        for(let i=this.marks.length-1;i>=0;i--){
          const page=this.marks[i].page;
          if(exam?page>=this.first&&page<=this.last:page===n)this.marks.splice(i,1);
        }
      }
      this.reader.querySelectorAll('svg').forEach(svg=>repaint(svg,this.marks));
      save();
    }
  }

  function openOther(){
    if(other.active){other.panel.focus({preventScroll:true});return}
    s.otherMarks??=[];
    s.otherScroll??={};
    const panel=document.createElement('section');
    panel.className='other-paper';
    panel.tabIndex=-1;
    panel.setAttribute('role','dialog');
    panel.setAttribute('aria-label','問題（別画面）');
    panel.innerHTML=`<header class="paper-title"><b>問題（別画面） <span class="other-source"></span></b>
      ${btn('大','paperSize:large','mini')+btn('標準','paperSize:normal','mini')+btn(ic('close'),'paperClose','sq','別画面を閉じる')}</header>
      <div class="tools"></div><div class="reader"></div>
      <footer>${btn('閉じる','paperClose','mini')}</footer>`;
    // 別画面でも問題と解答の分割幅（--split）を参照できるようにする。
    $('.space').append(panel);
    Floating.attach(panel,panel.querySelector('.paper-title'));
    other.render(panel);
    panel.focus({preventScroll:true});
  }
  function closeOther(){
    other.remember();
    other.resize.disconnect();
    other.panel.remove();
    $('[data-do="secondPaper"]')?.focus({preventScroll:true});
  }
  function reset(){
    main?.resize.disconnect();
    other?.resize.disconnect();
    other?.panel?.remove();
    main=new PaperView(false);
    other=new PaperView(true);
  }
  function render(){
    if(!canReview())mode='book';
    main.remember();
    main.render($('.paper'));
    if(other.active&&other.number!==q){other.remember();other.render(other.panel)}
  }
  function goTo(n){
    if(mode==='solution'){mode='book';render();drawNav()}
    main.go(n);
  }
  function action(act,v,z,el){
    const view=(el.closest('.other-paper')||z==='second')?other:main;
    switch(act){
      case 'source':goTo(+v);break;
      case 'solution':
        if(canReview()){mode=mode==='solution'?'book':'solution';render();drawNav()}
        break;
      case 'secondPaper':openOther();break;
      case 'paperClose':closeOther();break;
      case 'paperSize':
        for(const prop of ['width','height','left','top'])other.panel.style[prop]='';
        other.panel.classList.toggle('large',v==='large');
        break;
      case 'less':case 'plus':case 'fit':
        view.setZoom(act==='fit'?100:view.magnification+(act==='plus'?10:-10));
        break;
      case 'tool':if(!s.done&&Object.hasOwn(pens,v))view.setTool(v);break;
      case 'clear':if(!s.done)view.confirmClear();break;
      case 'erase':if(!s.done){view.erase(+v,false);dia.close()}break;
      case 'undo':if(!s.done)view.erase(+view.picker.value,true);break;
      default:return false;
    }
    return true;
  }
  return {render,goTo,action,reset};
})();
