'use strict';
/* Portfolio builder: client inputs -> category mix (allocation grid) -> best fund per category -> proposal. */
const HZ=[['3m','Under 3 months'],['1y','3 months to 1 year'],['3y','1 to 3 years'],['5y','3 to 5 years'],['7y','5 to 7 years'],['10y','7 to 10 years'],['10p','Over 10 years']];
const RISK=['Low','Medium','High'],SHORT_H=['3m','1y'];
const BDEF={mode:'lump',amt:500000,h:'10y',risk:1,client:'',swap:{},edit:{}};
// Starting suggestions only; the user sets their firm's view in the grid editor.
const RAW={
  '3m':['Liquid 100','Liquid 100','Liquid 100'],
  '1y':['Money Market 60|Ultra Short Term 40','Money Market 50|Arbitrage 50','Arbitrage 60|Money Market 40'],
  '3y':['Banking & PSU Debt 40|Corporate Bond 40|Conservative Hybrid 20','Corporate Bond 35|Short Term 30|Equity Savings 35','Balanced Advantage 50|Corporate Bond 25|Short Term 25'],
  '5y':['Balanced Advantage 40|Corporate Bond 30|Banking & PSU Debt 30','Balanced Advantage 50|Multi Asset Allocation 25|Corporate Bond 25','Flexi Cap 35|Balanced Advantage 35|Multi Asset Allocation 30'],
  '7y':['Balanced Advantage 50|Large Cap 20|Corporate Bond 30','Flexi Cap 35|Large Cap 25|Balanced Advantage 40','Flexi Cap 40|Large & Mid Cap 30|Value 30'],
  '10y':['Balanced Advantage 40|Large Cap 30|Flexi Cap 30','Flexi Cap 40|Large & Mid Cap 30|Large Cap 30','Flexi Cap 35|Large & Mid Cap 25|Mid Cap 20|Value 20'],
  '10p':['Flexi Cap 40|Large Cap 30|Balanced Advantage 30','Flexi Cap 40|Large & Mid Cap 30|Value 30','Flexi Cap 30|Large & Mid Cap 20|Mid Cap 25|Small Cap 25']};
const parseMix=s=>s.split('|').map(x=>{const m=x.trim().match(/^(.*) (\d+)$/);return[m[1],+m[2]]});
const defGrid=()=>{const g={};for(const[k]of HZ)g[k]=RAW[k].map(parseMix);return{lump:g,sip:JSON.parse(JSON.stringify(g))}};
const GKEY='fundfinder-grid',DKEY='fundfinder-me';
let grid=null,ed=null;
try{grid=JSON.parse(localStorage.getItem(GKEY))}catch{}
if(!['lump','sip'].every(m=>HZ.every(([k])=>Array.isArray(grid?.[m]?.[k])&&grid[m][k].length===3)))grid=defGrid();
const saveGrid=()=>{try{localStorage.setItem(GKEY,JSON.stringify(grid))}catch{}};
// Rough equity share of each hybrid category, for the "about x% equity" line.
const EQ={'Aggressive Hybrid':70,'Balanced Hybrid':50,'Conservative Hybrid':20,'Balanced Advantage':50,'Multi Asset Allocation':50,'Equity Savings':35,'Arbitrage':0};
const AVOID=['Sharp fall','One-off gain','Side pocket','Below risk-free'];
const typeOf=c=>Object.keys(meta.categories).find(t=>meta.categories[t].includes(c));
const eqOf=c=>{const t=typeOf(c);return t==='Equity'?100:t==='Hybrid'?EQ[c]??50:0};
const COL={Equity:['#e6f5c8','#c4e39c','#a2cf78','#86bd5c'],Hybrid:['#a9dccb','#86c9b3','#66b49c'],Debt:['#5c9c88','#4c8a77','#3f7a68']};
const colour=P=>{const n={};return P.map(p=>{const c=COL[p.t]||['#888'];n[p.t]=(n[p.t]||0)+1;return c[(n[p.t]-1)%c.length]})};
const rs=v=>'₹'+Math.round(v).toLocaleString('en-IN');
const blocked=()=>st.b.mode==='sip'&&SHORT_H.includes(st.b.h);
const mixNow=()=>blocked()?null:grid[st.b.mode][st.b.h][st.b.risk];
const hLabel=()=>HZ.find(h=>h[0]===st.b.h)[1].toLowerCase();

function picks(){
  const mix=mixNow();if(!mix)return[];
  const used=new Set(),rf=st.rf??auto,bad=f=>f.flags.find(x=>AVOID.includes(x.label));
  return mix.map(([cat,pct])=>{
    const t=typeOf(cat),R=t?Calc.rank(funds.filter(f=>f.type===t&&f.category===cat),st.w,rf).ranked:[];
    let f=R.find(x=>x.code===st.b.swap[cat]),why='';const chosen=!!f;
    if(!f){f=R.find(x=>!bad(x)&&!used.has(x.amc))||R.find(x=>!bad(x))||R[0];
      const top=R[0];
      if(f&&top&&f!==top)why=bad(top)?`${top.name} ranks higher but is flagged: ${bad(top).label.toLowerCase()}.`:used.has(top.amc)?`${top.name} ranks higher but its fund house is already in this portfolio.`:'';}
    if(f)used.add(f.amc);
    return{cat,pct,t,R,f,why,chosen,bad:f&&bad(f)};});
}
function amounts(P){
  const step=st.b.mode==='sip'?100:1000,a=P.map(p=>Math.floor(st.b.amt*p.pct/100/step)*step);
  if(P.length){const big=P.reduce((i,p,j)=>p.pct>P[i].pct?j:i,0);a[big]+=st.b.amt-a.reduce((s,x)=>s+x,0)}
  return P.map((p,i)=>st.b.edit[p.cat]??a[i]);
}

function build(){
  if(!meta)return;save();
  const b=st.b;
  document.querySelectorAll('#bmode button').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.v===b.mode)));
  document.querySelectorAll('#brisk button').forEach(x=>x.setAttribute('aria-pressed',String(+x.dataset.v===b.risk)));
  $('bamtl').textContent=b.mode==='sip'?'Monthly SIP amount':'Amount to invest';
  if(document.activeElement!==$('bamt'))$('bamt').value=b.amt?rs(b.amt):'';
  $('bh').innerHTML=HZ.map(([k,l])=>`<option value="${k}"${k===b.h?' selected':''}${b.mode==='sip'&&SHORT_H.includes(k)?' disabled':''}>${l}</option>`).join('');
  if(document.activeElement!==$('bclient'))$('bclient').value=b.client;
  const P=picks(),A=amounts(P),tot=A.reduce((s,x)=>s+x,0);
  heroAlloc(P,A,tot);proposal(P,A,tot);gridTable();
}
function heroAlloc(P,A,tot){
  const b=st.b,el=$('alloc');
  if(blocked()){el.innerHTML='<p class="amt big">Choose a longer horizon</p><p>A SIP needs at least a year to average out market swings. For money needed sooner, choose a lump sum.</p>';return}
  if(!b.amt){el.innerHTML='<p class="amt big">Enter an amount</p><p>The suggested mix and funds appear here.</p>';return}
  const eq=tot?Math.round(P.reduce((s,p,i)=>s+eqOf(p.cat)*A[i],0)/tot):0,C=colour(P);
  el.innerHTML=`<p class="small">Suggested mix for a ${RISK[b.risk].toLowerCase()}-risk ${b.mode==='sip'?'monthly SIP':'lump sum'}, ${hLabel()}</p>
  <p class="amt big">${rs(tot)}${b.mode==='sip'?'<span class="small"> a month</span>':''}</p>
  <p>${eq===100?'All in equity funds':eq===0?'All in debt and cash funds':`About ${eq}% in equity and ${100-eq}% in debt and cash`}</p>
  <div class="sbar" aria-hidden="true">${P.map((p,i)=>`<i style="flex-grow:${A[i]};background:${C[i]}"></i>`).join('')}</div>
  <ul class="segs">${P.map((p,i)=>`<li><i class="sw" style="background:${C[i]}"></i><span>${esc(p.cat)} <span class="small">${esc(p.t||'category not found')}</span></span><b>${tot?Math.round(A[i]/tot*100):0}%</b><b>${rs(A[i])}</b></li>`).join('')}</ul>
  <p class="small" style="margin-top:12px">From your allocation grid, which you can change below. Funds are picked with your ranking weights from the screener.</p>`;
}

function reason(p){
  const f=p.f,n=p.R.length,mdd=med(p.R.map(g=>g.dd));
  let s=`Ranked ${ord(f.rank)} of ${n} ${lower(p.cat)} funds with your weights. In the top half of its category in ${f.topHalf} of 25 monthly readings. Largest fall in 3 years ${pc(f.dd)}, against ${pc(mdd)} for the category middle.`;
  if(p.why)s+=' '+p.why;
  if(p.bad)s+=` Flagged: ${p.bad.text}`;
  return s;
}
function proposal(P,A,tot){
  const b=st.b,me=getMe();
  $('ph').textContent=`Proposal for ${b.client.trim()||'your client'}`;
  $('psub').textContent=`${b.mode==='sip'?'Monthly SIP':'Lump sum'} · ${HZ.find(h=>h[0]===b.h)[1]} · ${RISK[b.risk]} risk · ${new Date().toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'})}${me.name?` · Prepared by ${me.name}${me.arn?' ('+me.arn+')':''}`:''}`;
  document.querySelectorAll('.asof2').forEach(e=>e.textContent=day(meta.asOf));
  const w=[];
  if(blocked())w.push('No proposal: a SIP needs a horizon of at least a year.');
  P.forEach((p,i)=>{if(!p.f)w.push(`No ${p.cat} fund has a 3-year record, so this part of the mix is empty. Change the grid or pick another category.`);
    else if(A[i]&&A[i]<1000)w.push(`${rs(A[i])} in ${p.f.name} may be below the scheme's minimum. Check before investing.`)});
  if(tot&&b.amt&&tot!==b.amt)w.push(`Fund amounts add up to ${rs(tot)}, which is ${rs(Math.abs(tot-b.amt))} ${tot>b.amt?'more':'less'} than the ${rs(b.amt)} entered above.`);
  $('pwarn').innerHTML=w.map(t=>`<p class="warn">${esc(t)}</p>`).join('');
  $('prows').innerHTML=P.map((p,i)=>!p.f?'':`<div class="pr"><div><h3>${esc(p.f.name)}</h3><span class="small">${esc(p.cat)} · ${esc(p.f.amc)} · regular plan, growth</span><p class="small">${esc(reason(p))}</p></div>
   <div><label for="pa-${i}">Amount</label><input id="pa-${i}" class="fld2" data-cat="${esc(p.cat)}" type="text" inputmode="numeric" value="${rs(A[i])}"><span class="small">${tot?Math.round(A[i]/tot*100):0}% of the total</span></div>
   <div class="noprint"><label for="ps-${i}">Change fund</label><select id="ps-${i}" class="fld2" data-cat="${esc(p.cat)}">${p.R.slice(0,25).map(g=>`<option value="${g.code}"${g===p.f?' selected':''}>${g.rank}. ${esc(g.name)}${g.flags.some(x=>AVOID.includes(x.label))?' (flagged)':''}</option>`).join('')}</select></div></div>`).join('');
  $('ptot').innerHTML=tot?`<span>Total${b.mode==='sip'?' each month':''}</span><b>${rs(tot)}</b>`:'';
  $('pcopy').disabled=!tot;$('pprint').hidden=!LOCAL;
}
function proposalText(){
  const b=st.b,P=picks(),A=amounts(P),tot=A.reduce((s,x)=>s+x,0),me=getMe();
  const eq=tot?Math.round(P.reduce((s,p,i)=>s+eqOf(p.cat)*A[i],0)/tot):0;
  return[`Mutual fund proposal for ${b.client.trim()||'you'}`,
    me.name?`Prepared by ${me.name}${me.arn?' ('+me.arn+')':''} on ${new Date().toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'})}`:'',
    `${b.mode==='sip'?'Monthly SIP':'Lump sum'} of ${rs(tot)} · ${HZ.find(h=>h[0]===b.h)[1]} · ${RISK[b.risk]} risk`,`About ${eq}% in equity and ${100-eq}% in debt and cash`,'',
    ...P.filter(p=>p.f).flatMap((p,i)=>[`${i+1}. ${p.f.name} (regular plan, growth) – ${rs(A[P.indexOf(p)])} (${Math.round(A[P.indexOf(p)]/tot*100)}%)`,`   ${p.cat}. ${reason(p)}`,'']),
    `Figures are from AMFI NAVs to ${day(meta.asOf)}. Past performance may not be sustained. This is a suggestion, not a financial plan. Mutual fund investments are subject to market risks; read all scheme-related documents carefully.`].filter((x,i)=>x!==''||i>3).join('\n');
}
function getMe(){try{return JSON.parse(localStorage.getItem(DKEY))||{}}catch{return{}}}

function gridTable(){
  const m=st.b.mode;$('gh').textContent=`Your allocation grid for ${m==='sip'?'SIPs':'lump sums'}`;
  const gt=document.querySelector('.gt');
  gt.tHead.innerHTML='<tr><th scope="col">Horizon</th>'+RISK.map(r=>`<th scope="col">${r} risk</th>`).join('')+'</tr>';
  gt.tBodies[0].innerHTML=HZ.map(([k,l])=>`<tr><th scope="row">${l}</th>${[0,1,2].map(r=>m==='sip'&&SHORT_H.includes(k)?`<td class="na" data-l="${RISK[r]} risk">Not offered for SIPs</td>`:
    `<td data-l="${RISK[r]} risk"><button type="button" class="cell${k===st.b.h&&r===st.b.risk?' cur':''}" data-h="${k}" data-r="${r}" aria-label="Edit ${RISK[r]} risk, ${l}">${grid[m][k][r].map(([c,p])=>`${esc(c)} ${p}%`).join('<br>')}</button></td>`).join('')}</tr>`).join('');
}
const CATS=()=>Object.entries(meta.categories).map(([t,cs])=>`<optgroup label="${t}">${cs.filter(c=>!/^Sectoral/.test(c)).map(c=>`<option>${esc(c)}</option>`).join('')}</optgroup>`).join('');
function editor(){
  const g=$('ged');if(!ed){g.hidden=true;return}g.hidden=false;
  const tot=ed.rows.reduce((s,r)=>s+(+r[1]||0),0),dup=new Set(ed.rows.map(r=>r[0])).size!==ed.rows.length,ok=tot===100&&ed.rows.length&&!dup;
  g.innerHTML=`<h3>${RISK[ed.r]} risk, ${HZ.find(h=>h[0]===ed.h)[1].toLowerCase()} (${st.b.mode==='sip'?'SIP':'lump sum'})</h3>
  ${ed.rows.map((r,i)=>`<div class="er"><select class="fld2" data-i="${i}" aria-label="Category ${i+1}">${CATS()}</select><input class="fld2" data-i="${i}" type="number" min="0" max="100" step="5" value="${r[1]}" aria-label="Share of category ${i+1}, %"><button type="button" data-x="${i}" aria-label="Remove category ${i+1}">✕</button></div>`).join('')}
  <div class="row" style="margin-top:10px"><button type="button" class="ghost" id="gadd">Add a category</button><span class="${ok?'small':''}" style="${ok?'':'color:var(--coral)'}">Total ${tot}%${dup?', and a category appears twice':tot!==100?', which must be 100%':''}</span></div>
  <div class="row" style="justify-content:flex-start;margin-top:14px"><button type="button" class="btn" id="gsave"${ok?'':' disabled'}>Save this cell</button><button type="button" class="ghost" id="gcancel">Cancel</button></div>`;
  g.querySelectorAll('select').forEach((s,i)=>s.value=ed.rows[i][0]);
}

const reset=()=>{st.b.edit={}};
const digits=v=>+String(v).replace(/[^\d]/g,'')||0;
$('bmode').onclick=e=>{const v=e.target.dataset.v;if(!v)return;st.b.mode=v;if(v==='sip'&&SHORT_H.includes(st.b.h))st.b.h='5y';if(v==='sip'&&st.b.amt>200000)st.b.amt=20000;if(v==='lump'&&st.b.amt<20000)st.b.amt=500000;reset();ed=null;editor();build()};
$('brisk').onclick=e=>{const v=e.target.dataset.v;if(v==null)return;st.b.risk=+v;reset();build()};
$('bh').onchange=e=>{st.b.h=e.target.value;reset();build()};
$('bamt').oninput=e=>{st.b.amt=digits(e.target.value);reset();build()};
$('bamt').onblur=e=>{e.target.value=st.b.amt?rs(st.b.amt):''};
$('bclient').oninput=e=>{st.b.client=e.target.value;$('ph').textContent=`Proposal for ${st.b.client.trim()||'your client'}`};
$('prows').onchange=e=>{const c=e.target.dataset.cat;if(!c)return;
  if(e.target.tagName==='SELECT'){st.b.swap[c]=e.target.value;delete st.b.edit[c]}else st.b.edit[c]=digits(e.target.value);
  const id=e.target.id;build();$(id)?.focus()};
$('pundo').onclick=()=>{st.b.swap={};st.b.edit={};build()};
$('pcopy').onclick=async()=>{try{await navigator.clipboard.writeText(proposalText());$('pcopy').textContent='Copied'}catch{$('pcopy').textContent='Copy was blocked'}setTimeout(()=>$('pcopy').textContent='Copy proposal',2000)};
$('pprint').onclick=()=>window.print();
const me=getMe();$('dname').value=me.name||'';$('darn').value=me.arn||'';
$('me').oninput=()=>{try{localStorage.setItem(DKEY,JSON.stringify({name:$('dname').value.trim(),arn:$('darn').value.trim()}))}catch{}if(meta)build()};
document.querySelector('.gt').onclick=e=>{const c=e.target.closest('.cell');if(!c)return;ed={h:c.dataset.h,r:+c.dataset.r,rows:grid[st.b.mode][c.dataset.h][+c.dataset.r].map(x=>[...x])};editor();$('ged').scrollIntoView({block:'nearest'})};
$('ged').oninput=e=>{const i=e.target.dataset.i;if(i==null)return;if(e.target.tagName==='SELECT')ed.rows[i][0]=e.target.value;else ed.rows[i][1]=+e.target.value||0;
  const id=[...$('ged').querySelectorAll('select,input')].indexOf(e.target);editor();$('ged').querySelectorAll('select,input')[id]?.focus()};
$('ged').onclick=e=>{const t=e.target;
  if(t.dataset.x!=null){ed.rows.splice(+t.dataset.x,1);editor()}
  else if(t.id==='gadd'){ed.rows.push(['Flexi Cap',0]);editor()}
  else if(t.id==='gsave'){grid[st.b.mode][ed.h][ed.r]=ed.rows.map(([c,p])=>[c,+p]);saveGrid();st.b.h=ed.h;st.b.risk=ed.r;reset();ed=null;editor();build()}
  else if(t.id==='gcancel'){ed=null;editor()}};
let armed=0;$('greset').onclick=()=>{if(Date.now()-armed<4000){grid=defGrid();saveGrid();ed=null;editor();reset();build();$('greset').textContent='Grid reset';armed=0}
  else{armed=Date.now();$('greset').textContent='Click again to reset the whole grid'}setTimeout(()=>{if(!armed||Date.now()-armed>=4000)$('greset').textContent='Reset grid to starting suggestions'},4100)};

// Boot (after both scripts so every function exists). Weight changes in the screener also re-pick funds here.
const hot=window.claude?.hot;hot?.snapshot?.(()=>({st}));
hot?.ready?hot.ready(start):start(hot?.data);
