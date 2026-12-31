// Ranking and price logic, kept apart from the page so that it can be tested alone.
const Engine={
 norm:s=>String(s||'').toLowerCase().replace(/[׳’`]/g,"'").replace(/[״”“]/g,'"').replace(/[-–־_]/g,' ').replace(/\s+/g,' ').trim(),
 // Whole-word match; a Hebrew word may carry one prefix letter (ב, ל, מ, ה, ו).
 has(t,w){t=this.norm(t);w=this.norm(w);if(!w)return false;const e=w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');return new RegExp('(^|[\\s,./])[בלמהו]?'+e+'(?=$|[\\s,./!?])').test(t)},
 store(D,q){let best=null,len=0;for(const s of D.stores)for(const a of[s.n,...s.a])if(a.length>len&&this.has(q,a)){best=s;len=a.length}return best},
 cat(D,S){if(S.cat)return S.cat;if(!String(S.q||'').trim())return'';const s=this.store(D,S.q);if(s)return s.c;
  let best='',len=0;for(const c of D.cats)for(const k of c.kw.split(' ')){const w=k.replace(/-/g,' ');if(w.length>len&&this.has(this.norm(S.q),w)){best=c.id;len=w.length}}return best||'other'},
 tiers(v,amt,from=0){let save=0,pos=0,left=amt;for(const[size,p]of v){const free=Math.max(0,pos+size-Math.max(pos,from)),u=Math.min(free,left);save+=u*p;left-=u;pos+=size}return{save,over:left}},
 calc(b,amt,c){const r=b.rule;switch(r.t){
  case'tiers':{const from=c.loaded[b.card]||0,x=this.tiers(r.v,amt||1,from);return amt?{save:x.save,smax:x.save,over:x.over}:{save:0,pct:x.save,max:x.save}}
  case'pct':return amt?{save:amt*r.v,smax:amt*r.v}:{save:0,pct:r.v,max:r.v};
  case'range':return amt?{save:amt*r.min,smax:amt*r.max}:{save:0,pct:r.min,max:r.max};
  case'points':return{save:amt?Math.min(r.off,amt):r.off};
  case'rate':return{save:c.pts==null?0:Math.floor(Math.min(Math.floor(c.pts/r.pts)*r.off,(amt||0)*r.cap)/r.off)*r.off};
  default:return{save:0}}},
 rank(D,c){const store=this.store(D,c.q),cat=this.cat(D,c),topic=Object.keys(D.topics||{}).find(t=>D.topics[t].split(' ').some(w=>this.has(c.q,w))),sure=[],cond=[],info=[],other=[];
  for(const b of D.benefits){if(!c.on(b.card)||(b.axh&&!c.axh)||!b.cats.includes(cat)||(topic&&cat==='trip'&&b.topic&&b.topic!==topic))continue;
   const listed=b.stores&&store&&b.stores.includes(store.n);let st='sure',why='';
   if(b.stores&&!listed){if(b.open){st='cond';why=b.soft}else if(store)continue;else{other.push({b,st:'other',why:'רק ב'+b.stores[0],...this.calc(b,c.amt,c)});continue}}
   else if(b.flag==='yellow'){if(store){if(store.y===0)continue;if(store.y===2){st='cond';why='המקורות חלוקים, בדוק לפני טעינה'}}else{st='cond';why='אם החנות ברשימה'}}
   else if(b.soft&&!listed&&!(topic&&b.topic===topic&&topic!=='pack')){st='cond';why=b.soft}
   const need=b.rule.pts;if(need){if(c.pts==null){if(st==='sure')st='cond';why=[why,`אם יש לך ${need} נקודות`].filter(Boolean).join(' · ')}else if(c.pts<need){info.push({b,st:'info',why:`חסרות ${need-c.pts} נקודות`,save:0});continue}else why=`${need} נקודות`}
   if(b.minspend&&c.amt&&c.amt<b.minspend){info.push({b,st:'info',why:`מקנייה של ${b.minspend} ₪`,save:0});continue}
   if(b.rule.monthly)why=`מ-${b.rule.monthly} ₪ בחודש`;
   const r={b,st,why,...this.calc(b,c.amt,c)};
   if(b.rule.t==='tiers'&&(c.amt?r.save:r.pct)<=0){info.push({...r,st:'info',why:'ניצלת את התקרה החודשית'});continue}
   (b.rule.t==='info'||(b.rule.t==='rate'&&!r.save)?info:st==='sure'?sure:cond).push(r)}
  const val=r=>c.amt?r.save:r.pct!=null?r.pct*1000:r.save,by=(a,b)=>val(b)-val(a);sure.sort(by);cond.sort(by);info.sort((a,b)=>(b.b.top||0)-(a.b.top||0));
  const all=[...sure,...cond,...info],win=all.length&&all[0].st!=='info'?all[0]:null;
  return{store,cat,win,all,rest:win?all.slice(1):all,other}},
 // Price written inside the sentence: "ב-600", "עד 600", "600 שקל". Model numbers such as "אייפון 17" stay out.
 amount(q){const t=this.norm(q).replace(/(\d),(?=\d{3})/g,'$1');const m=t.match(/(\d+(?:\.\d+)?)\s*(?:₪|ש"ח|שח|שקל)/)||t.match(/(?:^|\s)(?:ב|עד|בערך|סביב)\s*(\d{2,6})(?=$|[\s,.])/)||t.match(/^\s*(\d{1,6}(?:\.\d+)?)\s*$/);return m?+m[1]:0},
 // One group per club, in the order of its best benefit.
 groups(D,R){const G=[];const L=R.cat==='flight'?[...R.all].sort((a,b)=>(a.b.p||99)-(b.b.p||99)):R.all;for(const r of L){const club=D.cards.find(c=>c.id===r.b.card).club;let g=G.find(x=>x.club===club);if(!g)G.push(g={club,items:[]});g.items.push(r)}return G},
 // Whole days between a "YYYY-MM-DD" string and today; null when it cannot be read.
 age(s,now=new Date()){const m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(s||'');return m?Math.max(0,Math.round((new Date(now.getFullYear(),now.getMonth(),now.getDate())-new Date(+m[1],m[2]-1,+m[3]))/864e5)):null},
 // Every way to pay for one offer. All sums are in shekels.
 ways(D,o,c){const rate=o.cur==='USD'?D.usd:1,base=o.price*rate,ship=(o.ship||0)*rate,tot=base+ship,st=this.store(D,o.store),B=id=>D.benefits.find(b=>b.id===id&&c.on(b.card)),L=[];
  const fx=(o.abroad||o.cur==='USD')&&B('hfx');L.push({card:fx?fx.card:null,b:fx||null,save:0,st:'sure',final:tot});
  const add=(b,save,sure,why,x)=>{if(b&&save>=1)L.push({card:b.card,b,save,st:sure?'sure':'cond',why,final:tot-save,...x})};
  const y=B('hy');if(y&&st&&st.y&&!(st.x||[]).includes(c.kind)){const from=c.loaded.hy||0,t=this.tiers(y.rule.v,tot,from);add(y,t.save,st.y===1,st.y===1?'':'אם החנות מכבדת את הכרטיס',{load:tot-t.over,rest:t.over})}
  const h=B('ht');if(h&&c.kind==='food'){const t=this.tiers(h.rule.v,tot,c.loaded.ht||0);add(h,t.save,false,'אם המסעדה ברשימה',{load:tot-t.over,rest:t.over})}
  if(st)for(const b of D.benefits){if(!c.on(b.card)||!(b.stores||[]).includes(st.n))continue;const r=b.rule;
   if(r.t==='pct')add(b,base*r.v,!r.monthly||base>=r.monthly,r.monthly?`מקנייה של ${r.monthly} ₪ בחודש`:'',{back:r.back});
   if(r.t==='range')add(b,base*r.min,true,'');
   if(r.t==='points'&&(!b.minspend||base>=b.minspend))add(b,Math.min(r.off,base),c.pts!=null&&c.pts>=r.pts,`אם יש לך ${r.pts} נקודות`);
   if(r.t==='rate'&&c.pts)add(b,Math.floor(Math.min(Math.floor(c.pts/r.pts)*r.off,base*r.cap)/r.off)*r.off,true,'')}
  const f=B('fly');if(f&&st?.n==='Express Fly'&&c.pts){const F=D.flights;add(f,Math.min(base,Math.floor(c.pts/(c.axh?F.ptsHever:F.pts))*F.off*D.usd),true,'')}
  return{base,ship,tot,store:st,L:L.sort((a,b)=>a.final-b.final)}},
 // The one recommendation, what could still beat it, and the rest from cheap to dear.
 decide(D,res,c,now){const seen={},all=[];for(const o of res.offers||[]){const price=+o.price,s=String(o.store||'').trim();if(!(price>0)||!s||!/^https:\/\//.test(o.url||''))continue;const O={...o,price,store:s,ship:Math.max(0,+o.ship||0),cur:o.cur==='USD'?'USD':'ILS'},w=this.ways(D,O,{...c,kind:res.kind}),age=this.age(O.seen,now),old=age==null||age>30,near=O.fit==='near';
   for(const st of['sure','cond']){const p=w.L.find(x=>x.st===st);if(!p||(st==='cond'&&p.final>=(w.L.find(x=>x.st==='sure')?.final??1e9)))continue;const k=s+'|'+(O.item||'')+'|'+st;const e={o:O,...w,...p,age,old,near,st};const z=seen[k],A=x=>x.age??999;if(!z||(z.old&&!e.old)||(z.old===e.old&&(A(e)<A(z)||(A(e)===A(z)&&z.final>e.final)))){if(seen[k])all.splice(all.indexOf(seen[k]),1);seen[k]=e;all.push(e)}}}
  all.sort((a,b)=>a.final-b.final);const win=all.find(e=>e.st==='sure'&&!e.old&&!e.near)||all.find(e=>e.st==='sure'&&!e.near)||all.find(e=>e.st==='sure')||null;
  const maybe=win&&all.find(e=>e!==win&&e.age!=null&&e.age<=60&&!e.near&&e.final<win.final*.98)||null,rest=[],used=new Set([win,maybe]);for(const e of [...all.filter(e=>!e.old),...all.filter(e=>e.old)])if(!used.has(e)&&e.st==='sure'&&e.o!==win?.o&&rest.length<4)rest.push(e);
  return{win,maybe,rest,n:all.length}},
 // The request for live prices. Also used by the app's server.
 prompt(D,turns,isOn,today){const on=x=>D.stores.filter(x).map(s=>s.n).join(', '),L=[];if(isOn('hy'))L.push('הנחה של 20-30% בכרטיס נטען בחנויות: '+on(s=>s.y));if(isOn('kr'))L.push('הנחה של 6% ומעלה: '+D.benefits.find(b=>b.id==='kr').stores.join(', '));if(isOn('ax'))L.push('הטבות נקודות: KSP, סופר-פארם, TERMINAL X, קרפור');if(isOn('hc'))L.push('רמי לוי, קרפור: 5-7%');
 return`היום ${today}. אתה מנוע השוואת מחירים לצרכן בישראל. מצא איפה הכי זול לקנות, עם מחירים אמיתיים מחיפוש ברשת.
הבקשה: "${turns[0]}"${turns.slice(1).map(t=>`\nהבהרה: "${t}"`).join('')}
איך להבין: תאריך כמו "16 לראשון" הוא 16 בינואר הקרוב. אם חסר פרט, בחר את האפשרות הסבירה והעדכנית ביותר ורשום אותה ב-what. טיסה בלי תאריך חזרה: כיוון אחד מתל אביב, נוסע 1. מתנה או פרחים בלי פירוט: בחר 3-5 מוצרים אמיתיים ומתאימים בטווח 100-300 ₪, מחנויות שונות.
חפש קודם את המחיר הזול בשוק (זאפ, KSP, באג, אתרי החנויות, רשתות מוזלות), ואז את אותו מוצר בדיוק בחנויות שבהן יש לקונה הנחה, כי אחרי ההנחה הן עשויות להיות הזולות:
${L.join('\n')}
כללים: מחיר מלא כולל מע"מ, לפני הנחות המועדון שלי. אותו דגם ונפח בכל ההצעות. בהזמנה מחו"ל כלול מע"מ ומכס, ואם לא ידוע ציין זאת ב-tag. אל תמציא מחיר, קישור או תאריך. seen הוא התאריך שבו המחיר פורסם או נבדק לפי המקור, ואם לא ידוע השאר ריק. העדף מחירים מהשבועיים האחרונים. url הוא הדף שבו מופיע המחיר, עדיף דף המוצר בחנות. fit הוא near כשהמחיר הוא לתאריך אחר, טווח או הערכה. בטיסות store הוא חברת התעופה או האתר המוכר, וב-tag כתוב ישירה או עצירה ומה כוללת הכבודה.
החזר JSON בלבד, בלי טקסט נוסף: {"what":"מה בדיוק חיפשת, עד 8 מילים","kind":"phone|computer|flight|food|flowers|gift|other","flight":{"to":"קוד שדה","out":"YYYY-MM-DD","back":""} או null,"offers":[{"store":"","item":"שם קצר","price":0,"cur":"ILS או USD","ship":0,"abroad":false,"tag":"יבוא רשמי, יבוא מקביל, או תנאי חשוב, עד 6 מילים","seen":"YYYY-MM-DD","fit":"exact או near","url":"https://..."}],"alts":["עד 3 הבהרות קצרות שהקונה עשוי לרצות, עד 4 מילים כל אחת"],"tip":"עצה אחת קצרה שמשנה את ההחלטה, או ריק"}. עד 8 הצעות. בעברית.`},
 // Which everyday purchase (movie, massage, flowers...) a sentence is about.
 group(D,q){let best='',len=0;for(const g in D.groups||{})for(const k of D.groups[g].kw.split(' ')){const w=k.replace(/-/g,' ');if(w.length>len&&this.has(q,w)){best=g;len=w.length}}
  const st=this.store(D,q);return best&&st&&!['food','trip','show'].includes(st.c)&&!(best==='flowers')&&st.n.length>len?'':best},
 // The same purchase in every club the person holds, cheapest first. A point counts at its KSP value (10 shekels for 120), so points are not free.
 compare(D,g,c,now=new Date()){const PV=10/120,L=[],day=s=>{const a=s&&s.split('-');return a?new Date(+a[0],a[1]-1,+a[2]):null},today=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  for(const d of D.deals||[]){if(d.g!==g||!c.on(d.card))continue;if(c.v&&d.v&&d.v!==c.v)continue;if(c.by&&(d.area||d.place)!==c.by&&d.area!=='כל הארץ')continue;const u=day(d.until);if(d.pts&&c.pts!=null&&c.pts<d.pts)continue;
   L.push({d,price:d.price,was:d.was,worth:d.price+(d.pts?d.pts*PV/(d.min||1):0),sure:!d.why,gone:!!(u&&u<today)})}
  const amt=c.amt||D.groups[g].amt;for(const d of D.offs||[]){if(d.g!==g||!c.on(d.card))continue;let save=0,load=0,rest=0;
   if(d.tiers){const b=D.benefits.find(b=>b.id===d.tiers);if(!b)continue;const t=this.tiers(b.rule.v,amt,c.loaded[d.card]||0);save=t.save;load=amt-t.over;rest=t.over}else if(d.face){if(amt<d.face)continue;save=d.face-d.price}else save=amt*d.off;
   if(save>=1)L.push({d,price:amt-save,was:amt,worth:amt-save,sure:!d.why||!!d.tiers||!!d.face,load,rest,save})}
  L.sort((a,b)=>a.gone-b.gone||b.sure-a.sure||a.worth-b.worth||a.price-b.price);const win=L[0]||null;
  return{win,amt:D.groups[g].amt?amt:0,rest:L.slice(1).sort((a,b)=>a.gone-b.gone||a.worth-b.worth),all:L}},
 // What to offer unasked: the best sure price for each place in the kinds of purchase a person likes, from the cards they hold. Ending soon first, then the biggest discount, taking turns between the kinds.
 feed(D,on,likes,now=new Date(),n=10){const day=d=>{const a=d.split('-');return Math.round((new Date(+a[0],a[1]-1,+a[2])-new Date(now.getFullYear(),now.getMonth(),now.getDate()))/864e5)},Q=likes.filter(g=>D.groups[g]).map(g=>{const v=(D.deals.find(d=>d.g===g&&d.v)||{}).v,P=new Set;
  return this.compare(D,g,{on,loaded:{},pts:null,amt:0,v},now).all.filter(x=>x.sure&&!x.gone&&!P.has(x.d.place)&&P.add(x.d.place)).map(x=>({g,x,key:[g,x.d.card,x.d.place,Math.round(x.price)].join('|'),end:x.d.until?day(x.d.until):999,off:x.price?(x.was?1-x.price/x.was:0):1})).sort((a,b)=>(a.end>14)-(b.end>14)||(a.end<=14?a.end-b.end:b.off-a.off))});
  const R=[];for(let i=0;i<30&&R.length<n;i++)for(const L of Q)if(L[i]&&R.length<n)R.push(L[i]);return R},
 // Reads a gift voucher out of a pasted message: name, amount, code, extra code, expiry and link. Whatever it cannot find stays empty.
 voucher(t){t=String(t||'').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'').slice(0,3000);const url=(t.match(/https:\/\/[^\s<>"']+/)||[''])[0].replace(/[).,]+$/,'');let r=t.replace(/https?:\/\/\S+/g,' ');
  const V=[['BuyMe',/buy\s?me|ביימי|באיימי/i],['תו הזהב',/תו הזהב/],['התו המלא',/התו המלא/],['Dream Card',/dream\s?card|דרים קארד/i],['גיפט קארד עזריאלי',/עזריאלי|azrieli/i],['קניוני עופר',/עופר|ofer/i],['נופשונית',/נופשונית/],['גולד קארד',/gold\s?card|גולד קארד/i],['מקס גיפט קארד',/max\s?gift|מקס גיפט/i],['ישראכרט גיפט קארד',/ישראכרט/],['שופרסל',/שופרסל/],['סינמה סיטי',/סינמה סיטי|cinema city/i],['הוט סינמה',/הוט סינמה|hot cinema/i],['פלאנט',/פלאנט|planet/i],['ספא',/ספא|מסאז|עיסוי/],['גיפט קארד',/gift\s?card|גיפט\s?קארד/i]];
  const name=(V.find(v=>v[1].test(t))||[''])[0];
  const D=[];r=r.replace(/(\d{1,2})[./-](\d{1,2})[./-](20\d\d|\d\d)(?!\d)|(20\d\d)-(\d\d)-(\d\d)/g,(m,d,mo,y,Y,M,G,i)=>{const a=Y?[+Y,+M,+G]:[y.length===2?2000+ +y:+y,+mo,+d];if(a[1]>=1&&a[1]<=12&&a[2]>=1&&a[2]<=31)D.push({s:a[0]+'-'+String(a[1]).padStart(2,'0')+'-'+String(a[2]).padStart(2,'0'),k:/תוקף|בתוקף|עד|valid|exp/i.test(r.slice(Math.max(0,i-22),i))});return' | '});
  const exp=(D.filter(d=>d.k).pop()||(D.length===1?D[0]:null)||{s:''}).s;
  const A=[];r=r.replace(/(\d[\d,]*(?:\.\d{1,2})?)\s*(?:₪|ש["״'׳]*ח(?![א-ת])|שקל(?:ים)?|NIS|ILS)|₪\s*(\d[\d,]*(?:\.\d{1,2})?)/gi,(m,a,b,i)=>{A.push({n:parseFloat((a||b).replace(/,/g,'')),k:/יתר|נותר|balance/i.test(r.slice(Math.max(0,i-22),i))?2:/בסך|סכום|שווי|על סך|value/i.test(r.slice(Math.max(0,i-16),i))?1:0});return' | '});
  A.sort((a,b)=>b.k-a.k);const amt=A.length&&A[0].n>0&&A[0].n<100000?A[0].n:null;
  let pin='';r=r.replace(/(cvv|cvc|pin|קוד סודי|קוד אימות|סיסמה|3 ספרות)[^\dא-ת\n]{0,8}(\d{3,6})(?!\d)/i,(m,a,b)=>{pin=b;return' | '});
  r=r.replace(/(?<!\d)(?:\*\d{4}|1[-\s]?[78]00[-\s]?\d{3}[-\s]?\d{3}|(?:\+972[-\s]?|0)(?:5\d|[23489]|7\d)[-\s]?\d{3}[-\s]?\d{4})(?!\d)/g,' | ');
  const ok=c=>{const n=c.replace(/[^A-Za-z0-9]/g,'');return n.length>=5&&n.length<=32&&/\d/.test(n)},T='([A-Za-z0-9]+(?:-[A-Za-z0-9]+)+|(?=[A-Za-z]*\\d)[A-Za-z0-9]+(?: (?=[A-Za-z]*\\d)[A-Za-z0-9]+)*)';
  let code='';for(const m of r.matchAll(new RegExp('(?:קוד|מספר|ברקוד|שובר|כרטיס|code|voucher)[^A-Za-z0-9|\\n]{0,24}[:\\s-]\\s*\\n?\\s*'+T,'gi')))if(ok(m[1])){code=m[1];break}
  if(!code)code=[...r.matchAll(new RegExp(T,'g'))].map(m=>m[1].trim()).filter(ok).sort((a,b)=>b.replace(/\D/g,'').length-a.replace(/\D/g,'').length)[0]||'';
  return{name,amt,code:code.trim(),pin,exp,url}}};
if(typeof module!=='undefined')module.exports=Engine;
