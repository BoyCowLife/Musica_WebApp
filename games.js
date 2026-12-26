'use strict';
/* GIOCHI: Scale Spider e Scale Master */
/* Trascinamento unico per mouse e dito. Il tocco semplice resta un tocco. */
function draggable(el,{canDrag,target,onTap,onDrop}){
  let s=null,over=null;
  const at=e=>document.elementsFromPoint(e.clientX,e.clientY).map(x=>x.closest(target)).find(Boolean)||null;
  const clear=()=>{s?.ghost?.remove();over?.classList.remove('over');el.style.opacity='';s=over=null};
  el.onpointerdown=e=>{if(e.button)return;s={x:e.clientX,y:e.clientY};el.setPointerCapture(e.pointerId)};
  el.onpointermove=e=>{
    if(!s)return;
    if(!s.ghost){if(!canDrag()||Math.hypot(e.clientX-s.x,e.clientY-s.y)<8)return;
      const r=el.getBoundingClientRect(),g=s.ghost=el.cloneNode(true);g.removeAttribute('id');g.classList.add('ghost');Object.assign(g.style,{width:r.width+'px',height:r.height+'px'});s.dx=s.x-r.left;s.dy=s.y-r.top;document.body.append(g);el.style.opacity='.35'}
    s.ghost.style.left=e.clientX-s.dx+'px';s.ghost.style.top=e.clientY-s.dy+'px';
    const t=at(e);if(t!==over){over?.classList.remove('over');over=t;over?.classList.add('over')}
  };
  el.onpointerup=e=>{if(!s)return;const drag=!!s.ghost,t=drag&&at(e);clear();if(!drag)onTap();else if(t)onDrop(t)};
  el.onpointercancel=clear;
  el.onclick=e=>{if(e.detail===0)onTap()}; // Invio o Spazio dalla tastiera
}
const shake=el=>{el?.classList.add('shake');setTimeout(()=>el?.classList.remove('shake'),400)};
const buzz=p=>navigator.vibrate?.(p);

VIEWS.giochi={name:'Giochi',icon:'<rect x="4" y="5" width="11" height="15" rx="2"/><path d="M9 5V4a1 1 0 0 1 1.2-1l8 1.700a1 1 0 0 1 .8 1.200L17 17"/>',
  open(){stopAll();this.setup()},
  setup(){
    screen(`<h1>Giochi di carte</h1>
    <div class="panel"><h2>Scale Spider</h2><p class="mute">Ogni carta è un grado di una scala: portala sulla nota giusta.</p>${seg('spider','Tonalità in gioco',[['3','3 Facile'],['6','6 Medio'],['9','9 Difficile'],['12','12 Esperto']])}<button class="btn main wide" id="g1">Gioca a Spider</button></div>
    <div class="panel"><h2>Scale Master</h2><p class="mute">Pesca una nota e completa tutte le scale.</p>${seg('master','Scale da completare',[['3','3 Facile'],['4','4 Medio'],['5','5 Difficile']])}<button class="btn main wide" id="g2">Gioca a Master</button></div>`);
    $('#g1').onclick=()=>this.spider();$('#g2').onclick=()=>this.master();
  },

  spider(){
    stopAll();
    let pool=shuffle(KEYS12),keys=pool.slice(0,+prefs.spider);const plain=k=>['C','F','G'].includes(k);
    if(keys.every(plain))keys[0]=pool.find(k=>!plain(k)); // almeno una tonalità con più alterazioni
    const deck=shuffle(keys.flatMap(k=>major(k).map((n,i)=>({k,i,n})))).slice(0,24),total=deck.length,hand=Array.from({length:5},()=>deck.shift()),placed=SHARPS.map(()=>[]);
    let selected=null,ok=0,err=0,lock=false;
    screen(`<div class="bar"><b>Scale Spider</b><span id="s-s"></span><button class="btn" id="exit">Esci</button></div><p class="mute tiny">Tocca una carta per girarla, poi trascinala sulla nota oppure tocca la nota.</p><div class="boxes" id="boxes"></div><div class="hand" id="hand"></div><button class="btn wide" id="deal"></button>`,true);
    $('#exit').onclick=()=>current.open();
    const draw=()=>{
      const left=deck.length+hand.filter(Boolean).length;$('#s-s').textContent=`✓ ${ok}  ✗ ${err}  · ${left} carte`;
      $('#boxes').innerHTML=SHARPS.map((n,p)=>`<button class="box" data-p="${p}">${n===FLATS[p]?fmt(n):`${fmt(n)}/${fmt(FLATS[p])}`}<small>${placed[p].join(' · ')}</small></button>`).join('');
      $$('.box').forEach(b=>b.onclick=()=>{if(selected!==null)place(selected,b)});
      $('#hand').innerHTML=hand.map((c,i)=>!c?'<div class="pc empty"></div>':c.up?`<button class="pc ${selected===i?'sel':''}" data-c="${i}"><b>${ROMAN[c.i]}</b><small>di</small> ${fmt(c.k)}</button>`:`<button class="pc back" data-c="${i}" aria-label="Carta coperta">♪</button>`).join('');
      $$('.pc[data-c]').forEach(el=>{const i=+el.dataset.c;draggable(el,{target:'.box',canDrag:()=>hand[i]?.up&&!lock,onTap:()=>{if(lock)return;const c=hand[i];if(!c.up){c.up=true;selected=i}else selected=selected===i?null:i;draw()},onDrop:b=>place(i,b)})});
      $('#deal').textContent=`Nuova mano (${deck.length} nel mazzo)`;$('#deal').hidden=!deck.length;
    };
    const place=(i,box)=>{
      if(lock)return;const c=hand[i],p=+box.dataset.p;
      if(pc(c.n)===p){ok++;placed[p].push(`${fmt(c.k)}-${ROMAN[c.i]}`);hand[i]=deck.shift()||null;selected=null;buzz([50,30,50]);toast('Corretto!');draw();
        if(ok===total){lock=true;later(()=>results({title:'Hai completato tutte le carte!',again:()=>this.spider(),stats:[[ok,'Corrette'],[err,'Errori'],[Math.round(ok/(ok+err)*100)+'%','Precisione']]}),600)}}
      else{err++;selected=null;buzz([100,50,100]);toast(`Era ${fmtFull(c.n)}!`);draw();shake($(`.box[data-p="${p}"]`))}
    };
    $('#deal').onclick=()=>{hand.forEach(c=>c&&deck.push(c));for(let i=0;i<5;i++)hand[i]=deck.shift()||null;selected=null;draw()};
    draw();
  },

  master(){
    stopAll();
    const scales=shuffle(KEYS13).slice(0,+prefs.master).map(k=>({k,notes:major(k),got:Array(7).fill(null)})),deck=shuffle(scales.flatMap(s=>s.notes)),total=deck.length;
    let note=null,ok=0,err=0,lock=false;
    screen(`<div class="bar"><b>Scale Master</b><span id="m-s"></span><button class="btn" id="re">Nuova</button><button class="btn" id="exit">Esci</button></div><p class="mute tiny">Tocca la carta per pescare, poi trascina la nota sul grado oppure tocca il grado.</p><div class="cols" id="cols" style="grid-template-columns:repeat(${scales.length},1fr)"></div><div id="deck"></div>`,true);
    $('#exit').onclick=()=>current.open();$('#re').onclick=()=>this.master();
    const draw=()=>{
      $('#m-s').textContent=`✓ ${ok}/${total}  ✗ ${err}`;
      $('#cols').innerHTML=scales.map((s,a)=>`<div class="col"><h2>${fmt(s.k)}</h2>${s.got.map((g,b)=>`<button class="slot ${g?'full':''}" data-a="${a}" data-b="${b}"><small>${ROMAN[b]}</small>${g?fmt(g):''}</button>`).join('')}</div>`).join('');
      $$('.slot').forEach(x=>x.onclick=()=>{if(note)place(x)});
      if(ok===total){$('#deck').innerHTML='';return}
      $('#deck').innerHTML=note?`<button class="pc deck"><b>${fmt(note)}</b></button>`:'<button class="pc deck back" aria-label="Pesca una nota">♪</button>';
      draggable($('.deck'),{target:'.slot',canDrag:()=>!!note&&!lock,onTap:()=>{if(!note){note=deck.pop();draw()}},onDrop:place});
    };
    const place=x=>{
      if(lock||!note)return;const s=scales[x.dataset.a],b=+x.dataset.b;if(s.got[b])return;
      if(s.notes[b]===note){s.got[b]=note;ok++;note=null;buzz(50);draw();
        if(ok===total){lock=true;later(()=>results({title:'Hai completato tutte le scale!',again:()=>this.master(),stats:[[ok,'Corrette'],[err,'Errori'],[ok+err,'Mosse']]}),700)}}
      else{err++;buzz([100,50,100]);$('#m-s').textContent=`✓ ${ok}/${total}  ✗ ${err}`;shake(x);toast('Non è il posto giusto')}
    };
    draw();
  }
};
