'use strict';

// 旧形式の保存先を指定した場合だけ、履歴を開くときに新しいIDで複製する。元の履歴は残す。
const historyStore = (() => {
  const {current,legacy} = Edition.history;
  const newId = () => Date.now() + '-' + crypto.getRandomValues(new Uint32Array(2)).join('-');
  const strings = a => Array.isArray(a) && a.every(x => typeof x === 'string');
  const marks = value => Array.isArray(value) && value.every(m=>Array.isArray(m.points));
  const memoMarks = r => r.memoMarks===undefined || Array.isArray(r.memoMarks) &&
    r.memoMarks.every(m=>Number.isInteger(m.start)&&Number.isInteger(m.end)&&m.start>=0&&m.end>=m.start&&
      m.end<=r.memo.length && ['red','blue','yellow'].includes(m.color));
  const validBlock = b => ['attr', 'short', 'rel'].includes(b.type) && Array.isArray(b.rows) &&
    b.rows.every(row => strings(row) && row.length === (b.type === 'rel' ? 3 : 2));
  function validSubject(r) {
    if (!Edition.validSet(r.y) || ![1,2].includes(r.p) || !Number.isInteger(r.q) ||
        r.q < 0 || r.q > 4-r.p || !catalog[r.y+'-'+r.p]) return false;
    const qs = r.q ? [r.q] : Array.from({length:4-r.p}, (_,i)=>i+1);
    return qs.includes(r.current) && Array.isArray(r.selected) && r.selected.every(n=>qs.includes(n)) &&
      new Set(r.selected).size===r.selected.length && r.selected.length<=(r.q?1:3-r.p) &&
      (!r.entries || Object.keys(r.entries).every(n=>qs.map(String).includes(n))) &&
      Array.isArray(r.flags) && marks(r.marks) && (r.otherMarks===undefined || marks(r.otherMarks)) &&
      (r.otherScroll===undefined || r.otherScroll && typeof r.otherScroll==='object') && memoMarks(r) &&
      (r.inputMethod===undefined || ['roman','kana'].includes(r.inputMethod)) &&
      [r.scroll,r.notes,r.grades].every(v=>v && typeof v === 'object') && typeof r.memo === 'string' &&
      [r.ms,r.since,r.done ?? 0].every(t=>Number.isFinite(t)&&t>=0) && !(r.done&&r.since) &&
      qs.every(n=>DBForms.validEntries(r,n) && strings(r.entities[n]) && Array.isArray(r.answers[n]) && r.answers[n].length &&
        r.answers[n].every(a=>typeof a.text==='string' && Array.isArray(a.blocks) && a.blocks.every(validBlock)));
  }

  function validRecord(r){
    if(r.kind!=='exam')return validSubject(r);
    if(!['wait','b1','break','b2','complete'].includes(r.stage) ||
       !Number.isFinite(r.start) || !Number.isFinite(r.until) ||
       !Array.isArray(r.subjects) || r.subjects.length!==2)return false;
    if(!r.subjects.every((item,i)=>validSubject(item) && item.y===r.y && item.p===i+1 && !item.q &&
        !item.untimed))return false;
    const [a,b]=r.subjects;
    if(!!r.done!==(r.stage==='complete') || !!b.done!==!!r.done ||
       !!a.done!==['break','b2','complete'].includes(r.stage))return false;
    if(r.stage==='wait')return r.until===r.start && !a.since && !b.since;
    if(r.stage==='b1')return a.since===r.start && !b.since && r.until===r.start+Session.duration.b1;
    const start2=a.done+Session.duration.break;
    if(r.stage==='break')return r.until===start2 && !a.since && !b.since;
    if(r.stage==='b2')return b.since===start2 && !a.since && r.until===start2+Session.duration.b2;
    return r.until===r.done && r.done===b.done && !a.since && !b.since;
  }

  function list() {
    const items = [];
    let invalid = 0;
    try {
      for (const key of Object.keys(localStorage)) {
        const old = !!legacy && key.startsWith(legacy);
        if (!old && !key.startsWith(current)) continue;
        try {
          const raw = localStorage.getItem(key);
          const record = JSON.parse(raw);
          if (key !== (old ? legacy : current) + record.id || !/^[0-9-]+$/.test(record.id) ||
              !Number.isFinite(record.created) || !Number.isFinite(record.updated) || !validRecord(record)) {
            invalid++;
            continue;
          }
          items.push({id:old ? 'old-'+record.id : record.id, old, raw, record});
        } catch {
          invalid++;
        }
      }
    } catch {
      return {items, invalid, unavailable:true};
    }
    items.sort((a,b)=>b.record.updated - a.record.updated);
    return {items, invalid};
  }

  // 読み込み時か直近の保存時の文字列と比べる。別タブで変更・削除された履歴は上書きしない。
  let lastSavedRaw = null;
  function changed(record,eventKey){
    const key=current+record.id;
    if(eventKey!==null && key!==eventKey)return false;
    try{return localStorage.getItem(key)!==lastSavedRaw}
    catch{return true}
  }
  function open(entry) {
    lastSavedRaw = entry && !entry.old ? entry.raw : null;
    if (!entry) return newId();
    if (entry.old) return {...entry.record, id:newId(), legacy:true};
    return entry.record;
  }
  function write(record) {
    const key = current + record.id;
    const raw = JSON.stringify(record);
    if (localStorage.getItem(key) !== lastSavedRaw) return false;
    localStorage.setItem(key, raw);
    if (localStorage.getItem(key) !== raw) return false;
    lastSavedRaw = raw;
    return true;
  }
  function remove(entry) {
    if (!entry || entry.old || localStorage.getItem(current+entry.id) !== entry.raw) return false;
    localStorage.removeItem(current+entry.id);
    return true;
  }
  return {list, open, write, remove, changed};
})();
