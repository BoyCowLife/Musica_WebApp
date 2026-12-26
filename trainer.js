'use strict';
/* SUONA: gradi della scala con microfono o MIDI.
   Il riconoscimento audio (catena, soglie, YIN, percorso separato per iPhone) è quello di IntervalTrainer V6. */
const LEVELS={
  STD:{labels:['I','II','III','IV','V','VI','VII'],off:[0,2,4,5,7,9,11]},
  EXT:{labels:['I','II','III','IV','V','VI','VII','IX','XI','XIII'],off:[0,2,4,5,7,9,11,2,5,9]},
  CHR:{labels:['I','bII','II','bIII','III','IV','bV/#IV','V','bVI/#V','VI','bVII','VII'],off:[0,1,2,3,4,5,6,7,8,9,10,11]}};
const DEG_NUM={I:1,II:2,III:3,IV:4,V:5,VI:6,VII:7,IX:2,XI:4,XIII:6};
const SPOKEN={I:'Primo grado',II:'Secondo grado',III:'Terzo grado',IV:'Quarto grado',V:'Quinto grado',VI:'Sesto grado',VII:'Settimo grado',
  IX:'Nono grado',XI:'Undicesimo grado',XIII:'Tredicesimo grado',bII:'Secondo grado bemòlle',bIII:'Terzo grado bemòlle',
  'bV/#IV':'Quinta diminuita o Quarta aumentata','bVI/#V':'Sesto grado bemòlle o Quinto aumentato',bVII:'Settimo grado bemòlle'};
const EASY=['I','II','VII'];

const trainer={
  total:30, mode:null, run:0, ctx:null, stream:null, listening:false, midi:null, midiErr:'', speaking:false,

  /* ---------- MIDI (computer, e iPhone con un browser che lo supporta) ---------- */
  midiInputs(){return this.midi?[...this.midi.inputs.values()].filter(p=>p.state!=='disconnected'):[]},
  async connectMidi(){
    if(!canMidi())return false;
    if(!navigator.requestMIDIAccess){this.midiErr='Questo browser non supporta il MIDI: usa Chrome o Edge.';return false}
    if(this.midi)return true;
    try{
      this.midi=await navigator.requestMIDIAccess(); this.midiErr='';
      this.bindMidi(); this.midi.onstatechange=()=>{this.bindMidi();this.midiChanged()};
      return true;
    }catch(_){this.midiErr='Accesso MIDI non consentito. Abilitalo nelle autorizzazioni del sito.';return false}
  },
  rescanMidi(){if(this.midi)this.midi.onstatechange=null;this.midi=null;return this.connectMidi()},
  bindMidi(){this.midiInputs().forEach(p=>{p.onmidimessage=e=>this.onMidi(e,p.id)})},
  midiReady(){const l=this.midiInputs();return l.length>0&&(!prefs.trMidi||l.some(p=>p.id===prefs.trMidi))},
  useMidi(){return canMidi()&&prefs.trInput!=='mic'&&(prefs.trInput==='midi'||this.midiReady())},
  onMidi(e,id){
    if(!this.mode||!this.useMidi()||(prefs.trMidi&&prefs.trMidi!==id))return;
    const[cmd,note,vel=0]=e.data; if((cmd&0xf0)!==0x90||!vel)return;
    if(this.mode==='cal')this.calNote(note%12); else if(this.mode==='quiz'&&!this.busy)this.evaluate(note%12);
  },
  midiChanged(){
    if(this.mode)this.startInput(this.run); else if(current===VIEWS.suona&&!document.body.classList.contains('in-session'))VIEWS.suona.setup();
  },

  /* ---------- MICROFONO ---------- */
  async ensureCtx(){
    if(!this.ctx||this.ctx.state==='closed')this.ctx=new(window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});
    if(this.ctx.state!=='running'){try{await this.ctx.resume()}catch(_){}}
  },
  getStream(){
    if(!navigator.mediaDevices?.getUserMedia)throw Object.assign(new Error(),{name:'Insecure'});
    if(IS_IOS)return navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1,sampleRate:{ideal:48000}}});
    const audio={echoCancellation:false,noiseSuppression:false,autoGainControl:false,channelCount:1};
    if(prefs.trMic)audio.deviceId={exact:prefs.trMic};
    return navigator.mediaDevices.getUserMedia({audio}).catch(e=>{
      if(e.name==='OverconstrainedError'&&prefs.trMic){prefs.trMic='';save();delete audio.deviceId;return navigator.mediaDevices.getUserMedia({audio})}throw e});
  },
  async startInput(run){
    const token=this.token=(this.token||0)+1;
    this.stopMic();
    if(this.useMidi()){
      this.status(this.midiReady()?'Suona sulla tastiera MIDI':this.midiErr||'Collega uno strumento MIDI');
      if(this.mode==='quiz')this.unlock(); return;
    }
    try{
      await this.ensureCtx(); const s=await this.getStream();
      if(run!==this.run||token!==this.token||!this.mode){s.getTracks().forEach(t=>t.stop());return}
      this.stream=s; this.build(s); this.listening=true; this.warm=Date.now(); this.buf=[]; this.ready=true; this.capturing=false; this.quiet=0;
      s.getAudioTracks()[0].onended=()=>{if(this.stream===s)this.status('Microfono interrotto. Torna qui per riprendere.')};
      if(this.mode==='quiz')this.gate(); else this.status('Suona una nota per provare');
      if(!IS_IOS)this.loop(token);
    }catch(e){
      this.status({NotAllowedError:'Microfono bloccato: consenti l’accesso nelle impostazioni del sito e riprova.',NotFoundError:'Nessun microfono trovato.',NotReadableError:'Il microfono è usato da un altro programma.',Insecure:'Il microfono richiede un indirizzo https.'}[e.name]||'Errore del microfono: '+(e.message||e.name));
    }
  },
  build(stream){
    const c=this.ctx,f=(t,v)=>{const n=c.createBiquadFilter();n.type=t;n.frequency.value=v;return n};
    const src=c.createMediaStreamSource(stream),hp=f('highpass',30),lp=f('lowpass',4200);
    this.pre=c.createGain(); this.pre.gain.value=IS_IOS?6:1;
    src.connect(this.pre);this.pre.connect(hp);hp.connect(lp);
    if(IS_IOS){
      const sp=c.createScriptProcessor(4096,1,1),mute=c.createGain();mute.gain.value=.0001;
      lp.connect(sp);sp.connect(mute);mute.connect(c.destination);
      sp.onaudioprocess=e=>{if(this.listening)this.iosBlock(e.inputBuffer.getChannelData(0))};
      this.nodes=[src,this.pre,hp,lp,sp,mute];
    }else{
      this.an=c.createAnalyser();this.an.fftSize=8192;this.an.smoothingTimeConstant=.2;lp.connect(this.an);
      this.data=new Float32Array(8192); this.nodes=[src,this.pre,hp,lp,this.an];
    }
  },
  stopMic(){
    this.listening=false; this.nodes?.forEach(n=>{try{n.disconnect()}catch(_){}}); this.nodes=null;
    const s=this.stream; this.stream=null; s?.getTracks().forEach(t=>t.stop());
  },
  rms(b){let s=0;for(let i=0;i<b.length;i++)s+=b[i]*b[i];return Math.sqrt(s/b.length)},
  gateBlocks(v){ // dopo una risposta aspetta che la nota precedente si spenga
    if(!this.waiting)return false;
    if(v>prefs.cal.vol*prefs.cal.sil)this.sil=0; else if(++this.sil>6)this.unlock();
    return true;
  },
  paused(){return this.mode==='quiz'&&(this.busy||this.speaking)},
  /* Percorso iPhone */
  iosBlock(b){
    if(this.paused())return;
    const v=this.rms(b),g=this.pre.gain; this.meter(v);
    if(v<.002&&g.value<12)g.value=Math.min(12,g.value*1.6); if(v>.06&&g.value>1)g.value=Math.max(1,g.value/1.3);
    if(Date.now()-this.warm<300||this.mode==='quiz'&&this.gateBlocks(v))return;
    if(v<prefs.cal.vol*.5){if(++this.quiet>=2){this.ready=true;this.dot(false)}return} this.quiet=0;
    if(v<=prefs.cal.vol||!this.ready||Date.now()-this.last<prefs.cal.cool)return;
    this.pitch(b);
  },
  /* Percorso computer */
  loop(token){
    if(!this.listening||token!==this.token)return;
    requestAnimationFrame(()=>this.loop(token));
    if(this.paused())return;
    this.an.getFloatTimeDomainData(this.data);
    const v=this.rms(this.data); this.meter(v);
    if(Date.now()-this.warm<300)return;
    if(this.mode==='quiz'&&this.gateBlocks(v))return;
    if(v<prefs.cal.vol*.5){if(++this.quiet>=2){this.ready=true;this.dot(false)}}else this.quiet=0;
    if(!this.capturing&&v>prefs.cal.vol&&this.ready&&Date.now()-this.last>=prefs.cal.cool){this.capturing=true;this.buf=[]}
    if(this.capturing&&v<prefs.cal.vol*.6){this.capturing=false;this.buf=[]}
    if(this.capturing)this.pitch(this.data);
  },
  pitch(b){
    const f=this.yin(b,this.ctx.sampleRate); const el=$('#t-f'); if(el)el.textContent=f>0?f.toFixed(1):'—';
    if(!(f>25&&f<4200))return;
    this.dot(true); this.buf.push(((Math.round(12*Math.log2(f/440))+9)%12+12)%12);
    const n=prefs.cal.stab; if(this.buf.length>n)this.buf.shift();
    if(this.buf.length<n||this.buf.some(x=>x!==this.buf[0]))return;
    const p=this.buf[0]; this.buf=[];this.ready=false;this.capturing=false;this.last=Date.now();
    this.mode==='cal'?this.calNote(p):this.evaluate(p);
  },
  yin(b,sr){
    const len=b.length>>1,y=new Float32Array(len);
    for(let t=1;t<len;t++){let s=0;for(let i=0;i<len;i++){const d=b[i]-b[i+t];s+=d*d}y[t]=s}
    y[0]=1;let run=0;for(let t=1;t<len;t++){run+=y[t];y[t]=y[t]*t/run}
    let e=-1;for(let t=2;t<len;t++)if(y[t]<.18){while(t+1<len&&y[t+1]<y[t])t++;e=t;break}
    if(e<0){let m=Infinity;for(let t=2;t<len;t++)if(y[t]<m){m=y[t];e=t}if(e<0||m>.65)return-1}
    const a=y[e-1]||y[e],c=y[e],d=y[e+1]||y[e],k=2*(2*c-d-a);
    return sr/(k?e+(d-a)/k:e);
  },

  /* ---------- VOCE ---------- */
  voices(){const v=window.speechSynthesis?.getVoices()||[],it=v.filter(x=>x.lang.startsWith('it'));return it.length?it:v.filter(x=>x.lang.startsWith('en'))},
  say(text){
    if(!window.speechSynthesis)return;
    speechSynthesis.cancel(); const u=this.utt=new SpeechSynthesisUtterance(text),v=this.voices();
    u.lang='it-IT'; const voice=v.find(x=>x.name===prefs.trVoice)||v[0]; if(voice)u.voice=voice;
    this.speaking=true; const end=()=>{if(this.utt===u)this.speaking=false}; u.onend=u.onerror=end; setTimeout(end,4000);
    speechSynthesis.speak(u);
  },

  /* ---------- INTERFACCIA ---------- */
  status(t,wait){const e=$('#t-st');if(e){e.textContent=t;e.classList.toggle('mute',!!wait)}},
  dot(on){$('#t-dot')?.classList.toggle('on',on)},
  meter(v){const m=$('#t-m');if(m)m.style.width=Math.min(100,v/(prefs.cal.vol*4)*100)+'%';const n=$('#t-v');if(n)n.textContent=v.toFixed(3)},

  /* ---------- SESSIONE ---------- */
  async start(){
    stopAll(); this.mode='quiz'; const run=++this.run;
    Object.assign(this,{i:0,ok:0,errors:[],st:{e:[0,0],h:[0,0]},busy:true,waiting:false,last:0,prev:-1,buf:[],t0:Date.now()});
    screen(`<div class="bar"><b>Gradi della scala</b><span id="t-n"></span><span id="t-s"></span><button class="btn stop" id="exit">Ferma</button></div><div class="prog"><i id="t-p"></i></div>
      <div class="card"><div class="lead" id="t-k"></div><div class="big" id="t-d">…</div><div class="lead">Suona la nota</div></div><div id="t-r" aria-live="polite"></div>
      <div class="listen"><span class="dot" id="t-dot"></span><span id="t-st" role="status">Avvio…</span></div><div class="meter"><i id="t-m"></i></div>
      <p class="mute tiny" style="text-align:center;margin-top:8px">Volume <span id="t-v">0.000</span> · Frequenza <span id="t-f">—</span> Hz</p>`,true);
    $('#exit').onclick=()=>current.open();
    if(navigator.audioSession)try{navigator.audioSession.type='auto'}catch(_){}
    if(prefs.tts)this.say('Iniziamo');            // su iPhone la voce va sbloccata dentro il tocco
    this.ensureCtx(); awake.on();
    if(prefs.trInput!=='mic')await this.connectMidi();
    if(run!==this.run||this.mode!=='quiz')return;
    await this.startInput(run); if(run!==this.run||this.mode!=='quiz')return;
    this.t0=Date.now(); this.ask();
  },
  ask(){
    const L=LEVELS[prefs.trLevel]; this.busy=false; this.buf=[]; this.capturing=false; this.quiet=0; this.ready=false;
    this.key=prefs.trScale==='RANDOM'?rnd(KEYS12):prefs.trScale;
    do this.d=Math.floor(Math.random()*L.labels.length); while(this.d===this.prev); this.prev=this.d; this.label=L.labels[this.d];
    $('#t-k').textContent=fmt(this.key)+' maggiore'; $('#t-d').textContent=fmtDeg(this.label); $('#t-r').innerHTML='';
    $('#t-n').textContent=`${this.i+1}/${this.total}`; $('#t-s').textContent=`✓ ${this.ok}`; $('#t-p').style.width=this.i/this.total*100+'%';
    if(this.stream)this.gate(); else if(this.useMidi())this.unlock();
    if(prefs.tts)this.say(`${SPOKEN[this.label]} di ${IT[this.key[0]]}${this.key[1]==='#'?' diesis':this.key[1]==='b'?' bemòlle':''}`);
  },
  gate(){this.waiting=true;this.sil=0;this.status('Lascia spegnere la nota…',true);clearTimeout(this.gt);this.gt=later(()=>{if(this.waiting)this.unlock()},2000)},
  unlock(){this.waiting=false;this.ready=true;if(this.useMidi()?this.midiReady():this.stream)this.status(this.useMidi()?'Suona sulla tastiera MIDI':'In ascolto…')},
  names(){ // grafie corrette del grado richiesto (due per i gradi con doppio nome)
    const o=LEVELS[prefs.trLevel].off[this.d];
    return this.label.split('/').map(l=>spell(this.key,DEG_NUM[l.replace(/[b#]/,'')],o));
  },
  evaluate(p){
    if(this.busy||!this.key)return; this.busy=true;
    const exp=(pc(this.key)+LEVELS[prefs.trLevel].off[this.d])%12,good=p===exp,g=this.st[EASY.includes(this.label)?'e':'h'];
    const right=this.names().map(fmtFull).join(' / '),deg=`${fmtDeg(this.label)} di ${fmt(this.key)}`,played=fmt(nameOf(p,isFlatKey(this.key)));
    g[1]++; if(good){g[0]++;this.ok++} else this.errors.push(`<b>${deg}</b><br>Suonato: ${played} · Corretto: ${right}`);
    $('#t-r').innerHTML=good?`<div class="res ok"><b>Corretto!</b><br>${right} è il ${deg}</div>`:`<div class="res no"><b>Sbagliato</b><br>Hai suonato ${played}. ${deg} è ${right}</div>`;
    $('#t-s').textContent=`✓ ${this.ok}`; this.sound(good);
    later(()=>{this.i++;this.i<this.total?this.ask():this.end()},1800);
  },
  sound(good){
    const c=this.ctx; if(!c||c.state!=='running')return; const o=c.createOscillator(),g=c.createGain(),t=c.currentTime; o.connect(g);g.connect(c.destination);
    if(good){o.type='sine';o.frequency.setValueAtTime(600,t);o.frequency.exponentialRampToValueAtTime(1000,t+.1)}else{o.type='sawtooth';o.frequency.setValueAtTime(200,t);o.frequency.linearRampToValueAtTime(100,t+.2)}
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(good?.3:.2,t+.05);g.gain.exponentialRampToValueAtTime(.01,t+.3);o.start(t);o.stop(t+.3);
  },
  end(){
    const s=Math.round((Date.now()-this.t0)/1000),p=Math.round(this.ok/this.total*100),pct=([a,b])=>b?Math.round(a/b*100)+'%':'–';
    results({title:message(p),errors:this.errors,again:()=>this.start(),stats:[[p+'%','Risultato'],[this.ok,'Corrette'],[this.total-this.ok,'Sbagliate'],[`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`,'Tempo'],[pct(this.st.e),'Facili (I, II, VII)'],[pct(this.st.h),'Difficili (altri)']]});
  },
  stop(){
    this.mode=null; this.run++; this.key=null; this.stopMic(); awake.off();
    if(window.speechSynthesis)speechSynthesis.cancel(); this.speaking=false;
    const c=this.ctx; this.ctx=null; c?.close?.().catch(()=>{});
  },

  /* ---------- CALIBRAZIONE ---------- */
  async calibrate(){
    stopAll(); this.mode='cal'; const run=++this.run; Object.assign(this,{busy:false,waiting:false,last:0,buf:[]});
    const S=[['vol','Volume minimo',.01,.5,.005,v=>v.toFixed(3)],['stab','Rilevamenti consecutivi',2,6,1,v=>v],['sil','Soglia di silenzio',.1,1.5,.1,v=>Math.round(v*100)+'%'],['cool','Pausa tra le note',300,1200,50,v=>v+' ms']];
    screen(`<div class="bar"><b>Calibrazione</b><button class="btn" id="exit">Fatto</button></div>
      <div class="card"><div class="lead">Nota riconosciuta</div><div class="big" id="t-c">–</div><div class="listen"><span class="dot" id="t-dot"></span><span id="t-st" role="status">Avvio…</span></div><div class="meter"><i id="t-m"></i></div>
      <p class="mute tiny" style="margin:8px 0 0">Volume <span id="t-v">0.000</span> · Frequenza <span id="t-f">—</span> Hz</p></div>
      <div class="panel"><div class="row" style="margin-bottom:14px"><button class="btn" id="p-d">Valori per computer</button><button class="btn" id="p-m">Valori per telefono</button></div>
      ${S.map(([k,l,a,b,st])=>`<div class="field"><label for="c-${k}">${l}: <span id="o-${k}"></span></label><input type="range" id="c-${k}" min="${a}" max="${b}" step="${st}"></div>`).join('')}<p class="mute tiny">Le regolazioni si salvano da sole. Se l’app sente note che non suoni, alza il volume minimo; se non ti sente, abbassalo.</p></div>`,true);
    const sync=()=>S.forEach(([k,,,,,f])=>{$('#c-'+k).value=prefs.cal[k];$('#o-'+k).textContent=f(prefs.cal[k])});
    S.forEach(([k])=>$('#c-'+k).oninput=e=>{prefs.cal={...prefs.cal,[k]:+e.target.value};save();sync()});
    const preset=c=>()=>{prefs.cal=c;save();sync()};
    $('#p-d').onclick=preset({vol:.015,stab:3,cool:500,sil:.8}); $('#p-m').onclick=preset({vol:.05,stab:4,cool:700,sil:.8});
    $('#exit').onclick=()=>current.open(); sync();
    this.ensureCtx(); if(prefs.trInput!=='mic')await this.connectMidi();
    if(run===this.run&&this.mode==='cal')this.startInput(run);
  },
  calNote(p){$('#t-c').textContent=fmt(SHARPS[p]);this.status('Nota rilevata')}
};
/* iPhone sospende audio e microfono quando si cambia app: al ritorno si riparte */
document.addEventListener('visibilitychange',()=>{
  if(document.hidden||!trainer.mode)return; trainer.ctx?.resume?.().catch(()=>{});
  if(!trainer.useMidi()&&trainer.stream?.getAudioTracks()[0]?.readyState==='ended')trainer.startInput(trainer.run);
});
document.addEventListener('touchend',()=>{if(trainer.mode&&trainer.ctx&&trainer.ctx.state!=='running')trainer.ctx.resume().catch(()=>{})},{passive:true});
