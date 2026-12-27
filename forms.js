'use strict';

// 設問や欄の順序が変わっても、保存した入力を同じ欄に戻せるようにする。
// 定義は「教材ID-科目-大問」、各問の入力は「設問ID/欄ID」で引く。
const DBForms = (() => {
  const forms = new Map();
  function add(key, definition) {
    forms.set(key, definition);
  }
  const paper = (subject, question) => forms.get(`${subject.y}-${subject.p}-${question}`);
  function get(subject, question) {
    if (!subject.entries || subject.legacy) return null;
    return paper(subject,question);
  }
  const id = (part, field) => part.id + '/' + field.id;
  const number = part => '設問' + part.id.split('.').map((n,i)=>i?'（'+n+'）':n).join('');
  const dbTypes = ['rel','attr','schema','entity'];
  const lines = ['→','←','―'];
  const subtypes = ['◁','▷'];
  function lineOptions({many,subtype}){
    if(subtype==='only')return subtypes;
    return [...lines,...(many?['↔']:[]),...(subtype?subtypes:[])];
  }
  const roles = ['主キー','外部キー'];
  const triangle = value => value==='◁'||value==='▷';

  function validEntries(subject,n) {
    if(subject.entries===undefined)return true;
    if(!subject.entries || typeof subject.entries!=='object' || Array.isArray(subject.entries))return false;
    if(!Object.hasOwn(subject.entries,n))return true;
    const form=get(subject,n);
    const values=subject.entries[n];
    if(!form || !values || typeof values!=='object' || Array.isArray(values))return false;
    return Object.entries(values).every(([name,value])=>{
      if(name.split('/').length!==2)return false;
      const [section,key]=name.split('/');
      const field=form.parts.find(part=>part.id===section)?.fields.find(f=>f.id===key);
      if(!field)return false;
      if(field.type==='checks')return Array.isArray(value) && value.every(v=>typeof v==='string');
      if(!dbTypes.includes(field.type))return typeof value==='string';
      const width=columnNames(field).length;
      return Array.isArray(value) && value.length>=5 && value.every(row=>
        Array.isArray(row) && row.every(v=>typeof v==='string') &&
        (row.length===width||field.subtype&&triangle(row[1])&&row.length===width+1));
    });
  }

  function select(values, current, attrs) {
    const choices = new Set(['', ...values]);
    if (current) choices.add(current); // 候補を変えても保存済みの値は残す。
    return `<select ${attrs} title="${esc(current)}">${[...choices].map(v=>opt(v,v,current)).join('')}</select>`;
  }
  function columnNames({type,ends}) {
    if (type==='rel' && ends) return ['エンティティタイプ1','対応関係','エンティティタイプ2','左端','右端'];
    if (type==='entity') return ['エンティティタイプ名'];
    if (type==='rel') return ['エンティティタイプ1','対応関係','エンティティタイプ2'];
    return type==='schema' ? ['関係名','属性名・列名','役割'] : ['属性名・列名','役割'];
  }
  // 保存時の先頭3列は共通。両端の記号があるときは、表示時だけ接続線の左右に挟む。
  const displayed = (field,cols) => field.ends ? [0,3,1,4,2].map(i=>cols[i]) : cols;
  function rowHtml(form,field,row,index,locked) {
    const columns=columnNames(field);
    const cells=columns.map((heading,col)=>{
      const attrs=`aria-label="${esc(field.label)}　${heading} ${index+1}" data-row="${index}" data-col="${col}"`;
      const value=row?.[col] || '';
      if (field.type==='rel' || heading==='役割') {
        const options = heading==='役割' ? roles :
          col===1 ? lineOptions(field) : col>=3 ? ['○','●'] : field.candidates;
        return select(options,value,attrs + (locked?' disabled':''));
      }
      return `<input type="text" ${attrs} value="${esc(value)}" ${locked?'readonly':''}>`;
    });
    const axis=field.subtype ? `<label class="axis" ${triangle(row?.[1])?'':'hidden'}>
      切り口（任意）<input type="text" data-axis="${index}" aria-label="${esc(field.label)}　切り口 ${index+1}"
      placeholder="同じ△には同じ記号を入力" value="${esc(row?.[columns.length])}" ${locked?'readonly':''}></label>` : '';
    return `<div class="cells ${field.type}">${displayed(field,cells).join('')}${axis}</div>`;
  }
  function grid(form,field,rows,locked) {
    const header=displayed(field,columnNames(field)).map(x=>`<small>${x}</small>`).join('');
    // 解答の数を推測できないように、どの問題も最初は5行にそろえる。
    const size = locked ? rows.length : Math.max(5,rows.length);
    const cells=Array.from({length:size},(_,i)=>{
      if (locked && !rows[i]?.some(Boolean)) return '';
      return rowHtml(form,field,rows[i],i,locked);
    }).join('');
    const help=[];
    if(field.from)help.push(form.figures[field.figure].names.length
      ?'入力した名称も左右の候補に加わります。':'先に入力した名称が左右の候補になります。');
    if(field.many)help.push('↔ は多対多です。');
    if(field.ends)help.push('左右の端の○・●も指定できます。');
    if(field.subtype)help.push('◁ は左、▷ は右がスーパータイプです。');
    const note=help.length?'<small>紙面補助　'+help.join('')+'</small>':'';
    return `${note}<div class="db-grid${field.ends?' with-ends':''}"><div class="cells ${field.type}">${header}</div>${cells || '<small>未入力</small>'}</div>`;
  }

  const sources = field => field.from ? [].concat(field.from) : [];
  function withCandidates(form,field,values) {
    if(field.type!=='rel')return field;
    const additions=sources(field).flatMap(key=>{
      const entry=values?.[key];
      return typeof entry==='string' ? [entry.trim()] : (entry||[]).map(row=>row[0].trim());
    }).filter(Boolean);
    return {...field,candidates:[...form.figures[field.figure].names,...additions]};
  }
  function scalar(field,value,locked) {
    const label=esc(field.label);
    if(field.type==='single'){
      const buttons=field.options.map(option=>`<button type="button" data-do="single" data-option="${esc(option)}"
        aria-pressed="${value===option}" ${locked?'disabled':''}>${esc(option)}</button>`);
      return `<div class="choices" role="group" aria-label="${label}">${buttons.join('')}</div>`;
    }
    if(field.type==='checks'){
      const checks=field.options.map(label=>`<label><input type="checkbox" value="${esc(label)}"
        ${value?.includes(label)?'checked':''} ${locked?'disabled':''}>${esc(label)}</label>`);
      return `<div class="checks" role="group" aria-label="${esc(field.label)}">${checks.join('')}</div>`;
    }
    if(field.type==='list'){
      return select(field.options,value,`aria-label="${label}" ${locked?'disabled':''}`);
    }
    if(field.type==='sql' || field.type==='long')return Editor.multiline(field,value||'',locked);
    const mode=field.type==='number'?'inputmode="decimal"':'';
    const max=field.max?`<small>上限 ${field.max} 字</small>`:'';
    const hint=field.hint&&!locked?`<small>${esc(field.hint)}</small>`:'';
    return `<div class="line-entry"><input type="text" ${mode} aria-label="${label}" value="${esc(value)}"
      ${locked?'readonly':''}>${max}${hint}</div>`;
  }
  function fieldHtml(subject,n,form,part,field) {
    const name=id(part,field);
    const value=subject.entries[n]?.[name];
    const locked=!!subject.done;
    const body=dbTypes.includes(field.type)
      ? grid(form,withCandidates(form,field,subject.entries[n]),value||[],locked)
      : scalar(field,value,locked);
    return `<div class="form-field kind-${field.type}" data-entry="${esc(name)}">
      <div class="field-caption">${esc(field.label)}</div>${body}
    </div>`;
  }
  function render(subject,n) {
    const form=get(subject,n);
    if(!form) return '';
    return form.parts.map(part=>`<article class="form-part" data-part="${esc(part.id)}">
      <div class="row between">
        <h3>${number(part)}${part.title?'　'+esc(part.title):''}</h3>
        <div class="row">
          ${part.ref&&part.ref!==part.page?btn('図表 p.'+part.ref,'source:'+part.ref,'mini outline'):''}
          ${btn('p.'+part.page,'source:'+part.page,'mini flat','問題の'+part.page+'ページへ')}
        </div>
      </div>
      ${part.fields.map(field=>fieldHtml(subject,n,form,part,field)).join('')}
    </article>`).join('');
  }

  function refreshCandidates(form,values,source) {
    for(const part of form.parts) {
      for(const field of part.fields.filter(f=>sources(f).includes(source))) {
        const options=withCandidates(form,field,values).candidates;
        const holder=document.querySelector('[data-entry="'+CSS.escape(id(part,field))+'"]');
        for(const el of holder.querySelectorAll('select[data-col="0"],select[data-col="2"]')) {
          const old=el.value;
          el.innerHTML=[...new Set(['',...options,old])].map(v=>opt(v,v,old)).join('');
        }
      }
    }
  }

  function input(subject,n,control,composing=false) {
    const holder=control.closest('[data-entry]');
    if(!holder || subject.done) return false;
    const form=get(subject,n);
    const name=holder.dataset.entry;
    const [section,key]=name.split('/');
    const part=form?.parts.find(part=>part.id===section);
    const field=part?.fields.find(f=>f.id===key);
    if(!field) return false;
    if(['long','sql'].includes(field.type)&&!control.hasAttribute('data-answer'))return false;
    const answers=subject.entries[n] ??= {};
    if(field.type==='single'){
      const selected=control.dataset.option;
      if(!field.options.includes(selected))return false;
      const value=answers[name]===selected?'':selected;
      answers[name]=value;
      for(const button of holder.querySelectorAll('[data-option]')){
        button.setAttribute('aria-pressed',String(button.dataset.option===value));
      }
      return true;
    }
    if(!dbTypes.includes(field.type)){
      if(!composing&&field.max&&['text','number'].includes(field.type)){
        const chars=[...control.value];
        if(chars.length>field.max)control.value=chars.slice(0,field.max).join('');
      }
      answers[name]=field.type==='checks'
        ? [...holder.querySelectorAll('input:checked')].map(c=>c.value)
        : control.value;
      if(field.type==='text'&&!composing)refreshCandidates(form,answers,name);
      return true;
    }
    const blank=()=>Array(columnNames(field).length).fill('');
    const rows=answers[name] ??= Array.from({length:5},blank);
    const {row,col,axis}=control.dataset;
    if(field.subtype && axis!==undefined){
      if(!triangle(rows[axis][1]))return false;
      rows[axis][columnNames(field).length]=control.value;
      return true;
    }
    rows[row][col]=control.value;
    if(field.subtype && col==='1'){
      const group=holder.querySelector('[data-axis="'+row+'"]');
      group.closest('label').hidden=!triangle(control.value);
      if(!triangle(control.value)){
        group.value='';
        rows[row].length=columnNames(field).length;
      }
    }
    if(control.tagName==='SELECT')control.title=control.value;
    if(field.type==='entity'&&!composing)refreshCandidates(form,answers,name);
    if(+row===rows.length-1 && control.value) {
      const grid=holder.querySelector('.db-grid');
      for(let i=0;i<5;i++){
        grid.insertAdjacentHTML('beforeend',rowHtml(form,withCandidates(form,field,answers),null,rows.length,false));
        rows.push(blank());
      }
    }
    return true;
  }
  function filled(subject,n,part) {
    return part.fields.some(field=>{
      const value=subject.entries[n]?.[id(part,field)];
      if(dbTypes.includes(field.type))return value?.some(row=>row.some(x=>x.trim()));
      return Array.isArray(value) ? value.length>0 : !!value?.trim();
    });
  }
  function exportLines(subject,n) {
    const form=get(subject,n);
    if(!form) return [];
    const lines=[];
    for(const part of form.parts) {
      lines.push('',number(part));
      for(const field of part.fields) {
        const value=subject.entries[n]?.[id(part,field)];
        lines.push(field.label);
        if(dbTypes.includes(field.type)){
          const width=columnNames(field).length;
          for(const row of value||[]){
            if(!row.some(Boolean))continue;
            const line=displayed(field,row.slice(0,width)).join('　');
            lines.push(row[width]?line+'　切り口 '+row[width]:line);
          }
        }else lines.push(Array.isArray(value)?value.join('、'):value||'');
      }
    }
    return lines;
  }
  return {add,paper,get,render,input,filled,number,exportLines,validEntries};
})();
