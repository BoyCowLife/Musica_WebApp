'use strict';
/* AVVIO */
function stopAll(){timers.forEach(clearTimeout);timers.clear();keyHandler=null;VIEWS.suona.stop();VIEWS.metronomo.stop()}
const ORDER=['suona','metronomo','accordi','intervalli','scale','giochi'];
$('#nav').innerHTML=ORDER.map(k=>`<a href="#${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${VIEWS[k].icon}</svg>${VIEWS[k].name}</a>`).join('');
function route(){
  const k=ORDER.includes(location.hash.slice(1))?location.hash.slice(1):'suona';
  $$('#nav a').forEach(a=>a.hash==='#'+k?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  current=VIEWS[k]; current.open();
}
addEventListener('hashchange',route); route();
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
