'use strict';
/* TEORIA MUSICALE: unica fonte per tutte le sezioni.
   Internamente le note sono sempre "C", "F#", "Bb"; fmt() le mostra come vuole l'utente. */
const LETTERS='CDEFGAB', BASE={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const IT={C:'Do',D:'Re',E:'Mi',F:'Fa',G:'Sol',A:'La',B:'Si'};
const MAJ=[0,2,4,5,7,9,11], ROMAN=['I','II','III','IV','V','VI','VII'];
const KEYS12=['C','G','D','A','E','B','F#','F','Bb','Eb','Ab','Db'];
const KEYS13=[...KEYS12,'Gb'], KEYS15=[...KEYS13,'C#','Cb'];
const SHARPS=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const FLATS=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];

const pc=n=>{let v=BASE[n[0]];for(const c of n.slice(1))v+=c==='#'?1:-1;return(v+24)%12};
/* Nota a distanza di "semi" semitoni, scritta con la lettera giusta per il grado (1-based) */
function spell(root,degree,semi){
  const letter=LETTERS[(LETTERS.indexOf(root[0])+degree-1)%7];
  let d=((pc(root)+semi-BASE[letter])%12+12)%12; if(d>6)d-=12;
  return letter+(d>0?'#'.repeat(d):'b'.repeat(-d));
}
const major=root=>MAJ.map((s,i)=>spell(root,i+1,s));
/* Alterazioni in chiave nell'ordine corretto */
function signature(root){
  const acc=major(root).filter(n=>n.length>1), order=acc[0]&&acc[0].includes('b')?'BEADGCF':'FCGDAEB';
  return acc.sort((a,b)=>order.indexOf(a[0])-order.indexOf(b[0]));
}
const isFlatKey=k=>k==='F'||k.includes('b');
const nameOf=(p,flat)=>(flat?FLATS:SHARPS)[p];
/* II-V-I: maggiore IIm7 V7 Imaj7, minore IIm7b5 V7b9 ImMaj7 */
function twoFiveOne(key,mode){
  const s=major(key),q=mode==='maj'?['m7','7','maj7']:['m7b5','7b9','mMaj7'];
  return[[s[1],q[0]],[s[4],q[1]],[s[0],q[2]]];
}
const acc=t=>t.replace(/#/g,'♯').replace(/b/g,'♭');
const fmt=n=>(prefs.notation==='Do'?IT[n[0]]:n[0])+acc(n.slice(1));
const fmtChord=([r,q])=>fmt(r)+(q==='mMaj7'?'m(maj7)':acc(q));
const fmtDeg=l=>acc(l);
/* Aggiunge il suono equivalente alle grafie insolite: E♯ (= F) */
function fmtFull(n){const s=SHARPS[pc(n)];return n.length>2||['E#','B#','Cb','Fb'].includes(n)?`${fmt(n)} (= ${fmt(s.length>1&&n.includes('b')?FLATS[pc(n)]:s)})`:fmt(n)}
/* Legge "Mib", "mi bemolle", "Eb", "E♭"... */
function parseNote(t){
  t=t.toLowerCase().replace(/♯|diesis/g,'#').replace(/♭|bemolle/g,'b').replace(/\s+/g,'');
  const m=t.match(/^(do|re|mi|fa|sol|la|si|[a-g])(#{0,2}|b{0,2})$/); if(!m)return null;
  const l=m[1].length>1?Object.keys(IT).find(k=>IT[k].toLowerCase()===m[1]):m[1].toUpperCase();
  return l+m[2];
}
const DIST=['1','b2','2','b3','3','4','b5','5','#5','6','b7','7'];
const ALTERED={b2:[2,1],b3:[3,3],'#4':[4,6],'#5':[5,8],b6:[6,8],b7:[7,10]};

const rnd=a=>a[Math.floor(Math.random()*a.length)];
function shuffle(a){a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
/* n risposte sbagliate, tutte diverse dalla corretta e fra loro secondo id() */
function wrongs(pool,right,n,id=x=>x){
  const seen=new Set([id(right)]),out=[];
  for(const x of shuffle(pool)){if(out.length===n)break;if(!seen.has(id(x))){seen.add(id(x));out.push(x)}}
  return out;
}
