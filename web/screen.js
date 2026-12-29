'use strict';
/* Screener: ranks one category. Shares globals with build.js. */
const $=i=>document.getElementById(i),F=Calc.FACTORS;
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const L={quartile:'Quartile consistency',sortino:'Sortino ratio',sharpe:'Sharpe ratio',sd:'Low standard deviation',dd:'Small largest fall'};
const PRE={'Balanced':[35,20,15,10,20],'Cautious client':[25,15,10,20,30],'Steady performers':[60,10,10,10,10],'Return for risk':[20,35,35,0,10]};
const DEFW={quartile:35,sortino:20,sharpe:15,sd:10,dd:20};
const COLS=[['rank','Rank',1],['name','Fund',1],['score','Score',-1],['quartile','3-year quartiles',-1],['sortino','Sortino',-1],['sharpe','Sharpe',-1],['sd','Std dev',1],['dd','Largest fall',-1],['r1','1 yr',-1],['r3','3 yr',-1],['r5','5 yr',-1]];
const KEY='fundfinder-web',LOCAL=/^(127\.0\.0\.1|localhost)$/.test(location.hostname);
const st={type:'Equity',cat:'Flexi Cap',w:{...DEFW},view:'build',rf:null,sel:null,vs:'',sort:'rank',dir:1,all:false,find:''};
let meta,funds,auto,ranked=[],unranked=[],pts=[];
const pc=(x,d=1)=>x==null?'–':(x*100).toFixed(d)+'%',num=x=>x===Infinity?'None down':x.toFixed(2);
const sd=x=>pc(x,x<.02?2:1);
const day=s=>new Date(s+'T00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}),mon=s=>new Date(s+'T00:00').toLocaleDateString('en-IN',{month:'short',year:'numeric'});
const ord=n=>n+(n%100>10&&n%100<14?'th':['th','st','nd','rd'][n%10]||'th');
const med=a=>{a=a.filter(x=>x!=null).sort((x,y)=>x-y);const m=a.length>>1;return a.length?a.length%2?a[m]:(a[m-1]+a[m])/2:null};
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const lower=c=>/^(ELSS|10-)/.test(c)?c:c.replace(/ \(.*/,'').toLowerCase().replace('psu','PSU');
const short=n=>{const c=st.cat.replace(/ \(.*| \/.*/,'').replace(/ /g,'\\s?').replace('&','(&|and)');const s=n.replace(/\bfund\b/ig,'').replace(new RegExp(c,'i'),'').replace(/[\s-]+$/,'').replace(/\s+/g,' ').trim();return s.length>1?s:n};
const ticks=(a,b,n)=>{const raw=(b-a)/n,p=10**Math.floor(Math.log10(raw)),s=[1,2,5,10].find(k=>k*p>=raw)*p,o=[];for(let v=Math.ceil(a/s-1e-9)*s;v<=b+s*1e-6;v+=s)o.push(+v.toFixed(10));return o};
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify({type:st.type,cat:st.cat,w:st.w,rf:st.rf,view:st.view,b:{...st.b,client:''}}))}catch{}};
const svg=(t,a)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',t);for(const k in a)e.setAttribute(k,a[k]);return e};

function controls(){
  $('types').innerHTML=Object.keys(meta.categories).map(t=>`<button type="button" data-t="${t}" aria-pressed="${t===st.type}">${t}</button>`).join('');
  $('category').innerHTML=meta.categories[st.type].map(c=>`<option value="${esc(c)}"${c===st.cat?' selected':''}>${esc(c)} (${funds.filter(f=>f.type===st.type&&f.category===c).length})</option>`).join('');
  $('rf').value=((st.rf??auto)*100).toFixed(2);
}
function setCat(type,cat){st.type=type;st.cat=cat;st.sel=null;st.vs='';st.all=false;st.find=$('search').value='';controls();draw();
  if(st.view==='screen'&&location.hash.slice(1)!==slug(type+' '+cat))location.hash=slug(type+' '+cat)}
function setView(v){st.view=v;for(const e of document.querySelectorAll('[data-view]'))e.hidden=e.dataset.view!==v;
  document.querySelectorAll('#modes button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.m===v)));
  const h=v==='build'?'build':slug(st.type+' '+st.cat);if(location.hash.slice(1)!==h)location.hash=h;
  if(v==='screen')draw();else build();}
function fromHash(){for(const t in meta.categories)for(const c of meta.categories[t])if(slug(t+' '+c)===location.hash.slice(1))return[t,c]}

function draw(){
  save();if(st.view!=='screen')return;
  const tot=F.reduce((s,k)=>s+st.w[k],0);
  for(const k of F){const e=$('w-'+k);e.value=st.w[k];e.style.setProperty('--p',st.w[k]+'%');$('v-'+k).textContent=(tot?Math.round(st.w[k]/tot*100):0)+'%'}
  document.querySelectorAll('#presets button').forEach(b=>b.setAttribute('aria-pressed',String(F.every((k,i)=>PRE[b.textContent][i]===st.w[k]))));
  ({ranked,unranked}=Calc.rank(funds.filter(f=>f.type===st.type&&f.category===st.cat),st.w,st.rf??auto));
  const n=ranked.length;
  $('head').textContent=!n?`No ${lower(st.cat)} fund has a 3-year record yet`:!tot?'Give at least one factor some weight':`${ranked[0].name} ranks first of ${n} ${lower(st.cat)} fund${n>1?'s':''}`;
  drawMap();detail();table();
}
function drawMap(){
  const s=$('map'),W=s.clientWidth,H=s.clientHeight,m={l:46,r:18,t:16,b:44};if(!W)return;
  s.querySelectorAll('.tmp').forEach(e=>e.remove());$('tip').hidden=true;
  const old=new Map([...s.querySelectorAll('circle')].map(c=>[c.dataset.c,c]));
  if(!ranked.length){old.forEach(c=>c.remove());pts=[];return}
  const ext=(a,p)=>{const lo=Math.min(...a),hi=Math.max(...a),d=(hi-lo||Math.abs(hi)*.1||.01)*p;return[lo-d,hi+d]};
  const[x0,x1]=ext(ranked.map(f=>f.sd),.07),[y0,y1]=ext(ranked.map(f=>f.r3),.09);
  const X=v=>m.l+(v-x0)/(x1-x0)*(W-m.l-m.r),Y=v=>H-m.b-(v-y0)/(y1-y0)*(H-m.t-m.b);
  const add=(t,a,txt)=>{const e=svg(t,{...a,class:'tmp '+(a.class||'')});if(txt!=null)e.textContent=txt;return e},g=[];
  const fmt=tk=>{const step=Math.abs(tk[1]-tk[0]);return v=>(v*100).toFixed(step<.001?2:step<.01?1:0)+'%'};
  const yt=ticks(y0,y1,5),xt=ticks(x0,x1,W<500?5:6),fy=fmt(yt),fx=fmt(xt);
  yt.forEach(v=>g.push(add('line',{class:'gl',x1:m.l,x2:W-m.r,y1:Y(v),y2:Y(v)}),add('text',{class:'ax',x:m.l-8,y:Y(v)+4,'text-anchor':'end'},fy(v))));
  xt.forEach(v=>g.push(add('text',{class:'ax',x:X(v),y:H-m.b+20,'text-anchor':'middle'},fx(v))));
  g.push(add('text',{class:'ax',x:W-m.r,y:H-4,'text-anchor':'end'},'Standard deviation'),add('text',{class:'ax',x:m.l+6,y:m.t-3},'3-year return, % a year'));
  s.prepend(...g);
  pts=ranked.map(f=>({f,x:X(f.sd),y:Y(f.r3)}));
  [...pts].reverse().forEach(p=>{const c=old.get(p.f.code)||svg('circle',{'data-c':p.f.code,cx:0,cy:0});old.delete(p.f.code);
    const on=p.f.code===st.sel;c.style.transform=`translate(${p.x}px,${p.y}px)`;c.setAttribute('r',4+p.f.score/100*8);
    c.setAttribute('fill',on?'#ff6f59':'#e6f5c8');c.setAttribute('fill-opacity',on?1:.16+.84*(p.f.score/100)**2);c.setAttribute('stroke','#00463c');c.setAttribute('stroke-width',2);
    if(!c.isConnected)s.append(c)});
  old.forEach(c=>c.remove());
  const used=[];
  [...new Set([pts.find(p=>p.f.code===st.sel),...pts.slice(0,W<500?3:5)])].filter(Boolean).forEach(p=>{const t=add('text',{class:'lb'},short(p.f.name).slice(0,30));s.append(t);
    const w=t.getComputedTextLength(),spots=[[p.x+16,p.y+5],[p.x-16-w,p.y+5],[p.x-w/2,p.y-17],[p.x-w/2,p.y+26]];
    const fits=spots.filter(([x,y])=>x>m.l&&x+w<W-2&&y>m.t+8&&y<H-m.b&&!used.some(u=>x<u[0]+u[2]+6&&x+w+6>u[0]&&Math.abs(y-u[1])<17));
    const hits=([x,y])=>pts.filter(o=>o!==p&&o.x>x-8&&o.x<x+w+8&&o.y>y-18&&o.y<y+8).length,ok=fits.sort((a,b)=>hits(a)-hits(b))[0];
    if(ok){t.setAttribute('x',ok[0]);t.setAttribute('y',ok[1]);used.push([ok[0],ok[1],w])}else t.remove()});
}
const near=e=>{const r=$('map').getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;let b=null,d=34;for(const p of pts){const q=Math.hypot(p.x-x,p.y-y);if(q<d){d=q;b=p}}return b};
function place(tip,x,y,W){tip.hidden=false;tip.style.left=Math.max(0,Math.min(x+14,W-tip.offsetWidth))+'px';tip.style.top=Math.max(0,y-tip.offsetHeight-14)+'px'}

function detail(){
  const n=ranked.length;$('detail').hidden=!n;if(!n)return;
  const f=ranked.find(f=>f.code===st.sel)||ranked[0],m=k=>med(ranked.map(g=>g[k]));
  const fig=(l,v,a)=>`<div><span class="small">${l}</span><span class="big">${v}</span><span class="small">${a}</span></div>`;
  $('detail').innerHTML=`<div class="row"><div><h2>${esc(f.name)}</h2><p class="small" style="margin-top:6px">Ranked ${ord(f.rank)} of ${n}. In the top half in ${f.topHalf} of 25 readings, and in the top quarter in ${f.q1}.</p></div></div>
  ${f.flags.map(x=>`<p class="warn"><b>${esc(x.label)}.</b> ${esc(x.text)}</p>`).join('')}
  <div class="figs">${fig('Score',f.score.toFixed(0),'out of 100')}${fig('3-year return',pc(f.r3),'category middle '+pc(m('r3')))}${fig('Std deviation',sd(f.sd),'category middle '+sd(m('sd')))}${fig('Sharpe',num(f.sharpe),'category middle '+num(m('sharpe')))}${fig('Sortino',num(f.sortino),'category middle '+num(m('sortino')))}${fig('Largest fall',pc(f.dd),'category middle '+pc(m('dd')))}</div>
  <div class="two"><div><div class="row"><h3 id="gt"></h3><select id="vs" class="lite" aria-label="Compare with another fund"><option value="">Compare with another fund</option>${[...ranked].sort((a,b)=>a.name.localeCompare(b.name)).filter(g=>g!==f).map(g=>`<option value="${g.code}"${g.code===st.vs?' selected':''}>${esc(g.name)}</option>`).join('')}</select></div>
  <div class="key" id="key"></div><div class="plot"><svg id="grow" role="img" aria-label="Growth of 10,000 rupees"></svg><div id="tip2" class="tip" hidden></div></div></div>
  <div><h3 style="margin-bottom:14px">Where it stands in its category</h3>${F.map(k=>`<div class="bar"><span>${L[k]}<b>${ord(f.pos[k])} of ${n}</b></span><u><i style="width:${f.pct[k]}%"></i></u></div>`).join('')}
  <h3 style="margin-top:24px">Quartile of 1-year return, each month</h3><div class="q">${f.readings.map((q,i)=>`<i class="q${q||0}" style="height:${q?(5-q)*25:4}%;min-height:20px" title="Year to ${day(meta.dates[meta.dates.length-25+i])}: ${q?'Q'+q:'no data'}">${q||''}</i>`).join('')}</div><div class="row small"><span>${mon(meta.dates[meta.dates.length-25])}</span><span>1 is best</span><span>${mon(meta.dates[meta.dates.length-1])}</span></div></div></div>`;
  $('vs').onchange=e=>{st.vs=e.target.value;grow(f)};grow(f);ro.disconnect();ro.observe($('grow'));ro.observe($('map'));
}
function grow(f){
  const s=$('grow'),W=s.clientWidth,H=s.clientHeight,m={l:62,r:12,t:12,b:28},g=ranked.find(x=>x.code===st.vs&&x!==f);if(!W)return;
  const N=f.navs.length,first=x=>{let i=N-1;while(i>0&&x.navs[i-1])i--;return i},a=Math.max(first(f),g?first(g):0);
  const peers=ranked.filter(x=>first(x)<=a),line=x=>x.navs.slice(a).map(v=>v/x.navs[a]*1e4);
  const mid=line(f).map((_,i)=>med(peers.map(p=>p.navs[a+i]/p.navs[a]*1e4)));
  const S=[{n:'Category middle',v:mid,c:'var(--mid)',d:1},...(g?[{n:g.name,v:line(g),c:'var(--coral)'}]:[]),{n:f.name,v:line(f),c:'var(--acc)'}];
  const rs=v=>'₹'+Math.round(v).toLocaleString('en-IN'),all=S.flatMap(x=>x.v),lo=Math.min(...all),hi=Math.max(...all),p=(hi-lo)*.06||1,c=N-a;
  const X=i=>m.l+i/(c-1)*(W-m.l-m.r),Y=v=>H-m.b-(v-lo+p)/(hi-lo+2*p)*(H-m.t-m.b);
  $('gt').textContent=`Growth of ₹10,000 since ${mon(meta.dates[a])}`;
  $('key').innerHTML=[...S].reverse().map(x=>`<span><i style="background:${x.c}"></i>${esc(x.n)} <b>${rs(x.v[c-1])}</b></span>`).join('');
  const xs=meta.dates.slice(a).map((d,i)=>[d,i]).filter(([d])=>d.slice(5,7)==='12');
  s.innerHTML=ticks(lo-p,hi+p,4).map(v=>`<line class="gl" x1="${m.l}" x2="${W-m.r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${m.l-8}" y="${Y(v)+4}" text-anchor="end">${rs(v)}</text>`).join('')
   +xs.filter(([,i])=>X(i)<W-40).map(([d,i])=>`<text class="ax" x="${X(i)}" y="${H-6}" text-anchor="middle">${mon(d)}</text>`).filter((_,i)=>W>520||i%2===0).join('')
   +S.map(x=>`<path fill="none" stroke="${x.c}" stroke-width="2" stroke-linejoin="round"${x.d?' stroke-dasharray="5 4"':''} d="M${x.v.map((v,i)=>X(i).toFixed(1)+' '+Y(v).toFixed(1)).join('L')}"/>`).join('')+`<line id="cross" y1="${m.t}" y2="${H-m.b}" stroke="var(--mute)" visibility="hidden"/>`;
  s.onpointermove=e=>{const x=e.clientX-s.getBoundingClientRect().left,i=Math.max(0,Math.min(c-1,Math.round((x-m.l)/(W-m.l-m.r)*(c-1))));
    const l=$('cross');l.setAttribute('x1',X(i));l.setAttribute('x2',X(i));l.setAttribute('visibility','visible');
    $('tip2').innerHTML=`<b>${day(meta.dates[a+i])}</b>`+[...S].reverse().map(x=>`<br>${esc(x.n)}: ${rs(x.v[i])}`).join('');place($('tip2'),X(i),m.t+90,W)};
  s.onpointerleave=()=>{$('tip2').hidden=true;$('cross').setAttribute('visibility','hidden')};
}
const ro=new ResizeObserver(()=>{if(!meta||!ranked.length||st.view!=='screen')return;drawMap();grow(ranked.find(f=>f.code===st.sel)||ranked[0])});
const strip=r=>`<svg viewBox="0 0 125 24" width="125" height="24" preserveAspectRatio="none" style="max-width:100%" aria-hidden="true">${r.map((q,i)=>q?`<rect x="${i*5}" y="${(q-1)*6}" width="4" height="${(5-q)*6}" fill="var(--q${q})"/>`:'').join('')}</svg>`;
function table(){
  const n=ranked.length,w=[];
  $('lt').textContent=`All ${st.cat} funds, ranked`;
  if(st.type==='Debt')w.push('These figures cannot show credit quality or duration. Check both in the factsheet before shortlisting a debt fund.');
  if(['Overnight','Liquid','Money Market','Arbitrage'].includes(st.cat))w.push('Returns in this category are nearly identical, so small differences can move a fund many places. Cost and credit quality matter more than rank here.');
  if(st.cat.startsWith('Sectoral /'))w.push('This category mixes very different sectors and themes. A high rank may only mean the theme did well, so compare funds with the same theme.');
  if(n&&n<8)w.push(`Only ${n} fund${n>1?'s':''} can be ranked here, so quartiles and scores mean little.`);
  $('warns').innerHTML=w.map(t=>`<p class="warn">${t}</p>`).join('');
  document.querySelector('.rt thead').innerHTML='<tr>'+COLS.map(([k,l])=>`<th scope="col" class="${k==='name'?'l':''}" aria-sort="${st.sort!==k?'none':st.dir>0?'ascending':'descending'}"><button type="button" data-k="${k}">${l}${st.sort===k?st.dir>0?' ↑':' ↓':''}</button></th>`).join('')+'</tr>';
  const q=st.find.trim().toLowerCase(),rows=ranked.filter(f=>f.name.toLowerCase().includes(q)).sort((a,b)=>{const x=a[st.sort],y=b[st.sort];if(x===y)return a.rank-b.rank;if(x==null)return 1;if(y==null)return-1;return st.dir*(typeof x==='string'?x.localeCompare(y):x<y?-1:1)});
  const sel=st.sel||ranked[0]?.code,vis=st.all||q?rows:rows.slice(0,15);
  document.querySelector('.rt tbody').innerHTML=vis.map(f=>`<tr data-c="${f.code}"${f.code===sel?' class="on"':''}><td class="rk">${f.rank}</td><td class="l"><button type="button" class="nm" data-r="${f.rank}">${esc(f.name)}</button>${f.flags.length?'<br>'+f.flags.map(x=>`<span class="tag" title="${esc(x.text)}">${esc(x.label)}</span>`).join(''):''}</td><td class="sct" data-l="Score"><span class="sc">${f.score.toFixed(0)}</span></td>`
   +[['Quartiles',strip(f.readings)],['Sortino',num(f.sortino)],['Sharpe',num(f.sharpe)],['Std dev',sd(f.sd)],['Largest fall',pc(f.dd)],['1 yr',pc(f.r1)],['3 yr',pc(f.r3)],['5 yr',pc(f.r5)]].map(([l,v],i)=>`<td data-l="${l}"${i?'':' aria-label="In the top half in '+f.topHalf+' of 25 readings"'}>${v}</td>`).join('')+'</tr>').join('');
  document.querySelector('.rt').hidden=!rows.length;$('none').hidden=!!rows.length;$('none').textContent=q?'No ranked fund matches your search.':'No fund in this category has 3 years of history yet. See the list below.';
  $('more').hidden=vis.length===rows.length&&!(st.all&&rows.length>15&&!q);$('more').textContent=st.all?'Show top 15':`Show all ${rows.length} funds`;
  $('copy').disabled=!n;
  $('unr').hidden=!unranked.length;$('unr').firstElementChild.textContent=`Not ranked: ${unranked.length} fund${unranked.length>1?'s':''} without a full 3-year record`;
  $('unr').lastElementChild.innerHTML=unranked.map(f=>`<li>${esc(f.name)}: ${esc(f.why)}</li>`).join('');
}
function select(code,go){st.sel=code;drawMap();detail();table();if(go)$('detail').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})}

$('weights').innerHTML=F.map(k=>`<div class="w"><label for="w-${k}">${L[k]}<b id="v-${k}"></b></label><input type="range" id="w-${k}" data-k="${k}" min="0" max="100" step="5"></div>`).join('');
$('presets').innerHTML=Object.keys(PRE).map(p=>`<button type="button">${p}</button>`).join('');
$('weights').oninput=e=>{st.w[e.target.dataset.k]=+e.target.value;if(meta)draw()};
$('presets').onclick=e=>{const p=PRE[e.target.textContent];if(p&&meta){F.forEach((k,i)=>st.w[k]=p[i]);draw()}};
$('types').onclick=e=>{const t=e.target.dataset.t;if(t)setCat(t,meta.categories[t].includes('Flexi Cap')?'Flexi Cap':meta.categories[t].includes('Aggressive Hybrid')?'Aggressive Hybrid':'Corporate Bond')};
$('category').onchange=e=>setCat(st.type,e.target.value);
$('rf').onchange=e=>{const v=parseFloat(e.target.value);st.rf=v>=0&&v<=15?v/100:null;controls();draw()};
$('search').oninput=e=>{st.find=e.target.value;table()};
$('more').onclick=()=>{st.all=!st.all;table()};
document.querySelector('.rt thead').onclick=e=>{const k=e.target.dataset.k;if(!k)return;if(st.sort===k)st.dir*=-1;else{st.sort=k;st.dir=COLS.find(c=>c[0]===k)[2]}table();document.querySelector(`[data-k="${k}"]:not(input)`).focus()};
document.querySelector('.rt tbody').onclick=e=>{const r=e.target.closest('tr');if(r)select(r.dataset.c,true)};
$('map').onpointermove=e=>{const p=near(e);if(!p){$('tip').hidden=true;return}
  $('tip').innerHTML=`<b>${esc(p.f.name)}</b><br>Ranked ${ord(p.f.rank)}, score ${p.f.score.toFixed(0)}<br>3-year return ${pc(p.f.r3)}, std dev ${sd(p.f.sd)}`;place($('tip'),p.x,p.y,$('map').clientWidth)};
$('map').onpointerleave=()=>{$('tip').hidden=true};
$('map').onclick=e=>{const p=near(e);if(p)select(p.f.code)};
$('copy').onclick=async()=>{const t=[`${st.cat} funds, data to ${day(meta.asOf)}`,['Rank','Fund','Score','Sortino','Sharpe','Std dev','Largest fall','1 yr','3 yr','5 yr'].join('\t'),...ranked.slice(0,10).map(f=>[f.rank,f.name,f.score.toFixed(0),num(f.sortino),num(f.sharpe),sd(f.sd),pc(f.dd),pc(f.r1),pc(f.r3),pc(f.r5)].join('\t')),'Weights: '+F.map(k=>`${L[k]} ${$('v-'+k).textContent}`).join(', '),'Past performance may not be sustained.'].join('\n');
  try{await navigator.clipboard.writeText(t);$('copy').textContent='Copied'}catch{$('copy').textContent='Copy was blocked'}setTimeout(()=>$('copy').textContent='Copy top 10',2000)};
addEventListener('hashchange',()=>{if(!meta)return;const h=fromHash();if(h){if(st.view!=='screen')setView('screen');if(h[0]!==st.type||h[1]!==st.cat)setCat(...h)}else if(location.hash==='#build'&&st.view!=='build')setView('build')});
$('modes').onclick=e=>{const m=e.target.dataset.m;if(m&&meta)setView(m)};

async function load(){
  const[a,b]=await Promise.all([fetch('meta.json'),fetch('funds.json')]);
  if(LOCAL&&(a.status===404||b.status===404))return refresh();
  if(!a.ok||!b.ok)throw Error('The fund data could not be loaded. Reload the page to try again.');
  meta=await a.json();funds=await b.json();auto=Calc.overnightRate(funds)??.06;
  if(!meta.categories[st.type]?.includes(st.cat)){st.type='Equity';st.cat='Flexi Cap'}
  for(const k of F)if(typeof st.w[k]!=='number')st.w[k]=DEFW[k];
  const h=fromHash();if(h){[st.type,st.cat]=h;st.view='screen'}else if(location.hash==='#build')st.view='build';
  $('asof').textContent='Figures to '+day(meta.asOf);$('refresh').hidden=!LOCAL;$('main').hidden=false;
  $('notes').lastElementChild.innerHTML=[`${funds.length.toLocaleString('en-IN')} funds, downloaded from AMFI on ${day(meta.refreshed.slice(0,10))}.`,'Figures use the last completed month-end, so they can be compared with monthly factsheets.',"Index funds, ETFs, funds of funds, retirement and children's funds are not covered.",
   meta.unlabelled.length&&"Left out because AMFI's file has no identifiable regular growth NAV: "+meta.unlabelled.join(', ')+'.',meta.unknownCategories.length&&'AMFI categories not recognised, so their funds are left out: '+meta.unknownCategories.join(', ')+'.'].filter(Boolean).map(t=>`<li>${esc(t)}</li>`).join('');
  controls();setView(st.view==='screen'?'screen':'build');
}
async function refresh(){
  $('refresh').disabled=true;$('err').hidden=true;
  try{await fetch('/api/refresh',{method:'POST',headers:{'X-Fund-Finder':'1'}});
    for(;;){const s=await(await fetch('/api/status')).json();$('asof').textContent=`${s.message} (${Math.round(s.done/s.total*100)}%)`;if(!s.running){if(s.error)throw Error(s.error);break}await new Promise(r=>setTimeout(r,700))}
    await load()}catch(e){fail(e);if(meta)$('asof').textContent='Figures to '+day(meta.asOf)}
  $('refresh').disabled=false;
}
const fail=e=>{$('err').hidden=false;$('err').textContent=e instanceof TypeError?(LOCAL?'Cannot reach Fund Finder. Check that its window is still open, then reload this page.':'The fund data could not be loaded. Check your connection and reload the page.'):e.message;if(!meta)$('asof').textContent='No data loaded'};
$('refresh').onclick=refresh;
const start=d=>{try{Object.assign(st,JSON.parse(localStorage.getItem(KEY))||{})}catch{}Object.assign(st,d?.st||{});st.b={...BDEF,...st.b};$('search').value=st.find;load().catch(fail)};
