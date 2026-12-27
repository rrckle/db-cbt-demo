'use strict';

// 各段階の終了時刻をミリ秒で保存し、画面の更新が遅れても次の開始時刻をずらさない。
const Session = (() => {
  const {duration} = Edition;
  const active = exam => exam?.stage==='b1' || exam?.stage==='b2';
  const subject = exam => exam.subjects[exam.stage==='b2' || exam.done ? 1 : 0];

  function create({id,y,created,start},subjects) {
    if(!Number.isFinite(start) || created>=start+duration.b1)return null;
    const exam={kind:'exam',id,y,created,start,stage:'wait',until:start,subjects};
    advance(exam,created);
    return exam;
  }

  function advance(exam,time,manual=false) {
    const initial=exam.stage;
    while(!exam.done) {
      const expired=time>=exam.until;
      if(!expired && !(manual && active(exam)))break;

      if(active(exam)){
        const current=subject(exam);
        current.done=expired ? exam.until : Math.max(current.since,time);
        current.ms=current.done-current.since;
        current.since=0;
        current.expired=expired;
        if(exam.stage==='b2'){
          exam.stage='complete';
          exam.until=exam.done=current.done;
        }else{
          exam.stage='break';
          exam.until=current.done+duration.break;
        }
      }else{
        exam.stage=exam.stage==='wait'?'b1':'b2';
        subject(exam).since=exam.until;
        exam.until+=duration[exam.stage];
      }
      // B-1の終了操作が休憩明けに届いても、B-2まで終了させない。
      manual=false;
    }
    return exam.stage!==initial;
  }
  return {create,active,subject,advance,duration};
})();
