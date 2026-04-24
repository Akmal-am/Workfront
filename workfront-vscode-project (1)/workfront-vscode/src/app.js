/* Workfront Pipeline Dashboard — App Logic */
/* Navigation, charts, filters, upload, status update */


// ═══════════════════════════════════════════════════════
// STATE
// ═══════════════════════════════════════════════════════
const PROJ = {};
let CURR = null;
let regFiltered = [], regPage = 0, regSortKey = 'ISO Number', regSortAsc = {};
const REG_PG = 100;
let updateIdx = -1;
const CHARTS = {};
const PAL = ['#0078d4','#107c10','#ff8c00','#c4262e','#5c2d91','#00b4d8','#f4be0a','#9a1c1c','#4f52b2','#008272','#737373','#a4262c'];
const UC = {}; let uci = 0;
function uc(n){ if(!UC[n]){UC[n]=PAL[uci%PAL.length];uci++;} return UC[n]; }
function P(){ return PROJ[CURR] || Object.values(PROJ)[0]; }
function pct(a,b){ return b>0 ? parseFloat((a/b*100).toFixed(1)) : 0; }
function fmt(n){ return Number(n).toLocaleString(); }
function toast(ico, msg){ 
  document.getElementById('toastIcon').textContent = ico;
  document.getElementById('toastMsg').textContent = msg;
  const t = document.getElementById('toast');
  t.classList.add('show');
  setTimeout(()=>t.classList.remove('show'), 3000);
}

// ═══════════════════════════════════════════════════════
// INIT
// ═══════════════════════════════════════════════════════
function initEmbedded(){
  Object.keys(EMBEDDED).forEach(code => {
    const e = EMBEDDED[code];
    PROJ[code] = {
      name: e.name, code, wmoe: e.wmoe,
      put_date: e.put_date || '',
      weekly_rows: e.weekly_rows || [],
      stats: e.data.stats,
      months: e.data.months || {},
      filters: e.data.filters || {},
      users: e.data.users || {detailers:{},checkers:{}},
      user_monthly: e.data.user_monthly || {},
      charts: e.data.charts || {},
      records: e.data.records || [],
      liveRecs: (e.data.records || []).slice(),
      lastLoad: new Date()
    };
  });
  CURR = Object.keys(PROJ)[0];
}

// ═══════════════════════════════════════════════════════
// NAVIGATION
// ═══════════════════════════════════════════════════════
const PAGE_TITLES = {
  home:'All Projects Overview', dash:'Project Dashboard',
  priority:'Priority Report', users:'Per User Status',
  register:'ISO Line Register', analytics:'Analytics',
  upload:'Upload & Sync'
};
function showPage(pg){
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.ni').forEach(n => n.classList.remove('active'));
  const pageEl = document.getElementById('page-'+pg);
  if(pageEl) pageEl.classList.add('active');
  const niEl = document.getElementById('ni-'+pg);
  if(niEl) niEl.classList.add('active');
  document.getElementById('pageTitle').textContent = PAGE_TITLES[pg] || pg;
  document.getElementById('pageSub').textContent = '';
  if(pg==='home') renderHome();
  if(pg==='dash') renderDash();
  if(pg==='priority') renderPriority();
  if(pg==='users') renderUsers();
  if(pg==='register'){ regFiltered=[...P().liveRecs]; regPage=0; renderRegister(); }
  if(pg==='analytics') renderAnalytics();
  if(pg==='upload') renderUploadPage();
}

// ═══════════════════════════════════════════════════════
// PROJECT SWITCHER
// ═══════════════════════════════════════════════════════
function buildPills(){
  const el = document.getElementById('pillsContainer');
  el.innerHTML = '';
  Object.values(PROJ).forEach(p => {
    const d = document.createElement('div');
    d.className = 'pill' + (p.code===CURR?' active':'');
    d.setAttribute('data-code', p.code);
    d.innerHTML = `<span style="width:5px;height:5px;border-radius:50%;background:currentColor;flex-shrink:0"></span>${p.name} <span style="opacity:.4;font-size:9px">${p.code}</span>`;
    d.onclick = function(){ switchProj(this.getAttribute('data-code')); };
    el.appendChild(d);
  });
}

function switchProj(code){
  CURR = code;
  const p = P();
  document.getElementById('sbIcon').textContent = code.substring(0,2);
  document.getElementById('sbIcon').style.background = uc(code);
  document.getElementById('sbName').textContent = p.name;
  document.getElementById('sbSub').textContent = code;
  document.getElementById('sbWmoe').textContent = 'W'+p.wmoe;
  document.getElementById('hdrRecs').textContent = fmt(p.liveRecs.length)+' Records';
  document.getElementById('hdrWmoe').textContent = 'WMOE '+p.wmoe;
  buildPills();
  fillRegFilters();
  fillUserDropdown();
  const active = document.querySelector('.page.active');
  if(active){
    const pg = active.id.replace('page-','');
    if(pg!=='home' && pg!=='upload') showPage(pg);
  }
  buildProjTable();
}

// ═══════════════════════════════════════════════════════
// CLOCK & SYNC
// ═══════════════════════════════════════════════════════
function startClock(){
  function tick(){
    const t = new Date();
    document.getElementById('tbClock').textContent = 
      t.toLocaleDateString('en-GB',{day:'2-digit',month:'short'}) + ' ' +
      t.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
  }
  tick(); setInterval(tick, 1000);
}

function triggerSync(){
  const dot = document.getElementById('syncDot');
  const lbl = document.getElementById('syncLbl');
  dot.className = 'dot spin'; lbl.textContent = 'Syncing…';
  setTimeout(()=>{
    dot.className = 'dot';
    lbl.textContent = 'Synced '+new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
    toast('🔄','Dashboard synced');
  }, 1200);
}

// ═══════════════════════════════════════════════════════
// CHART HELPERS
// ═══════════════════════════════════════════════════════
const CD = {responsive:true,maintainAspectRatio:false,animation:{duration:400}};

function mkDonut(id, labels, data, colors, centerEl, centerVal, legEl){
  if(CHARTS[id]) CHARTS[id].destroy();
  const ctx = document.getElementById(id); if(!ctx) return;
  CHARTS[id] = new Chart(ctx, {
    type:'doughnut',
    data:{labels, datasets:[{data, backgroundColor:colors, borderWidth:2, borderColor:'#fff', hoverOffset:6}]},
    options:{...CD, cutout:'70%', plugins:{legend:{display:false}, tooltip:{callbacks:{label:c=>` ${c.label}: ${fmt(+c.raw)}`}}}}
  });
  if(centerEl){ const e=document.getElementById(centerEl); if(e) e.textContent=centerVal; }
  if(legEl){
    const el = document.getElementById(legEl); if(!el) return;
    const total = data.reduce((a,b)=>a+b,0);
    el.innerHTML = labels.map((l,i)=>`
      <div class="leg-item">
        <div class="leg-dot" style="background:${colors[i]}"></div>
        <span class="leg-name">${l}</span>
        <span class="leg-val">${fmt(data[i])}</span>
        <span class="leg-pct">${total>0?pct(data[i],total)+'%':''}</span>
      </div>`).join('');
  }
}

function mkBar(id, labels, datasets, opts={}){
  if(CHARTS[id]) CHARTS[id].destroy();
  const ctx = document.getElementById(id); if(!ctx) return;
  CHARTS[id] = new Chart(ctx, {
    type:'bar',
    data:{labels, datasets},
    options:{...CD,
      indexAxis: opts.h?'y':'x',
      plugins:{legend:{display:!!opts.legend, position:'top', labels:{font:{size:9},boxWidth:9}}},
      scales:{
        x:{grid:{display:!opts.h,color:'#f0f3f9'},ticks:{font:{size:9.5},maxRotation:opts.rot||0}},
        y:{grid:{display:true,color:'#f0f3f9'},ticks:{font:{size:9.5},callback:opts.pct?v=>v+'%':undefined}}
      }
    }
  });
  return CHARTS[id];
}

function mkLine(id, labels, datasets){
  if(CHARTS[id]) CHARTS[id].destroy();
  const ctx = document.getElementById(id); if(!ctx) return;
  CHARTS[id] = new Chart(ctx, {
    type:'line',
    data:{labels, datasets},
    options:{...CD,
      plugins:{legend:{display:datasets.length>1, position:'top', labels:{font:{size:9},boxWidth:9}}},
      scales:{x:{grid:{display:false},ticks:{font:{size:9.5}}},y:{grid:{color:'#f0f3f9'},ticks:{font:{size:9.5}}}}
    }
  });
}

function addClickFilter(chartId, field, values){
  const chart = CHARTS[chartId]; if(!chart) return;
  document.getElementById(chartId).onclick = function(e){
    const pts = chart.getElementsAtEventForMode(e,'nearest',{intersect:true},true);
    if(!pts.length) return;
    const idx = pts[0].index;
    const val = values[idx];
    if(!val) return;
    document.getElementById('fEng').value='';
    document.getElementById('fMat').value='';
    document.getElementById('fRoute').value='';
    document.getElementById('fMap').value='';
    document.getElementById('fSpool').value='';
    document.getElementById('fBatch').value='';
    document.getElementById('fFluid').value='';
    document.getElementById('fMIR').value='';
    document.getElementById('regSearch').value='';
    const selEl = document.getElementById(field);
    if(selEl){ selEl.value=val; }
    applyRegFilter();
    showPage('register');
    toast('🔍','Filtered to: '+val);
  };
}

// ═══════════════════════════════════════════════════════
// KPI CARD BUILDER
// ═══════════════════════════════════════════════════════
function kpiCard(color, bg, icon, label, val, sub, barPct, filterField, filterVal){
  const bpct = barPct||0;
  return `<div class="kpi" style="--kc:${color};--kb:${bg}" 
    onclick="kpiClick('${filterField||''}','${filterVal||''}')" 
    title="${filterField?'Click to filter register':''}">
    <div class="kpi-icon">${icon}</div>
    <div class="kpi-label">${label}</div>
    <div class="kpi-val">${val}</div>
    <div class="kpi-sub">${sub}</div>
    ${bpct>0?`<div class="kpi-bar"><div class="kpi-bar-fill" style="width:${bpct}%;background:${color}"></div></div>`:''}
  </div>`;
}

function kpiClick(field, val){
  if(!field) return;
  clearRegFilter();
  const el = document.getElementById(field);
  if(el){ el.value=val; applyRegFilter(); }
  showPage('register');
  toast('🔍','Filtered: '+val);
}

// ═══════════════════════════════════════════════════════
// HOME PAGE
// ═══════════════════════════════════════════════════════
function renderHome(){
  const projs = Object.values(PROJ);
  const grid = document.getElementById('projGrid');
  grid.innerHTML = '';
  projs.forEach(p => {
    const s = p.stats;
    const cpct = pct(s.current, s.total);
    const mpct = s.mpct;
    const div = document.createElement('div');
    div.className = 'proj-card';
    div.setAttribute('data-code', p.code);
    div.onclick = function(){ switchProj(this.getAttribute('data-code')); showPage('dash'); };
    div.innerHTML = `
      <div class="pc-top">
        <div class="pc-ico" style="background:${uc(p.code)}">${p.code.substring(0,2)}</div>
        <div>
          <div class="pc-name">${p.name}</div>
          <div class="pc-code">${p.code} · ${fmt(p.liveRecs.length)} ISOs</div>
        </div>
        <div class="pc-wmoe">WMOE ${p.wmoe}</div>
      </div>
      <div class="pc-stats">
        <div class="pc-stat"><div class="pc-stat-val" style="color:var(--grn)">${fmt(s.current)}</div><div class="pc-stat-lbl">Current</div></div>
        <div class="pc-stat"><div class="pc-stat-val" style="color:var(--org)">${fmt(s.prev)}</div><div class="pc-stat-lbl">Prev</div></div>
        <div class="pc-stat"><div class="pc-stat-val" style="color:var(--red)">${fmt(s.old)}</div><div class="pc-stat-lbl">Old</div></div>
        <div class="pc-stat"><div class="pc-stat-val" style="color:var(--acc)">${mpct}%</div><div class="pc-stat-lbl">Mapped</div></div>
      </div>
      <div class="pc-bar">
        <div style="font-size:9px;color:var(--t2);margin-bottom:3px">Current: <strong style="color:var(--grn)">${cpct}%</strong> · Hold: <strong style="color:var(--red)">${s.hold}</strong> · Dispatched: <strong style="color:var(--acc)">${s.disp}</strong></div>
        <div class="prog-bg"><div class="prog-fill" style="width:${cpct}%;background:var(--grn)"></div></div>
      </div>
      <div class="pc-footer">
        <span>Loaded: ${p.lastLoad.toLocaleTimeString('en-GB')}</span>
        <span class="pc-open">Open Dashboard →</span>
      </div>`;
    grid.appendChild(div);
  });

  const names = projs.map(p=>p.name);
  const stats = projs.map(p=>p.stats);
  mkBar('c-home-eng', names, [
    {label:'Current',data:stats.map(s=>s.current),backgroundColor:'#107c10',borderRadius:4},
    {label:'Prev',   data:stats.map(s=>s.prev),   backgroundColor:'#ff8c00',borderRadius:4},
    {label:'Old',    data:stats.map(s=>s.old),    backgroundColor:'#c4262e',borderRadius:4}
  ], {legend:true});
  mkBar('c-home-map', names, [{label:'Mapped %',data:stats.map(s=>s.mpct),backgroundColor:projs.map(p=>uc(p.code)),borderRadius:5}], {pct:true});
  mkBar('c-home-hold', names, [{label:'On Hold',data:stats.map(s=>s.hold),backgroundColor:'#c4262e',borderRadius:4}]);
  mkBar('c-home-disp', names, [
    {label:'Dispatched',    data:stats.map(s=>s.disp),   backgroundColor:'#107c10',borderRadius:4},
    {label:'Not Dispatched',data:stats.map(s=>s.notdisp),backgroundColor:'#ff8c00',borderRadius:4}
  ], {legend:true});
  mkBar('c-home-total', names, [{label:'Total',data:stats.map(s=>s.total),backgroundColor:projs.map(p=>uc(p.code)),borderRadius:5}]);

  // All detailers combined
  const allDets = {};
  projs.forEach(p=>{
    Object.entries(p.users.detailers||{}).forEach(([name,d])=>{
      const key = name+' ('+p.code+')';
      allDets[key] = {...d, code:p.code};
    });
  });
  const detArr = Object.entries(allDets).sort((a,b)=>(b[1].cur+b[1].prv+b[1].old)-(a[1].cur+a[1].prv+a[1].old));
  const detNames = detArr.map(e=>e[0]);
  mkBar('c-home-users', detNames, [
    {label:'Current',data:detArr.map(e=>e[1].cur||0),backgroundColor:'#107c10',borderRadius:3},
    {label:'Prev',   data:detArr.map(e=>e[1].prv||0),backgroundColor:'#ff8c00',borderRadius:3},
    {label:'Old',    data:detArr.map(e=>e[1].old||0),backgroundColor:'#c4262e',borderRadius:3}
  ], {legend:true, rot:30});
  // Click on detailer bar → filter register
  if(CHARTS['c-home-users']){
    document.getElementById('c-home-users').onclick = function(e){
      const pts = CHARTS['c-home-users'].getElementsAtEventForMode(e,'nearest',{intersect:true},true);
      if(!pts.length) return;
      const name = detNames[pts[0].index];
      const rawName = name.split(' (')[0];
      // Find the matching project and switch
      const code = (allDets[name]||{}).code;
      if(code) switchProj(code);
      clearRegFilter();
      const sp = document.getElementById('fSpool');
      if(sp){ sp.value=rawName; applyRegFilter(); }
      showPage('register');
      toast('🔍','Filtered to: '+rawName);
    };
  }
}

// ═══════════════════════════════════════════════════════
// DASHBOARD PAGE
// ═══════════════════════════════════════════════════════
function renderDash(){
  const p = P(), s = p.stats;
  const cpct = pct(s.current,s.total), mpct = s.mpct;

  document.getElementById('dashKpis').innerHTML =
    kpiCard('#0078d4','#e8f3ff','📋','Total ISOs',fmt(s.total),'All lines',0,'','') +
    kpiCard('#107c10','#dff6dd','✅','Current',fmt(s.current),cpct+'%',cpct,'fEng','Current') +
    kpiCard('#ff8c00','#fff4ce','⏳','Prev',fmt(s.prev),pct(s.prev,s.total)+'%',pct(s.prev,s.total),'fEng','Prev') +
    kpiCard('#c4262e','#fde7e9','🔴','Old',fmt(s.old),pct(s.old,s.total)+'%',pct(s.old,s.total),'fEng','Old') +
    kpiCard('#c4262e','#fde7e9','⚠️','On Hold',s.hold,pct(s.hold,s.total)+'%',pct(s.hold,s.total),'fMap','NoMapped.Hold') +
    kpiCard('#5c2d91','#f0eaff','🗺️','Mapped',fmt(s.mapped),mpct+'%',mpct,'','') +
    kpiCard('#00b4d8','#e0faff','📤','Dispatched',fmt(s.disp),pct(s.disp,s.total)+'%',pct(s.disp,s.total),'fMIR','Dispatched') +
    kpiCard('#f4be0a','#fff9e6','🚀','Not Dispatched',fmt(s.notdisp),'',0,'fMIR','Not Dispatched');

  mkDonut('c-eng',['Current','Prev','Old'],[s.current,s.prev,s.old],['#0078d4','#ff8c00','#c4262e'],'dc-eng-val',fmt(s.total),'leg-eng');
  mkDonut('c-map',['Mapped·NoHold','NoMap·NoHold','NoMap·Hold','Mapped·Hold'],[s.mnh,s.nmnh,s.nmh,s.mh],['#107c10','#c4262e','#ff8c00','#9a1c1c'],'dc-map-val',mpct+'%','leg-map');
  mkDonut('c-route',['AG','UG'],[s.ag,s.ug],['#0078d4','#00b4d8'],'dc-route-val',fmt(s.total),'leg-route');
  mkDonut('c-mir',['Dispatched','Not Dispatched'],[s.disp,s.notdisp],['#107c10','#ff8c00'],'dc-mir-val',fmt(s.disp),'leg-mir');

  // Timeline
  const mths = p.months, ml = Object.keys(mths).sort(), mv = ml.map(k=>mths[k]);
  const mlLabels = ml.map(m=>{const d=new Date(m+'-01');return d.toLocaleDateString('en-GB',{month:'short',year:'2-digit'});});
  mkLine('c-timeline', mlLabels, [{label:'ISOs',data:mv,borderColor:'#0078d4',backgroundColor:'rgba(0,120,212,.1)',borderWidth:2.5,fill:true,tension:.4,pointRadius:3}]);
  // Click on timeline → filter by month
  if(CHARTS['c-timeline']){
    document.getElementById('c-timeline').onclick = function(e){
      const pts = CHARTS['c-timeline'].getElementsAtEventForMode(e,'nearest',{intersect:true},true);
      if(!pts.length) return;
      const month = ml[pts[0].index];
      regFiltered = P().liveRecs.filter(r=>(r['OE Date']||'').startsWith(month));
      regPage=0; renderRegister(); showPage('register');
      toast('📅','Filtered to month: '+mlLabels[pts[0].index]);
    };
  }

  // Bar charts with click-to-filter
  const charts = p.charts || {};
  const mat = Object.entries(charts.mat||{}).sort((a,b)=>b[1]-a[1]).slice(0,8);
  const bat = Object.entries(charts.batch||{}).sort((a,b)=>b[1]-a[1]).slice(0,12);
  const flu = Object.entries(charts.fluid||{}).sort((a,b)=>b[1]-a[1]).slice(0,12);

  mkBar('c-mat', mat.map(e=>e[0]), [{data:mat.map(e=>e[1]),backgroundColor:PAL,borderRadius:4}], {rot:8});
  addClickFilter('c-mat','fMat', mat.map(e=>e[0]));

  mkBar('c-batch', bat.map(e=>e[0]), [{data:bat.map(e=>e[1]),backgroundColor:'#0078d4',borderRadius:4}], {rot:30});
  addClickFilter('c-batch','fBatch', bat.map(e=>e[0]));

  mkBar('c-fluid', flu.map(e=>e[0]), [{data:flu.map(e=>e[1]),backgroundColor:PAL,borderRadius:4}], {rot:10});
  addClickFilter('c-fluid','fFluid', flu.map(e=>e[0]));
}

// ═══════════════════════════════════════════════════════
// PRIORITY PAGE — Computed from Sheet1 live data
// ═══════════════════════════════════════════════════════
function renderPriority(){
  const p = P(), recs = p.liveRecs, s = p.stats;

  document.getElementById('prioKpis').innerHTML =
    kpiCard('#0078d4','#e8f3ff','📊','Total',fmt(s.total),'') +
    kpiCard('#107c10','#dff6dd','🗺️','Mapped',fmt(s.mapped),s.mpct+'%',s.mpct) +
    kpiCard('#ff8c00','#fff4ce','⏳','Not Mapped',fmt(s.nomap),'') +
    kpiCard('#c4262e','#fde7e9','🚩','On Hold',s.hold,'') +
    kpiCard('#00b4d8','#e0faff','📤','Dispatched',fmt(s.disp),'') +
    kpiCard('#f4be0a','#fff9e6','🚀','Not Dispatched',fmt(s.notdisp),'');

  document.getElementById('prio-sub').textContent = 'WMOE '+p.wmoe+' · '+p.name+' · Computed live from Sheet1';
  document.getElementById('prio-tr').textContent = 'TR: '+recs.filter(r=>r['TR/SEI']==='TR').length;
  document.getElementById('prio-civil').textContent = 'Civil: '+recs.filter(r=>r['TR/SEI']==='SEI').length;

  // Group by Material Priority or Shop/Construction Priority
  const groups = {};
  const SKIP = ['','nan','undefined','null'];
  recs.forEach(r=>{
    let pg = (r['Material Priority']||'').trim() || (r['Shop/Construction Priority']||'').trim() || '#N/A';
    if(SKIP.includes(pg)) pg='#N/A';
    if(!groups[pg]) groups[pg]={p:pg,total:0,mapped:0,nomap:0,hold:0,disp:0,notdisp:0,cur:0,prv:0,old:0};
    groups[pg].total++;
    if((r['Mapped.OnHold']||'').startsWith('Mapped')) groups[pg].mapped++;
    else groups[pg].nomap++;
    if((r['On Hold']||'').trim().toLowerCase()==='yes') groups[pg].hold++;
    if(r['MIR ISO']==='Dispatched') groups[pg].disp++;
    else if(r['MIR ISO']==='Not Dispatched') groups[pg].notdisp++;
    if(r['Eng. Status']==='Current') groups[pg].cur++;
    else if(r['Eng. Status']==='Prev') groups[pg].prv++;
    else groups[pg].old++;
  });

  // Add Total row
  const rows = Object.values(groups).sort((a,b)=>b.total-a.total);
  const total = {p:'Total',total:s.total,mapped:s.mapped,nomap:s.nomap,hold:s.hold,disp:s.disp,notdisp:s.notdisp,cur:s.current,prv:s.prev,old:s.old};
  const allRows = [...rows, total];

  let tbl = '';
  allRows.forEach(r=>{
    const isT = r.p==='Total';
    const rate = r.total>0?Math.round(r.mapped/r.total*100):0;
    tbl += `<tr class="${isT?'tr-total':''}">
      <td>${isT?`<strong style="color:var(--acc)">${r.p}</strong>`:r.p}</td>
      <td class="n">${r.total}</td>
      <td class="n" style="color:var(--grn)">${r.mapped}</td>
      <td class="n" style="color:var(--red)">${r.nomap}</td>
      <td class="n">${r.hold}</td>
      <td class="n">${r.disp}</td>
      <td class="n">${r.notdisp}</td>
      <td class="n">${r.cur}</td>
      <td class="n">${r.prv}</td>
      <td class="n">${r.old}</td>
      <td class="n"><span class="badge ${rate>=80?'badge-grn':rate>=50?'badge-org':'badge-red'}" style="padding:1px 6px">${rate}%</span></td>
    </tr>`;
  });
  document.getElementById('prioTbl').innerHTML = tbl;

  // Charts — active rows only (no Total, no #N/A with tiny counts)
  const EXCL = ['Total','Dispatched','Not Dispatched','TBD',''];
  const act = rows.filter(r=>!EXCL.includes(r.p)&&r.total>0&&r.p!=='#N/A');
  const displayRows = act.length > 0 ? act : rows.filter(r=>r.p!=='Total'&&r.total>0).slice(0,8);

  mkBar('c-prio-bar', displayRows.map(r=>r.p), [
    {label:'Total', data:displayRows.map(r=>r.total), backgroundColor:'#0078d4',borderRadius:4},
    {label:'Mapped',data:displayRows.map(r=>r.mapped),backgroundColor:'#107c10',borderRadius:4}
  ], {legend:true, rot:15});

  // Click bar → filter register by that priority
  if(CHARTS['c-prio-bar']){
    document.getElementById('c-prio-bar').onclick = function(e){
      const pts = CHARTS['c-prio-bar'].getElementsAtEventForMode(e,'nearest',{intersect:true},true);
      if(!pts.length) return;
      const pg = displayRows[pts[0].index].p;
      regFiltered = P().liveRecs.filter(r=>{
        const mp=(r['Material Priority']||'').trim()||(r['Shop/Construction Priority']||'').trim()||'#N/A';
        return mp===pg;
      });
      regPage=0; renderRegister(); showPage('register');
      toast('🔍','Priority: '+pg);
    };
  }

  mkBar('c-prio-rate', displayRows.map(r=>r.p), [
    {label:'Rate %',data:displayRows.map(r=>r.total>0?Math.round(r.mapped/r.total*100):0),
     backgroundColor:displayRows.map((_,i)=>PAL[i%PAL.length]),borderRadius:4}
  ], {pct:true, rot:15});
}

// ═══════════════════════════════════════════════════════
// USERS PAGE
// ═══════════════════════════════════════════════════════
function fillUserDropdown(){
  const p=P(), dm=p.users.detailers||{}, cm=p.users.checkers||{};
  const sel = document.getElementById('uNameFilter');
  const cur = sel.value;
  sel.innerHTML = '<option value="">All Users</option>';
  const g1 = document.createElement('optgroup'); g1.label='Detailers';
  Object.keys(dm).sort().forEach(n=>{const o=document.createElement('option');o.value=n+'|Detailer';o.textContent=n;g1.appendChild(o);});
  sel.appendChild(g1);
  const g2 = document.createElement('optgroup'); g2.label='Checkers';
  Object.keys(cm).sort().forEach(n=>{const o=document.createElement('option');o.value=n+'|Checker';o.textContent=n;g2.appendChild(o);});
  sel.appendChild(g2);
  if(cur) sel.value=cur;
}

function clearUserFilter(){
  document.getElementById('uRoleFilter').value='';
  document.getElementById('uNameFilter').value='';
  document.getElementById('uSearch').value='';
  applyUserFilter();
}

function applyUserFilter(){
  const p=P(), dm=p.users.detailers||{}, cm=p.users.checkers||{};
  const roleF=document.getElementById('uRoleFilter').value;
  const nameF=document.getElementById('uNameFilter').value;
  const search=(document.getElementById('uSearch').value||'').toLowerCase();

  // Parse nameF
  let singleName='', singleRole='';
  if(nameF){[singleName,singleRole]=nameF.split('|');}

  let dets = Object.entries(dm).filter(e=>e[0]);
  let chks = Object.entries(cm).filter(e=>e[0]);

  if(roleF==='Detailer') chks=[];
  if(roleF==='Checker') dets=[];
  if(singleName){
    dets=dets.filter(e=>e[0]===singleName);
    chks=chks.filter(e=>e[0]===singleName);
  }
  if(search){
    dets=dets.filter(e=>e[0].toLowerCase().includes(search));
    chks=chks.filter(e=>e[0].toLowerCase().includes(search));
  }

  dets.sort((a,b)=>(b[1].cur+b[1].prv+b[1].old)-(a[1].cur+a[1].prv+a[1].old));
  chks.sort((a,b)=>(b[1].cur+b[1].prv+b[1].old)-(a[1].cur+a[1].prv+a[1].old));

  const total = dets.length+chks.length;
  document.getElementById('uFilterCount').textContent = total+' user'+(total!==1?'s':'');

  const isSingle=(dets.length===1&&chks.length===0)||(dets.length===0&&chks.length===1);
  document.getElementById('singleUserPanel').style.display = isSingle?'block':'none';
  document.getElementById('allUsersPanel').style.display   = isSingle?'none':'block';

  if(isSingle){
    const [nm, dat] = dets.length===1?dets[0]:chks[0];
    const role = dets.length===1?'Detailer':'Checker';
    renderSingleUser(nm, dat, role, p);
  } else {
    renderAllUsers(dets, chks, p);
  }
  renderWeeklyTable(p);
  renderUserFullTable(dets, chks);
}

function renderUsers(){
  fillUserDropdown();
  applyUserFilter();
}

function renderSingleUser(name, d, role, p){
  const tot=(d.cur||0)+(d.prv||0)+(d.old||0);
  const rate=tot>0?parseFloat((d.cur/tot*100).toFixed(1)):0;
  const barColor=rate>50?'var(--grn)':rate>25?'var(--org)':'var(--red)';
  document.getElementById('su-name').textContent=name;
  document.getElementById('su-role').textContent=role+' · '+p.code;
  document.getElementById('su-total').textContent=fmt(tot)+' ISOs';
  document.getElementById('su-cur').textContent=fmt(d.cur||0);
  document.getElementById('su-prv').textContent=fmt(d.prv||0);
  document.getElementById('su-old').textContent=fmt(d.old||0);
  document.getElementById('su-pct').textContent=rate+'%';
  document.getElementById('su-pct').style.color=barColor;
  document.getElementById('su-mapped').textContent=fmt(d.mapped||0);
  document.getElementById('su-hold').textContent=d.hold||0;
  const bar=document.getElementById('su-bar');
  bar.style.width=rate+'%'; bar.style.background=barColor;

  // Store for "View ISOs" button
  window._suName = name;

  mkDonut('c-su-eng',['Current','Prev','Old'],[d.cur||0,d.prv||0,d.old||0],['#0078d4','#ff8c00','#c4262e'],null,null,null);

  // Monthly chart for this user
  const um = (p.user_monthly||{})[name] || {};
  const mths=Object.keys(um).sort(), mvals=mths.map(m=>um[m]?um[m].total||0:0);
  if(mths.length){
    mkBar('c-su-mth',mths.map(m=>{const d2=new Date(m+'-01');return d2.toLocaleDateString('en-GB',{month:'short',year:'2-digit'});}),
      [{data:mvals,backgroundColor:uc(name),borderRadius:3}]);
  }

  // Weekly for this user
  const wkRows=(p.weekly_rows||[]).filter(w=>w.name.toUpperCase()===name.toUpperCase());
  document.getElementById('su-wk-sub').textContent='PUT DATE: '+(p.put_date||'—');
  let wkHtml='<thead><tr><th>User</th><th class="n">D1</th><th class="n">D2</th><th class="n">D3</th><th class="n">D4</th><th class="n">D5</th><th class="n">D6</th><th class="n" style="color:var(--acc)">Total</th></tr></thead><tbody>';
  if(wkRows.length){
    wkRows.forEach(w=>{
      wkHtml+=`<tr><td><strong>${w.name}</strong></td>${[w.d1,w.d2,w.d3,w.d4,w.d5,w.d6].map(v=>`<td class="n">${heatCell(v||0)}</td>`).join('')}<td class="n"><strong style="color:var(--acc)">${w.total||0}</strong></td></tr>`;
    });
    mkBar('c-su-wk',['D1','D2','D3','D4','D5','D6'],
      [{label:name,data:[wkRows[0].d1||0,wkRows[0].d2||0,wkRows[0].d3||0,wkRows[0].d4||0,wkRows[0].d5||0,wkRows[0].d6||0],backgroundColor:uc(name),borderRadius:4}]);
  } else {
    wkHtml+='<tr><td colspan="8" style="text-align:center;color:var(--t3);padding:12px">No weekly data</td></tr>';
  }
  wkHtml+='</tbody>';
  document.getElementById('su-wk-tbl').innerHTML=wkHtml;
}

function viewUserISOs(){
  if(!window._suName) return;
  clearRegFilter();
  const sp=document.getElementById('fSpool');
  if(sp){ sp.value=window._suName; applyRegFilter(); }
  showPage('register');
  toast('🔍','ISOs for: '+window._suName);
}

function renderAllUsers(dets, chks, p){
  function card(name,d,role){
    const tot=(d.cur||0)+(d.prv||0)+(d.old||0);
    const rate=tot>0?parseFloat((d.cur/tot*100).toFixed(1)):0;
    const bc=rate>50?'var(--grn)':rate>25?'var(--org)':'var(--red)';
    return `<div class="user-card">
      <div class="uc-top">
        <div class="uc-av" style="background:${uc(name)}">${name.substring(0,2).toUpperCase()}</div>
        <div style="flex:1;min-width:0"><div class="uc-name">${name}</div><div class="uc-role">${role} · ${p.code}</div></div>
        <span class="badge badge-blue" style="cursor:pointer" onclick="selectUser('${name}','${role}')">${fmt(tot)}</span>
      </div>
      <div class="uc-stats">
        <div class="uc-s"><div class="uc-sv" style="color:var(--grn)">${fmt(d.cur||0)}</div><div class="uc-sl">Current</div></div>
        <div class="uc-s"><div class="uc-sv" style="color:var(--org)">${fmt(d.prv||0)}</div><div class="uc-sl">Prev</div></div>
        <div class="uc-s"><div class="uc-sv" style="color:var(--red)">${fmt(d.old||0)}</div><div class="uc-sl">Old</div></div>
      </div>
      <div class="uc-prog">
        <div style="font-size:8.5px;color:var(--t2);margin-bottom:3px">Rate: <strong style="color:${bc}">${rate}%</strong>${role==='Detailer'?` · Mapped: <strong>${d.mapped||0}</strong> · Hold: <strong style="color:var(--red)">${d.hold||0}</strong>`:''}</div>
        <div class="prog-bg"><div class="prog-fill" style="width:${rate}%;background:${bc}"></div></div>
      </div>
    </div>`;
  }
  document.getElementById('detGrid').innerHTML = dets.map(([n,d])=>card(n,d,'Detailer')).join('');
  document.getElementById('chkGrid').innerHTML = chks.map(([n,d])=>card(n,d,'Checker')).join('');

  mkBar('c-det-bar', dets.map(e=>e[0]), [
    {label:'Current',data:dets.map(e=>e[1].cur||0),backgroundColor:'#107c10',borderRadius:4},
    {label:'Prev',   data:dets.map(e=>e[1].prv||0),backgroundColor:'#ff8c00',borderRadius:4},
    {label:'Old',    data:dets.map(e=>e[1].old||0),backgroundColor:'#c4262e',borderRadius:4}
  ], {legend:true});
  // Click detailer bar → show single user
  if(CHARTS['c-det-bar']){
    document.getElementById('c-det-bar').onclick = function(e){
      const pts=CHARTS['c-det-bar'].getElementsAtEventForMode(e,'nearest',{intersect:true},true);
      if(!pts.length) return;
      selectUser(dets[pts[0].index][0],'Detailer');
    };
  }
  mkBar('c-chk-bar', chks.map(e=>e[0]), [
    {label:'Current',data:chks.map(e=>e[1].cur||0),backgroundColor:'#107c10',borderRadius:4},
    {label:'Prev',   data:chks.map(e=>e[1].prv||0),backgroundColor:'#ff8c00',borderRadius:4},
    {label:'Old',    data:chks.map(e=>e[1].old||0),backgroundColor:'#c4262e',borderRadius:4}
  ], {legend:true});

  // Monthly all-users line chart
  const um=p.user_monthly||{};
  const allM={}; Object.values(um).forEach(u=>Object.keys(u).forEach(m=>allM[m]=1));
  const sortedM=Object.keys(allM).sort();
  const mthDS=Object.keys(um).map((uname,i)=>({
    label:uname,
    data:sortedM.map(m=>um[uname][m]?um[uname][m].total||0:0),
    borderColor:PAL[i%PAL.length],backgroundColor:'transparent',
    borderWidth:2,pointRadius:3,tension:.3
  }));
  mkLine('c-mth-all', sortedM.map(m=>{const d=new Date(m+'-01');return d.toLocaleDateString('en-GB',{month:'short',year:'2-digit'});}), mthDS);
}

function selectUser(name, role){
  const sel=document.getElementById('uNameFilter');
  sel.value=name+'|'+role;
  applyUserFilter();
}

function heatCell(v){
  const bg=v>50?'#dff6dd':v>20?'#fff4ce':v>0?'#e8f3ff':'#f3f6fb';
  const fc=v>50?'#0c620c':v>20?'#7a4e00':v>0?'#0063b1':'#8fa3b5';
  return `<span class="heat-cell" style="background:${bg};color:${fc}">${v}</span>`;
}

function renderWeeklyTable(p){
  const wkRows=p.weekly_rows||[];
  document.getElementById('wk-putdate').textContent='PUT DATE: '+(p.put_date||'—')+' · '+p.code;
  let html='<thead><tr><th>Detailer</th><th class="n">Day 1</th><th class="n">Day 2</th><th class="n">Day 3</th><th class="n">Day 4</th><th class="n">Day 5</th><th class="n">Day 6</th><th class="n" style="background:#e8f3ff;color:var(--acc)">Total</th></tr></thead><tbody>';
  const tots=[0,0,0,0,0,0,0];
  wkRows.forEach(w=>{
    const days=[w.d1||0,w.d2||0,w.d3||0,w.d4||0,w.d5||0,w.d6||0];
    days.forEach((v,i)=>tots[i]+=v); tots[6]+=(w.total||0);
    html+=`<tr><td><strong>${w.name}</strong></td>${days.map(v=>`<td class="n">${heatCell(v)}</td>`).join('')}<td class="n"><strong style="color:var(--acc)">${w.total||0}</strong></td></tr>`;
  });
  if(!wkRows.length) html+='<tr><td colspan="8" style="text-align:center;color:var(--t3);padding:14px">No weekly data loaded</td></tr>';
  else html+=`<tr class="tr-total"><td>Total</td>${tots.map(t=>`<td class="n">${t}</td>`).join('')}</tr>`;
  html+='</tbody>';
  document.getElementById('wkTable').innerHTML=html;
}

function renderUserFullTable(dets, chks){
  const all=[...dets.map(([n,d])=>({n,r:'Detailer',t:(d.cur||0)+(d.prv||0)+(d.old||0),cur:d.cur||0,prv:d.prv||0,old:d.old||0,mapped:d.mapped||0,nomap:d.nomap||0,hold:d.hold||0})),
             ...chks.map(([n,d])=>({n,r:'Checker',t:(d.cur||0)+(d.prv||0)+(d.old||0),cur:d.cur||0,prv:d.prv||0,old:d.old||0,mapped:0,nomap:0,hold:0}))];
  document.getElementById('userFullTbl').innerHTML=all.map(u=>{
    const rate=u.t>0?parseFloat((u.cur/u.t*100).toFixed(1)):0;
    return `<tr>
      <td><strong style="cursor:pointer;color:var(--acc)" onclick="selectUser('${u.n}','${u.r}')">${u.n}</strong></td>
      <td><span class="badge ${u.r==='Detailer'?'badge-blue':'badge-grn'}">${u.r}</span></td>
      <td class="n">${fmt(u.t)}</td>
      <td class="n" style="color:var(--grn)">${fmt(u.cur)}</td>
      <td class="n" style="color:var(--org)">${fmt(u.prv)}</td>
      <td class="n" style="color:var(--red)">${fmt(u.old)}</td>
      <td class="n">${rate}%</td>
      <td class="n">${u.r==='Detailer'?fmt(u.mapped):'—'}</td>
      <td class="n">${u.r==='Detailer'?fmt(u.nomap):'—'}</td>
      <td class="n" style="color:var(--red)">${u.r==='Detailer'?u.hold:'—'}</td>
    </tr>`;
  }).join('');
}

// ═══════════════════════════════════════════════════════
// ISO REGISTER
// ═══════════════════════════════════════════════════════
function fillRegFilters(){
  const fo=P().filters||{};
  function fill(id,vals){const el=document.getElementById(id);if(!el)return;const f=el.options[0];el.innerHTML='';el.appendChild(f);(vals||[]).forEach(v=>{const o=document.createElement('option');o.value=o.textContent=v;el.appendChild(o);});}
  fill('fEng',fo.eng);fill('fMat',fo.mat);fill('fRoute',fo.route);
  fill('fMap',fo.mapped);fill('fSpool',fo.spooler);fill('fBatch',fo.batch);fill('fFluid',fo.fluid);
}

function clearRegFilter(){
  ['fEng','fMat','fRoute','fMap','fSpool','fBatch','fFluid','fMIR'].forEach(id=>{
    const el=document.getElementById(id);if(el)el.value='';
  });
  document.getElementById('regSearch').value='';
  regFiltered=[...P().liveRecs];regPage=0;renderRegister();
}

function applyRegFilter(){
  const es=document.getElementById('fEng').value;
  const mt=document.getElementById('fMat').value;
  const rt=document.getElementById('fRoute').value;
  const mp=document.getElementById('fMap').value;
  const sp=document.getElementById('fSpool').value;
  const bt=document.getElementById('fBatch').value;
  const fl=document.getElementById('fFluid').value;
  const mi=document.getElementById('fMIR').value;
  const q=(document.getElementById('regSearch').value||'').toLowerCase();
  regFiltered=P().liveRecs.filter(r=>{
    if(es&&r['Eng. Status']!==es)return false;
    if(mt&&r['Mat. Type']!==mt)return false;
    if(rt&&r['Route Type']!==rt)return false;
    if(mp&&r['Mapped.OnHold']!==mp)return false;
    if(sp&&(r['Spooler Name']||'').trim().toUpperCase()!==sp)return false;
    if(bt&&r['BATCH']!==bt)return false;
    if(fl&&r['Fluid Code']!==fl)return false;
    if(mi&&r['MIR ISO']!==mi)return false;
    if(q){
      const iso=(r['ISO Number']||'').toLowerCase();
      const flu=(r['Fluid Code']||'').toLowerCase();
      const spl=(r['Spooler Name']||'').toLowerCase();
      if(!iso.includes(q)&&!flu.includes(q)&&!spl.includes(q))return false;
    }
    return true;
  });
  regPage=0;renderRegister();
  document.getElementById('regCount').textContent=regFiltered.length!==P().liveRecs.length?regFiltered.length+' matching':'';
}

function quickSearch(v){document.getElementById('regSearch').value=v;applyRegFilter();}

function sortReg(k){
  regSortAsc[k]=k===regSortKey?!regSortAsc[k]:true; regSortKey=k;
  regFiltered.sort((a,b)=>{
    const va=a[k]||'',vb=b[k]||'';
    if(!isNaN(parseFloat(va))&&!isNaN(parseFloat(vb)))return regSortAsc[k]?+va-+vb:+vb-+va;
    return regSortAsc[k]?String(va).localeCompare(String(vb)):String(vb).localeCompare(String(va));
  });
  regPage=0;renderRegister();
}

function regChangePage(d){
  const mx=Math.ceil(regFiltered.length/REG_PG)-1;
  regPage=Math.max(0,Math.min(mx,regPage+d));
  renderRegister();
}

function bEng(s){
  if(s==='Current')return'<span class="badge badge-grn" style="padding:1px 6px">Current</span>';
  if(s==='Prev')return'<span class="badge badge-org" style="padding:1px 6px">Prev</span>';
  return s?'<span class="badge badge-red" style="padding:1px 6px">Old</span>':'';
}
function bMap(s){
  if(!s)return'';
  if(s==='Mapped.NoHold')return'<span class="badge badge-grn" style="padding:1px 5px">Mapped</span>';
  if(s.includes('Hold'))return'<span class="badge badge-red" style="padding:1px 5px">Hold</span>';
  return'<span class="badge" style="background:#f2f4f8;color:var(--t2);padding:1px 5px;border:1px solid var(--bdr)">Not Mapped</span>';
}
function bMIR(s){
  if(s==='Dispatched')return'<span class="badge badge-grn" style="padding:1px 5px">Dispatched</span>';
  if(s==='Not Dispatched')return'<span class="badge badge-org" style="padding:1px 5px">Not Disp.</span>';
  return s?`<span style="font-size:9px">${s}</span>`:'';
}

function renderRegister(){
  const tot=regFiltered.length,mx=Math.ceil(tot/REG_PG)||1;
  const start=regPage*REG_PG, page=regFiltered.slice(start,start+REG_PG);
  document.getElementById('regSub').textContent=fmt(tot)+' of '+fmt(P().liveRecs.length)+' records';
  document.getElementById('regPgInfo').textContent=(start+1)+'–'+Math.min(start+REG_PG,tot)+' of '+fmt(tot);
  document.getElementById('regPgLbl').textContent=(regPage+1)+'/'+mx;
  document.getElementById('regPrev').disabled=regPage===0;
  document.getElementById('regNext').disabled=regPage>=mx-1;
  let rows='';
  page.forEach(r=>{
    const ridx=P().liveRecs.indexOf(r);
    const isHold=(r['On Hold']||'').trim().toLowerCase()==='yes';
    const isOld=r['Eng. Status']==='Old';
    rows+=`<tr class="${isHold?'tr-hold':isOld?'tr-old':''}">
      <td><strong>${r['ISO Number']||''}</strong></td>
      <td>${r['BATCH']||''}</td>
      <td>${r['Fluid Code']||''}</td>
      <td style="max-width:110px">${(r['Mat. Type']||'').substring(0,14)}</td>
      <td>${r['Diam.']?r['Diam.']+'"':''}</td>
      <td><span class="badge ${r['Route Type']==='AG'?'badge-blue':'badge-pur'}" style="padding:1px 5px">${r['Route Type']||''}</span></td>
      <td>${bEng(r['Eng. Status'])}</td>
      <td>${r['Official Edition']||''}</td>
      <td>${r['Spooler Name']||''}</td>
      <td>${r['Supervisor Name']||''}</td>
      <td>${bMap(r['Mapped.OnHold'])}</td>
      <td>${isHold?'<span class="badge badge-red" style="padding:1px 5px">HOLD</span>':''}</td>
      <td>${bMIR(r['MIR ISO'])}</td>
      <td><button class="btn btn-org btn-sm" style="padding:1px 7px;font-size:9px" onclick="openUpdate(${ridx})">✓ Update</button></td>
    </tr>`;
  });
  document.getElementById('regTbl').innerHTML=rows;
}

// ═══════════════════════════════════════════════════════
// ANALYTICS
// ═══════════════════════════════════════════════════════
function renderAnalytics(){
  const p=P(), recs=p.liveRecs, ch=p.charts||{};
  let amd=0,namd=0,chk=0,nchk=0;
  recs.forEach(r=>{
    if((r['Drawing Amended (Yes/No)']||'').trim().toLowerCase()==='yes')amd++;else namd++;
    if((r['Check by Supervisor']||'').trim().toLowerCase()==='yes')chk++;else nchk++;
  });

  const wm=Object.entries(ch.wm||{}).sort((a,b)=>b[1]-a[1]).slice(0,10);
  const wmoe=Object.entries(ch.wmoe||{}).sort((a,b)=>b[1]-a[1]).slice(0,12);
  const sub=Object.entries(ch.sub||{}).sort((a,b)=>b[1]-a[1]).slice(0,8);

  mkBar('c-wm',wm.map(e=>e[0].substring(0,26)),[{data:wm.map(e=>e[1]),backgroundColor:PAL,borderRadius:3}],{h:true});
  addClickFilter('c-wm','fMap',wm.map(e=>e[0]));

  mkBar('c-wmoe',wmoe.map(e=>e[0]),[{data:wmoe.map(e=>e[1]),backgroundColor:'#4f52b2',borderRadius:4}]);

  mkDonut('c-amended',['Amended','Not Amended'],[amd,namd],['#107c10','#dde4f0'],'dc-amd-val',amd>0?Math.round(amd/(amd+namd)*100)+'%':'0%','leg-amd');
  mkDonut('c-checked',['Checked','Not Checked'],[chk,nchk],['#107c10','#dde4f0'],'dc-chk-val',fmt(chk),'leg-chk');
  mkBar('c-sub',sub.map(e=>e[0]),[{data:sub.map(e=>e[1]),backgroundColor:PAL,borderRadius:4}],{rot:15});
}

// ═══════════════════════════════════════════════════════
// UPDATE MODAL
// ═══════════════════════════════════════════════════════
function openUpdate(idx){
  updateIdx=idx; const r=P().liveRecs[idx];
  document.getElementById('modalISOInfo').textContent=
    'ISO: '+(r['ISO Number']||'')+'  ·  Spooler: '+(r['Spooler Name']||'')+'  ·  Current: '+(r['Eng. Status']||'');
  document.getElementById('m-eng').value=r['Eng. Status']||'Current';
  document.getElementById('m-map').value=r['Mapped.OnHold']||'Mapped.NoHold';
  document.getElementById('m-hold').value=r['On Hold']||'';
  document.getElementById('m-mir').value=r['MIR ISO']||'Not Dispatched';
  document.getElementById('m-wm').value=r['WM Status']||'';
  document.getElementById('m-comment').value=r['Supervisor comments']||'';
  document.getElementById('updateModal').classList.add('open');
}

function closeModal(id){ document.getElementById(id).classList.remove('open'); }

function saveStatus(){
  const r=P().liveRecs[updateIdx];
  r['Eng. Status']=document.getElementById('m-eng').value;
  r['Mapped.OnHold']=document.getElementById('m-map').value;
  r['On Hold']=document.getElementById('m-hold').value;
  r['MIR ISO']=document.getElementById('m-mir').value;
  r['WM Status']=document.getElementById('m-wm').value;
  r['Supervisor comments']=document.getElementById('m-comment').value;
  r['Check by Supervisor']='yes';
  P().lastLoad=new Date();
  // Recompute stats from live records
  recomputeStats(P());
  closeModal('updateModal');
  toast('✅','Status updated — all charts refreshed');
  refreshCurrentPage();
}

function recomputeStats(p){
  const recs=p.liveRecs, s={total:recs.length,current:0,prev:0,old:0,ag:0,ug:0,hold:0,mapped:0,disp:0,notdisp:0,mnh:0,nmnh:0,nmh:0,mh:0};
  recs.forEach(r=>{
    const es=r['Eng. Status']||'',rt=r['Route Type']||'',mo=r['Mapped.OnHold']||'',oh=(r['On Hold']||'').trim().toLowerCase(),mir=r['MIR ISO']||'';
    if(es==='Current')s.current++;else if(es==='Prev')s.prev++;else if(es==='Old')s.old++;
    if(rt==='AG')s.ag++;else if(rt==='UG')s.ug++;
    if(mo==='Mapped.NoHold')s.mnh++;else if(mo==='NoMapped.NoHold')s.nmnh++;else if(mo==='NoMapped.Hold')s.nmh++;else if(mo==='Mapped.Hold')s.mh++;
    if(oh==='yes')s.hold++;
    if(mir==='Dispatched')s.disp++;else if(mir==='Not Dispatched')s.notdisp++;
  });
  s.mapped=s.mnh+s.mh; s.nomap=s.nmnh+s.nmh;
  s.mpct=s.total>0?Math.round(s.mapped/s.total*100):0;
  p.stats=s;
  document.getElementById('hdrRecs').textContent=fmt(p.liveRecs.length)+' Records';
}

function refreshCurrentPage(){
  const a=document.querySelector('.page.active');
  if(!a)return;
  const pg=a.id.replace('page-','');
  if(pg==='home')renderHome();
  else if(pg==='dash')renderDash();
  else if(pg==='priority')renderPriority();
  else if(pg==='users')applyUserFilter();
  else if(pg==='register')renderRegister();
  else if(pg==='analytics')renderAnalytics();
  buildProjTable();
}

// ═══════════════════════════════════════════════════════
// FILE UPLOAD
// ═══════════════════════════════════════════════════════
function setupDrop(){
  const uz=document.getElementById('uploadZone');
  if(!uz)return;
  uz.addEventListener('dragover',e=>{e.preventDefault();uz.classList.add('drag');});
  uz.addEventListener('dragleave',()=>uz.classList.remove('drag'));
  uz.addEventListener('drop',e=>{e.preventDefault();uz.classList.remove('drag');const f=e.dataTransfer.files[0];if(f)handleFileUpload(f);});
}

function handleFileUpload(file){
  if(!file)return;
  const prg=document.getElementById('uploadProg'),bar=document.getElementById('uploadBar'),st=document.getElementById('uploadStatus');
  prg.style.display='block'; bar.style.width='10%'; st.textContent='Reading file…';
  const reader=new FileReader();
  reader.onload=function(ev){
    try{
      bar.style.width='35%';
      const data=new Uint8Array(ev.target.result);
      const wb=XLSX.read(data,{type:'array',cellDates:true});
      bar.style.width='60%';
      // Find main sheet
      let sh='Sheet1';
      if(!wb.SheetNames.includes('Sheet1')){
        for(let i=0;i<wb.SheetNames.length;i++){
          const rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[i]],{header:1});
          if(rows.length>50){sh=wb.SheetNames[i];break;}
        }
      }
      let rows=XLSX.utils.sheet_to_json(wb.Sheets[sh],{defval:''});
      if(!rows.length){st.textContent='⚠ No data found in sheet: '+sh;return;}
      // Clean rows
      rows=rows.map(r=>{
        const out={};
        Object.keys(r).forEach(k=>{
          let v=r[k];
          if(v instanceof Date)v=v.toISOString().split('T')[0];
          else if(typeof v==='number'&&k.toLowerCase().includes('date')){
            const d=new Date(Math.round((v-25569)*86400*1000));
            v=isNaN(d)?'':d.toISOString().split('T')[0];
          }
          out[k]=String(v===null||v===undefined?'':v).replace(/`/g,"'");
        });
        return out;
      });
      bar.style.width='80%';
      // Auto-detect project info
      const fn=file.name;
      let code='PRJ'+Object.keys(PROJ).length, name=fn.split('.')[0];
      const m1=fn.match(/OE(\d+)/i); if(m1)code='OE'+m1[1];
      const m2=fn.match(/Workfront-([A-Z][A-Z0-9-]+)-/i); if(m2)name=m2[1].replace(/-/g,' ');
      const m3=fn.match(/WMOE[_-]0*(\d+)/i);
      const wmoe=m3?parseInt(m3[1]):0;
      // Build stats
      function getU(col){return[...new Set(rows.map(r=>(r[col]||'').trim()).filter(x=>x&&x!=='nan'))].sort();}
      function sortB(l){return l.sort((a,b)=>{const na=parseInt(a),nb=parseInt(b);return(!isNaN(na)&&!isNaN(nb))?na-nb:a.localeCompare(b);});}
      function cnt(col){const d={};rows.forEach(r=>{const v=(r[col]||'?').toString();if(v!=='')d[v]=(d[v]||0)+1;});return Object.fromEntries(Object.entries(d).sort((a,b)=>b[1]-a[1]).slice(0,15));}
      const months={};rows.forEach(r=>{const d=(r['OE Date']||'');if(d.length>=7)months[d.substring(0,7)]=(months[d.substring(0,7)]||0)+1;});
      const dm={},cm={};
      rows.forEach(r=>{
        const sp=(r['Spooler Name']||'').trim().toUpperCase(), ch=(r['Supervisor Name']||'').trim().toUpperCase(), es=r['Eng. Status']||'', mo=r['Mapped.OnHold']||'', oh=(r['On Hold']||'').trim().toLowerCase();
        if(sp){if(!dm[sp])dm[sp]={cur:0,prv:0,old:0,mapped:0,nomap:0,hold:0};if(es==='Current')dm[sp].cur++;else if(es==='Prev')dm[sp].prv++;else dm[sp].old++;if(mo.startsWith('Mapped'))dm[sp].mapped++;else dm[sp].nomap++;if(oh==='yes')dm[sp].hold++;}
        if(ch){if(!cm[ch])cm[ch]={cur:0,prv:0,old:0};if(es==='Current')cm[ch].cur++;else if(es==='Prev')cm[ch].prv++;else cm[ch].old++;}
      });
      const um={};
      rows.forEach(r=>{const sp=(r['Spooler Name']||'').trim().toUpperCase(),d=(r['OE Date']||''),es=r['Eng. Status']||'';if(sp&&d.length>=7){const m=d.substring(0,7);if(!um[sp])um[sp]={};if(!um[sp][m])um[sp][m]={total:0,current:0,prev:0,old:0};um[sp][m].total++;if(es==='Current')um[sp][m].current++;else if(es==='Prev')um[sp][m].prev++;else um[sp][m].old++;}});
      let s={total:0,current:0,prev:0,old:0,ag:0,ug:0,hold:0,mapped:0,disp:0,notdisp:0,mnh:0,nmnh:0,nmh:0,mh:0};
      rows.forEach(r=>{s.total++;const es=r['Eng. Status']||'',rt=r['Route Type']||'',mo=r['Mapped.OnHold']||'',oh=(r['On Hold']||'').trim().toLowerCase(),mir=r['MIR ISO']||'';if(es==='Current')s.current++;else if(es==='Prev')s.prev++;else s.old++;if(rt==='AG')s.ag++;else if(rt==='UG')s.ug++;if(mo==='Mapped.NoHold')s.mnh++;else if(mo==='NoMapped.NoHold')s.nmnh++;else if(mo==='NoMapped.Hold')s.nmh++;else if(mo==='Mapped.Hold')s.mh++;if(oh==='yes')s.hold++;if(mir==='Dispatched')s.disp++;else if(mir==='Not Dispatched')s.notdisp++;});
      s.mapped=s.mnh+s.mh;s.nomap=s.nmnh+s.nmh;s.mpct=s.total>0?Math.round(s.mapped/s.total*100):0;
      bar.style.width='100%';
      PROJ[code]={name,code,wmoe,put_date:'',weekly_rows:[],stats:s,months,
        filters:{eng:getU('Eng. Status'),mat:getU('Mat. Type'),route:getU('Route Type'),mapped:getU('Mapped.OnHold'),spooler:sortB(getU('Spooler Name')),batch:sortB(getU('BATCH')),fluid:getU('Fluid Code'),mir:getU('MIR ISO'),wmoe:getU('WMOE')},
        users:{detailers:dm,checkers:cm},user_monthly:um,
        charts:{mat:cnt('Mat. Type'),fluid:cnt('Fluid Code'),batch:cnt('BATCH'),wm:cnt('WM Status'),wmoe:cnt('WMOE'),sub:cnt('SUBCONTRACTOR')},
        records:rows,liveRecs:rows.slice(),lastLoad:new Date()};
      st.innerHTML=`✅ <strong>${fmt(rows.length)}</strong> records loaded — <strong>${name}</strong> (${code}) WMOE ${wmoe}`;
      buildPills(); buildProjTable(); switchProj(code);
      toast('📂',name+': '+fmt(rows.length)+' records');
      setTimeout(()=>{prg.style.display='none';bar.style.width='0';},3000);
      document.getElementById('fileInput').value='';
    }catch(err){st.textContent='❌ Error: '+err.message;prg.style.display='none';console.error(err);}
  };
  reader.readAsArrayBuffer(file);
}

// ═══════════════════════════════════════════════════════
// UPLOAD PAGE
// ═══════════════════════════════════════════════════════
function buildProjTable(){
  const rows=Object.values(PROJ).map(p=>{
    const s=p.stats, cpct=pct(s.current,s.total);
    return `<tr>
      <td><input type="checkbox" class="proj-chk" value="${p.code}"></td>
      <td><strong style="cursor:pointer;color:var(--acc)" onclick="switchProj('${p.code}');showPage('dash')">${p.name}</strong></td>
      <td>${p.code}</td>
      <td>${fmt(p.liveRecs.length)}</td>
      <td>${cpct}%</td>
      <td>${s.mpct}%</td>
      <td>${p.lastLoad.toLocaleTimeString('en-GB')}</td>
    </tr>`;
  }).join('');
  document.getElementById('projTbl').innerHTML=rows;
}

function renderUploadPage(){ buildProjTable(); }
function toggleAllChk(cb){ document.querySelectorAll('.proj-chk').forEach(c=>c.checked=cb.checked); }
function removeSelected(){
  const checked=[...document.querySelectorAll('.proj-chk:checked')].map(c=>c.value);
  if(!checked.length){toast('⚠️','Select a project first');return;}
  if(!confirm('Remove: '+checked.join(', ')+'?'))return;
  checked.forEach(code=>{if(Object.keys(PROJ).length>1)delete PROJ[code];});
  if(!PROJ[CURR])CURR=Object.keys(PROJ)[0];
  buildPills();buildProjTable();switchProj(CURR);
  toast('🗑','Removed: '+checked.join(', '));
}

// ═══════════════════════════════════════════════════════
// EXPORT
// ═══════════════════════════════════════════════════════
function exportData(){
  const p=P(), data=regFiltered.length<p.liveRecs.length?regFiltered:p.liveRecs;
  const wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(data),'ISO Register');
  XLSX.writeFile(wb,p.code+'_'+p.name.replace(/ /g,'_')+'_'+new Date().toISOString().split('T')[0]+'.xlsx');
  toast('⬇','Exported to Excel');
}

// ═══════════════════════════════════════════════════════
// INIT
// ═══════════════════════════════════════════════════════
window.addEventListener('DOMContentLoaded',()=>{
  initEmbedded();
  CURR = Object.keys(PROJ)[0];
  buildPills();
  switchProj(CURR);
  renderHome();
  buildProjTable();
  setupDrop();
  startClock();
  // Modal close on backdrop
  document.querySelectorAll('.overlay').forEach(ov=>{
    ov.addEventListener('click',e=>{if(e.target===ov)ov.classList.remove('open');});
  });
  // Auto sync pulse every 30s
  setInterval(()=>{
    const dot=document.getElementById('syncDot');
    dot.className='dot spin';
    setTimeout(()=>dot.className='dot',700);
  },30000);
});

