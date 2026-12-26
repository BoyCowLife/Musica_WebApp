'use strict';
/* PARTI COMUNI: preferenze, navigazione, timer, audio, piano, motore dei quiz */
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const IS_IOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
/* Safari su iPhone non ha il MIDI, ma alcuni browser lo aggiungono (per esempio MIDIWeb Browser) */
const canMidi=()=>!IS_IOS||typeof navigator.requestMIDIAccess==='function';

const DEFAULTS={notation:'C',trScale:'RANDOM',trLevel:'STD',trInput:'auto',trMidi:'',trMic:'',trVoice:'',tts:false,
  cal:IS_IOS?{vol:.05,stab:4,cool:700,sil:.8}:{vol:.015,stab:3,cool:500,sil:.8},
  bpm:80,secs:15,chMode:'maj',chType:'full',chDir:'normal',inKind:'scale',inScale:'RANDOM',inExt:false,
  scKind:'grado',scScale:'C',scSig:'mixed',scRoot:'C',scStep:'7',spider:'3',master:'3'};
let prefs={...DEFAULTS};
try{prefs={...DEFAULTS,...JSON.parse(localStorage.getItem('musica-webapp')||'{}')}}catch(_){}
const save=()=>{try{localStorage.setItem('musica-webapp',JSON.stringify(prefs))}catch(_){}};

/* Timer che si annullano da soli quando si esce da una sessione */
const timers=new Set();
const later=(f,ms)=>{const t=setTimeout(()=>{timers.delete(t);f()},ms);timers.add(t);return t};
let keyHandler=null;
document.addEventListener('keydown',e=>{if(keyHandler&&!e.ctrlKey&&!e.metaKey&&!e.altKey)keyHandler(e)});

const view=$('#view');
function screen(html,session){
  document.body.classList.toggle('in-session',!!session);
  view.innerHTML=html; syncSegs(); window.scrollTo(0,0);
}
function toast(t){const el=$('#toast');el.textContent=t;el.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove('on'),1500)}

/* Campi collegati alle preferenze */
const seg=(key,label,opts)=>`<div class="field"><span id="l-${key}">${label}</span><div class="seg" data-key="${key}" role="group" aria-labelledby="l-${key}">${opts.map(([v,t])=>`<button type="button" data-val="${v}">${t}</button>`).join('')}</div></div>`;
const sel=(key,label,opts)=>`<div class="field"><label for="f-${key}">${label}</label><select id="f-${key}" data-pref="${key}">${opts.map(([v,t])=>`<option value="${v}"${String(prefs[key])===v?' selected':''}>${t}</option>`).join('')}</select></div>`;
const check=(key,label)=>`<label class="check"><input type="checkbox" data-pref="${key}"${prefs[key]?' checked':''}>${label}</label>`;
const scaleOpts=(keys,random)=>[...(random?[['RANDOM','Scala casuale']]:[]),...keys.map(k=>[k,fmt(k)+' maggiore'])];
function syncSegs(){$$('.seg').forEach(s=>$$('button',s).forEach(b=>b.setAttribute('aria-pressed',String(prefs[s.dataset.key])===b.dataset.val)))}
document.addEventListener('click',e=>{
  const b=e.target.closest('.seg[data-key] button'); if(!b)return;
  prefs[b.parentNode.dataset.key]=b.dataset.val; save(); syncSegs(); current?.setup();
});
document.addEventListener('change',e=>{const k=e.target.dataset?.pref;if(!k)return;
  prefs[k]=e.target.type==='checkbox'?e.target.checked:e.target.value; save(); current?.changed?.(k)});

/* Schermo acceso durante la pratica */
const awake={lock:null,want:false,
  async on(){this.want=true;try{this.lock=await navigator.wakeLock?.request('screen')}catch(_){}},
  off(){this.want=false;this.lock?.release?.().catch(()=>{});this.lock=null}};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&awake.want)awake.on()});

/* Tastiera di un'ottava con le note accese */
function piano(notes,labels){
  const on=new Set(notes.map(pc)),W=[0,2,4,5,7,9,11],B=[[1,0],[3,1],[6,3],[8,4],[10,5]];
  return`<svg class="piano" viewBox="-1 -1 212 92" role="img" aria-label="Tastiera con sette note evidenziate">${W.map((p,i)=>`<rect class="w${on.has(p)?' on':''}" x="${i*30}" width="30" height="90" rx="3"/>${labels?`<text class="${on.has(p)?'on':''}" x="${i*30+15}" y="82">${fmt(SHARPS[p])}</text>`:''}`).join('')}${B.map(([p,i])=>`<rect class="b${on.has(p)?' on':''}" x="${i*30+21}" width="18" height="55" rx="2"/>`).join('')}</svg>`;
}

const message=p=>p===100?'Perfetto!':p>=90?'Eccellente!':p>=75?'Ottimo lavoro!':p>=60?'Buon risultato, continua così.':'Continua a praticare: arriverà.';
function results({title,stats,note='',errors=[],again}){
  stopAll();
  screen(`<h1>${title}</h1><div class="panel">${note?`<p>${note}</p>`:''}<div class="stats">${stats.map(([v,l])=>`<div><b>${v}</b><span>${l}</span></div>`).join('')}</div><div class="row"><button class="btn main" id="again">Riprova</button><button class="btn" id="home">Torna alle opzioni</button></div></div>${errors.length?`<div class="panel"><h2>Errori da rivedere</h2><ul class="errs">${errors.map(e=>`<li>${e}</li>`).join('')}</ul></div>`:''}`,true);
  $('#again').onclick=again; $('#home').onclick=()=>current.open();
}

/* MOTORE DEI QUIZ
   make(i) restituisce {lead, big, extra, list, options:[{html,ok}], explain, review}
   oppure {lead, big, text:true, check(testo)->bool, explain, review} */
function runQuiz(cfg){
  stopAll();
  let i=0,ok=0,q,done; const errors=[];
  screen(`<div class="bar"><b>${cfg.title}</b><span id="q-n"></span><span id="q-s"></span><button class="btn" id="exit">Esci</button></div><div class="prog"><i id="q-p"></i></div><div id="q"></div><div class="fb" id="fb" role="status" aria-live="polite"></div><button class="btn main wide" id="next" hidden>Avanti</button>`,true);
  $('#exit').onclick=()=>current.open(); $('#next').onclick=next;
  const bar=()=>{$('#q-n').textContent=`${Math.min(i+1,cfg.total)}/${cfg.total}`;$('#q-s').textContent=`✓ ${ok}`;$('#q-p').style.width=i/cfg.total*100+'%'};
  function show(){
    q=cfg.make(i); done=false; bar(); $('#next').hidden=true; $('#fb').textContent=''; $('#fb').className='fb';
    $('#q').innerHTML=`<div class="card"><div class="lead">${q.lead}</div>${q.big?`<div class="big ${q.gold?'gold':''}">${q.big}</div>`:''}${q.sub?`<div class="lead">${q.sub}</div>`:''}${q.extra||''}</div>`+
      (q.text?`<form id="tf"><div class="field"><label for="ta">La tua risposta</label><input type="text" id="ta" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Es. ${fmt('F#')} oppure ${fmt('Bb')}"></div><button class="btn main wide">Invia</button></form>`
      :`<div class="opts ${q.list?'list':''}">${q.options.map((o,n)=>`<button class="opt" data-n="${n}">${o.html}</button>`).join('')}</div>`);
    if(q.text){$('#ta').focus();$('#tf').onsubmit=e=>{e.preventDefault();if($('#ta').value.trim())answer(q.check($('#ta').value))}}
    else $$('.opt').forEach(b=>b.onclick=()=>answer(q.options[b.dataset.n].ok,b));
  }
  function answer(good,btn){
    if(done)return; done=true;
    $$('.opt').forEach(b=>{b.disabled=true;if(q.options[b.dataset.n].ok)b.classList.add('ok')});
    if(!good)btn?.classList.add('no'); if(q.text)$$('#tf input,#tf button').forEach(x=>x.disabled=true);
    if(good)ok++; else errors.push(q.review||q.explain);
    $('#fb').className='fb '+(good?'ok':'no'); $('#fb').textContent=(good?'Corretto! ':'Sbagliato. ')+q.explain;
    $('#q-s').textContent=`✓ ${ok}`;
    if(good)later(next,1300); else{$('#next').hidden=false;$('#next').focus()}
  }
  function next(){
    if(!done)return; done=false; i++;
    if(i<cfg.total)return show();
    const p=Math.round(ok/cfg.total*100);
    results({title:message(p),note:cfg.note?.()||'',errors,again:cfg.again,
      stats:[[p+'%','Risultato'],[ok,'Corrette'],[cfg.total-ok,'Sbagliate'],...(cfg.points?[[ok*cfg.points,'Punti']]:[])]});
  }
  keyHandler=e=>{const n=+e.key;if(!q.text&&!done&&n>=1&&n<=q.options.length)$(`.opt[data-n="${n-1}"]`)?.click()};
  show();
}
