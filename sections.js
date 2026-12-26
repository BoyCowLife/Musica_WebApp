'use strict';
/* METRONOMO, ACCORDI, INTERVALLI, SCALE */
const VIEWS={};
let current=null;

/* ---------- SUONA: schermata delle opzioni ---------- */
VIEWS.suona={name:'Suona',icon:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  open(){stopAll();this.setup();this.probe()},
  async probe(){ // se il MIDI era già stato autorizzato si collega da solo, senza richieste
    this.mics();
    if(!canMidi()||trainer.midi||prefs.trInput==='mic')return;
    try{if((await navigator.permissions.query({name:'midi'})).state==='granted'&&await trainer.connectMidi()&&current===this&&!trainer.mode)this.setup()}catch(_){}
  },
  async mics(){
    const s=$('#f-trMic'); if(!s||!navigator.mediaDevices?.enumerateDevices)return;
    try{const d=(await navigator.mediaDevices.enumerateDevices()).filter(x=>x.kind==='audioinput'&&x.deviceId);
      s.replaceChildren(new Option('Predefinito',''),...d.map((x,i)=>new Option(x.label||'Microfono '+(i+1),x.deviceId))); s.value=prefs.trMic; if(s.selectedIndex<0)s.value=''}catch(_){}
  },
  setup(){
    const midi=trainer.midiInputs(),v=trainer.voices(),esc=t=>String(t).replace(/[&<>"]/g,c=>`&#${c.charCodeAt(0)};`);
    screen(`<h1>Suona il grado</h1><p class="mute">Appare un grado della scala: suona la nota sul tuo strumento. 30 domande.</p>
    <div class="panel">${sel('trScale','Scala',scaleOpts(KEYS12,true))}${seg('trLevel','Livello',[['STD','Base I–VII'],['EXT','Estensioni 9 11 13'],['CHR','Cromatico']])}
    ${!canMidi()?'<p class="mute tiny">Su iPhone e iPad si usa il microfono: Safari non supporta il MIDI.</p>':
      seg('trInput','Ingresso',[['auto','Automatico'],['mic','Microfono'],['midi','MIDI']])+
      (prefs.trInput!=='midi'&&!IS_IOS?sel('trMic','Microfono o scheda audio',[['','Predefinito']]):'')+
      (prefs.trInput!=='mic'?(midi.length?sel('trMidi','Strumento MIDI',[['','Tutti'],...midi.map(p=>[esc(p.id),esc(p.name||'MIDI')])])+`<p class="mute tiny">Trovati: ${midi.map(p=>esc(p.name||'MIDI')).join(', ')}</p>`:`<p class="mute tiny">${trainer.midiErr||(trainer.midi?'Nessuno strumento MIDI collegato.':'MIDI non ancora collegato.')}</p><button class="btn" id="midi" style="margin-bottom:14px">${trainer.midi?'Cerca di nuovo':'Collega MIDI'}</button>`):'')+
      (prefs.trInput==='auto'?'<p class="mute tiny">Automatico usa il MIDI se è collegato, altrimenti il microfono.</p>':'')}
    ${check('tts','Leggi le domande ad alta voce')}${prefs.tts?`${v.length?sel('trVoice','Voce',v.map(x=>[esc(x.name),esc(`${x.name} (${x.lang})`)])):''}<button class="btn" id="say">Prova voce</button>${IS_IOS?'<p class="mute tiny" style="margin-top:8px">Se non senti nulla, disattiva la modalità silenziosa.</p>':''}`:''}
    </div><div class="row"><button class="btn main" id="go">Inizia</button><button class="btn" id="cal">Calibrazione</button></div>`);
    $('#go').onclick=()=>trainer.start(); $('#cal').onclick=()=>trainer.calibrate();
    if($('#midi'))$('#midi').onclick=async()=>{await trainer.rescanMidi();if(!trainer.mode&&current===this)this.setup()};
    if($('#say'))$('#say').onclick=()=>trainer.say('Prova voce.'); this.mics();
  },
  changed(k){if(k==='tts')this.setup();if(k==='trVoice')trainer.say('Prova voce.')},
  stop(){trainer.stop()}
};
if(window.speechSynthesis)speechSynthesis.onvoiceschanged=()=>{if(current===VIEWS.suona&&prefs.tts&&!document.body.classList.contains('in-session'))VIEWS.suona.setup()};

/* ---------- METRONOMO ---------- */
VIEWS.metronomo={name:'Metronomo',icon:'<path d="M8 3h8l4 18H4zM12 16l6-10M6 16h12"/>',ctx:null,playing:false,
  open(){stopAll();this.setup()},
  setup(){
    if(this.playing)return;
    screen(`<h1>Scale a tempo</h1><p class="mute">Suona la scala che appare, nella direzione indicata.</p>
    <div class="panel" style="text-align:center"><div class="lead mute">BPM</div><div class="big" id="bpm">${prefs.bpm}</div><div class="row"><button class="btn" id="bdn">−5</button><button class="btn" id="bup">+5</button></div><input type="range" id="bs" min="40" max="240" value="${prefs.bpm}" aria-label="Battiti al minuto"></div>
    <div class="card"><div class="lead" id="m-l">Scegli come partire</div><div class="big" id="m-k" style="font-size:clamp(1.8rem,8vw,3rem)">–</div><div class="lead" id="m-d">&nbsp;</div><div class="beat" id="beat"></div></div>
    <div class="count" id="cnt" hidden></div>
    <div id="m-start"><div class="panel"><div class="field"><label for="secs">Secondi per scala (automatico)</label><input type="number" id="secs" min="5" max="300" inputmode="numeric" value="${prefs.secs}"></div><div class="row"><button class="btn main" id="man">Avvia manuale</button><button class="btn main" id="aut">Avvia automatico</button></div></div></div>
    <div class="row" id="m-run" hidden><button class="btn stop" id="ms">Ferma</button><button class="btn main" id="mn">Prossima scala</button></div>`);
    const set=v=>{prefs.bpm=Math.max(40,Math.min(240,v));save();$('#bpm').textContent=$('#bs').value=prefs.bpm};
    $('#bdn').onclick=()=>set(prefs.bpm-5);$('#bup').onclick=()=>set(prefs.bpm+5);$('#bs').oninput=e=>set(+e.target.value);
    $('#secs').onchange=e=>{prefs.secs=Math.max(5,Math.min(300,parseInt(e.target.value)||15));e.target.value=prefs.secs;save()};
    $('#man').onclick=()=>this.play(false);$('#aut').onclick=()=>{$('#secs').onchange({target:$('#secs')});this.play(true)};
    $('#ms').onclick=()=>this.open();$('#mn').onclick=()=>this.next();
  },
  play(auto){
    this.playing=true;this.auto=auto;
    if(navigator.audioSession)try{navigator.audioSession.type='playback'}catch(_){} // iPhone: suona anche in modalità silenziosa
    this.ctx=new(window.AudioContext||window.webkitAudioContext)();this.ctx.resume();awake.on();
    $('#m-start').hidden=true;$('#m-run').hidden=false;$('#cnt').hidden=!auto;
    this.tick=setInterval(()=>this.schedule(),25);
    if(auto)this.sec=setInterval(()=>{this.left--;this.left<=0?this.next():this.count()},1000);
    this.next();
  },
  next(){
    let k;do k=Math.floor(Math.random()*12);while(k===this.last);this.last=k;
    const up=Math.random()<.5,a=SHARPS[k],b=FLATS[k];
    $('#m-l').textContent='Scala maggiore di';$('#m-k').textContent=a===b?fmt(a):`${fmt(a)} / ${fmt(b)}`;$('#m-d').textContent=up?'↑ Ascendente':'↓ Discendente';
    this.left=prefs.secs;this.count();this.at=this.ctx.currentTime+.06;
  },
  count(){const c=$('#cnt');c.textContent=this.left+' s';c.classList.toggle('warn',this.left<=5)},
  schedule(){ // i battiti si programmano sull'orologio audio: tempo stabile anche su telefono
    const c=this.ctx;if(c.state!=='running')return;if(this.at<c.currentTime-.2)this.at=c.currentTime+.05;
    while(this.at<c.currentTime+.12){
      const o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);o.frequency.value=800;
      g.gain.setValueAtTime(.3,this.at);g.gain.exponentialRampToValueAtTime(.01,this.at+.05);o.start(this.at);o.stop(this.at+.05);
      later(()=>{$('#beat')?.classList.add('on');later(()=>$('#beat')?.classList.remove('on'),90)},Math.max(0,(this.at-c.currentTime)*1000));
      this.at+=60/prefs.bpm;
    }
  },
  stop(){clearInterval(this.tick);clearInterval(this.sec);this.playing=false;this.ctx?.close().catch(()=>{});this.ctx=null;awake.off()}
};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)VIEWS.metronomo.ctx?.resume().catch(()=>{})});

/* ---------- ACCORDI ---------- */
const modeName=m=>m==='maj'?'maggiore':'minore';
VIEWS.accordi={name:'Accordi',icon:'<path d="M4 19V5M4 19h16M8 15V9M12 15V6M16 15v-4"/>',
  open(){stopAll();this.setup()},
  setup(){
    screen(`<h1>Cadenze II–V–I</h1><p class="mute">30 domande, 10 punti a risposta esatta.</p><div class="panel">${seg('chMode','Modo',[['maj','Maggiore'],['min','Minore'],['mix','Misto']])}${seg('chType','Esercizio',[['full','Sequenza II–V–I'],['v','Solo il V grado']])}${prefs.chType==='v'?seg('chDir','Direzione',[['normal','Dal I trova il V'],['reverse','Dal V trova il I']]):''}</div><button class="btn main wide" id="go">Inizia</button>`);
    $('#go').onclick=()=>this.start();
  },
  start(){
    const seq=c=>c.map(fmtChord).join(' → ');
    runQuiz({title:'II–V–I',total:30,points:10,again:()=>this.start(),make:()=>{
      const key=rnd(KEYS13.filter(k=>k!=='F#')),mode=prefs.chMode==='mix'?rnd(['maj','min']):prefs.chMode,c=twoFiveOne(key,mode);
      const keys=KEYS13.filter(k=>k!=='F#'),explain=`II–V–I di ${fmt(key)} ${modeName(mode)}: ${seq(c)}`;
      if(prefs.chType==='full'){
        const pool=keys.flatMap(k=>['maj','min'].map(m=>twoFiveOne(k,m)));
        return{lead:'Trova il II–V–I di',big:fmt(key),sub:modeName(mode),list:true,explain,options:shuffle([{html:seq(c),ok:true},...wrongs(pool,c,3,seq).map(x=>({html:seq(x)}))])};
      }
      const rev=prefs.chDir==='reverse',n=rev?2:1,pool=keys.map(k=>twoFiveOne(k,mode)[n]);
      return{lead:rev?'Dove risolve questo accordo?':'Trova il V grado (dominante) di',big:rev?fmtChord(c[1]):fmt(key),gold:rev,sub:rev?`in ${modeName(mode)}`:modeName(mode),explain,
        options:shuffle([{html:fmtChord(c[n]),ok:true},...wrongs(pool,c[n],3,fmtChord).map(x=>({html:fmtChord(x)}))])};
    }});
  }
};

/* ---------- INTERVALLI ---------- */
const ALLNOTES=[...new Set(KEYS12.flatMap(major))];
const noteOptions=right=>shuffle([{html:fmt(right),ok:true},...wrongs(ALLNOTES,right,3,pc).map(n=>({html:fmt(n)}))]);
function degreeQ(root,i){const a=major(root)[i];return{lead:'Qual è il',big:`${i+1}° grado`,sub:`della scala di ${fmt(root)} maggiore?`,options:noteOptions(a),explain:`Il ${i+1}° grado di ${fmt(root)} maggiore è ${fmtFull(a)}.`}}
function alteredQ(){
  let root,k,a;do{root=rnd(KEYS12);k=rnd(Object.keys(ALTERED));a=spell(root,...ALTERED[k])}while(a.length>2);
  return{lead:'Qual è l’intervallo',big:acc(k),sub:`partendo da ${fmt(root)}?`,options:noteOptions(a),explain:`${acc(k)} di ${fmt(root)} è ${fmtFull(a)}.`};
}
VIEWS.intervalli={name:'Intervalli',icon:'<circle cx="6" cy="17" r="3"/><circle cx="18" cy="9" r="3"/><path d="M9 17V5M21 9V3"/>',
  open(){stopAll();this.setup()},
  setup(){
    const k=prefs.inKind;
    screen(`<h1>Intervalli</h1><div class="panel">${seg('inKind','Esercizio',[['scale','Nella scala'],['dist','Tra due note'],['alt','Alterati'],['mix','Gradi e alterati']])}
    ${k==='scale'?sel('inScale','Scala',scaleOpts(KEYS13,true))+check('inExt','Includi 9, 11 e 13'):''}
    <p class="mute">${{scale:'Scrivi la nota di ogni intervallo. 100 caselle, nell’ordine che vuoi.',dist:'Riconosci la distanza dalla prima alla seconda nota. 100 caselle.',alt:'♭2 ♭3 ♯4 ♯5 ♭6 ♭7 a scelta multipla. 30 domande.',mix:'Gradi delle scale e intervalli alterati mescolati. 30 domande.'}[k]}</p></div><button class="btn main wide" id="go">Inizia</button>`);
    $('#go').onclick=()=>this.start();
  },
  start(){
    const k=prefs.inKind;if(k==='scale'||k==='dist')return this.grid(k==='dist');
    runQuiz({title:k==='alt'?'Intervalli alterati':'Gradi e intervalli',total:30,again:()=>this.start(),make:()=>k==='alt'||Math.random()<.5?alteredQ():degreeQ(rnd(KEYS12),Math.floor(Math.random()*7))});
  },
  grid(dist){
    stopAll();
    const key=prefs.inScale==='RANDOM'?rnd(KEYS13):prefs.inScale,scale=major(key),N=100;let prev,cur=0,val='',ok=0,done=0,timer;
    const Q=Array.from({length:N},()=>{
      if(dist){const a=rnd(SHARPS);let b;do b=rnd(SHARPS);while(b===a);const s=(pc(b)-pc(a)+12)%12;return{lab:`${fmt(a)} → ${fmt(b)}`,ans:DIST[s],show:`${acc(DIST[s])} (${s} st)`}}
      let i;do i=rnd(prefs.inExt?[2,3,4,5,6,7,9,11,13]:[2,3,4,5,6,7]);while(i===prev);prev=i;const a=scale[(i-1)%7];return{lab:i,ans:a,show:fmt(a)};
    });
    const pad=dist?[['b2','2','b3','3','4','b5'],['5','#5','6','b7','7']]:[[...LETTERS],['#','b']];
    screen(`<div class="bar"><b>${dist?'Tra due note':fmt(key)+' maggiore'}</b><span id="g-n">0/${N}</span><span id="g-s">✓ 0</span><button class="btn" id="exit">Esci</button></div><div class="prog"><i id="g-p"></i></div>
    <div class="cells">${Q.map((q,i)=>`<button class="cell" data-i="${i}"><small>${q.lab}</small><b></b></button>`).join('')}</div>
    <div class="pad">${pad.map((r,n)=>`<div>${r.map(x=>`<button data-k="${x}">${dist?acc(x):x.length&&LETTERS.includes(x)?fmt(x):acc(x)}</button>`).join('')}${n?'<output id="g-o">_</output><button data-k="C!" aria-label="Cancella">⌫</button><button data-k="OK">OK</button>':''}</div>`).join('')}</div>`,true);
    $('#exit').onclick=()=>current.open();
    const cell=i=>$(`.cell[data-i="${i}"]`),show=t=>acc(!dist&&t?fmt(t):t),paint=()=>{$('#g-o').textContent=show(val)||'_';if(cur!==null)$('b',cell(cur)).textContent=show(val)};
    const act=i=>{if(Q[i].done)return;clearTimeout(timer);if(cur!==null&&!Q[cur].done)$('b',cell(cur)).textContent='';$$('.cell.act').forEach(c=>c.classList.remove('act'));cur=i;val='';cell(i).classList.add('act');paint()};
    const submit=()=>{
      clearTimeout(timer);if(cur===null||!val)return;const i=cur,q=Q[i],c=cell(i),good=dist?val===q.ans:pc(val)===pc(q.ans);
      q.done=true;done++;c.classList.remove('act');c.classList.add(good?'ok':'no');if(good)ok++;else{q.bad=show(val);later(()=>$('b',c).textContent=q.show,700)}
      cur=null;val='';$('#g-o').textContent='_';$('#g-n').textContent=`${done}/${N}`;$('#g-s').textContent=`✓ ${ok}`;$('#g-p').style.width=done/N*100+'%';
      later(()=>{
        if(done===N)return results({title:message(ok),again:()=>this.grid(dist),stats:[[ok+'%','Risultato'],[ok,'Corrette'],[N-ok,'Sbagliate']],errors:Q.filter(x=>x.bad).map(x=>`<b>${x.lab}</b>${dist?'':` di ${fmt(key)}`}: ${x.show} (risposto ${x.bad})`)});
        if(cur!==null)return;let n=Q.findIndex((x,j)=>j>i&&!x.done);if(n<0)n=Q.findIndex(x=>!x.done);act(n);cell(n).scrollIntoView({behavior:'smooth',block:'center'});
      },good?350:900);
    };
    const press=k=>{
      if(cur===null)return;clearTimeout(timer);
      if(k==='OK')return submit();if(k==='C!'){val='';return paint()}
      if(!dist&&(k==='#'||k==='b')){if(val.length!==1)return;val+=k;paint();timer=later(submit,300)}
      else{val=k;paint();timer=later(submit,dist?300:1500)}
    };
    $$('.pad button').forEach(b=>b.onclick=()=>press(b.dataset.k));$$('.cell').forEach(c=>c.onclick=()=>act(+c.dataset.i));
    keyHandler=e=>{const k=e.key;if(k==='Enter'&&val){e.preventDefault();press('OK')}else if(k==='Backspace')press('C!');
      else if(!dist){if(k==='#')press('#');else if(k==='b'&&val.length===1)press('b');else if(/^[a-g]$/i.test(k))press(k.toUpperCase())}
      else if(/^[2-7]$/.test(k))press(k)};
    act(0);
  }
};

/* ---------- SCALE ---------- */
const STEPS={1:'½ tono',2:'1 tono',3:'1 tono e ½',4:'2 toni',5:'2 toni e ½',6:'3 toni',7:'3 toni e ½',8:'4 toni',9:'4 toni e ½',10:'5 toni',11:'5 toni e ½'};
const sigText=k=>signature(k).map(fmt).join(', ')||'Nessuna alterazione';
VIEWS.scale={name:'Scale',icon:'<path d="M3 20h4v-4h4v-4h4V8h4V4"/>',
  open(){stopAll();this.setup()},
  setup(){
    const k=prefs.scKind;
    screen(`<h1>Scale maggiori</h1><div class="panel">${sel('scKind','Esercizio',[['grado','Gradi: scelta multipla'],['scrivi','Gradi: scrivi la risposta'],['alterazioni','Alterazioni in chiave'],['piano','Riconosci la scala sul piano'],['tastiere','Trova la tastiera giusta']])}
    ${k==='scrivi'?sel('scScale','Scala',scaleOpts(KEYS15)):''}
    ${k==='alterazioni'?seg('scSig','Domande',[['a','Che alterazioni ha?'],['b','Di quale scala sono?'],['mixed','Miste']]):''}
    ${k==='tastiere'?sel('scRoot','Scala di partenza',scaleOpts(['C','C#','Db','D','Eb','E','F','F#','Gb','G','Ab','A','Bb','B']))+sel('scStep','Distanza tra una scala e la successiva',Object.entries(STEPS)):''}
    <p class="mute">${{grado:'Dato il grado, trova la nota. 30 domande su tutte le tonalità.',scrivi:'5 domande sulla scala scelta. Vanno bene sia Fa# sia F#.',alterazioni:'Tutte le 15 scale maggiori, una volta ciascuna.',piano:'Guarda i tasti accesi e trova la scala. 30 domande.',tastiere:'Quattro tastiere, una sola è giusta. Le scale avanzano della distanza scelta. 30 domande.'}[k]}</p></div><button class="btn main wide" id="go">Inizia</button>`);
    $('#go').onclick=()=>this.start();
  },
  changed(k){if(k==='scKind')this.setup()},
  start(){
    const again=()=>this.start(),k=prefs.scKind,name=x=>fmt(x)+' maggiore';
    if(k==='grado')return runQuiz({title:'Gradi',total:30,again,make:()=>degreeQ(rnd(KEYS12),Math.floor(Math.random()*7))});
    if(k==='scrivi'){let last;return runQuiz({title:name(prefs.scScale),total:5,again,make:()=>{let i;do i=Math.floor(Math.random()*7);while(i===last);last=i;const q=degreeQ(prefs.scScale,i),a=major(prefs.scScale)[i];return{...q,options:null,text:true,check:t=>parseNote(t)===a}}})}
    if(k==='alterazioni'){
      const m=prefs.scSig,list=shuffle(KEYS15.flatMap(x=>m==='mixed'?[[x,0],[x,1]]:[[x,+(m==='b')]]));
      return runQuiz({title:'Alterazioni',total:list.length,again,make:i=>{const[x,rev]=list[i],w=wrongs(KEYS15,x,3),f=rev?name:sigText;
        return{lead:rev?'Quale scala ha queste alterazioni?':'Che alterazioni ha la scala di',big:rev?'':fmt(x),sub:rev?`<span style="font-size:1.35rem;color:var(--ink)">${sigText(x)}</span>`:'maggiore',list:!rev,explain:`${name(x)}: ${sigText(x)}.`,options:shuffle([{html:f(x),ok:true},...w.map(y=>({html:f(y)}))])}}});
    }
    if(k==='piano')return runQuiz({title:'Scala sul piano',total:30,again,make:()=>{const x=rnd(KEYS12);
      return{lead:'Quale scala maggiore è evidenziata?',extra:`<div style="margin-top:14px">${piano(major(x),true)}</div>`,explain:`${name(x)}: ${sigText(x)}.`,options:shuffle([{html:name(x),ok:true},...wrongs(KEYS12,x,3).map(y=>({html:name(y)}))])}}});
    const both={1:['Db','C#'],6:['Gb','F#']},prog=Array.from({length:30},(_,i)=>{const p=(pc(prefs.scRoot)+i*prefs.scStep)%12;return i===0?prefs.scRoot:both[p]?both[p][+(Math.random()<.3)]:FLATS[p]});
    runQuiz({title:'Trova la tastiera',total:30,again,note:()=>`Progressione da ${fmt(prog[0])} a ${fmt(prog[29])}, a distanza di ${STEPS[prefs.scStep]}.`,make:i=>{const x=prog[i];
      return{lead:'Trova la scala di',big:fmt(x),sub:'maggiore',explain:`${name(x)}: ${major(x).map(fmt).join(' ')}.`,options:shuffle([{html:piano(major(x)),ok:true},...wrongs(FLATS,x,3,pc).map(y=>({html:piano(major(y))}))])}}});
  }
};
