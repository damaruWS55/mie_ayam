// app.js — Warunk POS · Node.js version
const API = '/api';
let products = [], cart = [], selPMval = 'Tunai', SESSION = {};

const rp = n => 'Rp ' + Number(n).toLocaleString('id-ID');
const fmtDate = s => {
  const d = new Date(s);
  return d.toLocaleDateString('id-ID',{day:'2-digit',month:'short',year:'numeric'})
    + ' ' + d.toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'});
};
const roundUp = (n,to) => Math.ceil(n/to)*to;

async function api(path, body=null){
  const opt = body
    ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}
    : {};
  const r = await fetch(`${API}${path}`, opt);
  return r.json();
}

function notify(msg, type=''){
  const el = document.createElement('div');
  el.className = 'notif ' + type;
  el.innerHTML = `<span>${type==='ok'?'✅':type==='er'?'❌':'ℹ️'}</span><span class="notif-msg">${msg}</span>`;
  document.getElementById('notifs').appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

// ── Clock ──
const clkEl = document.getElementById('clock');
setInterval(()=>{ clkEl.textContent = new Date().toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit',second:'2-digit'}); },1000);

// ── Init session ──
async function initSession(){
  const res = await api('/me');
  if(!res.ok){ location.href='/login'; return; }
  SESSION = res.data;
  document.getElementById('user-av').textContent = SESSION.nama.charAt(0).toUpperCase();
  document.getElementById('user-name').textContent = SESSION.nama;
  document.getElementById('user-role').textContent = SESSION.role==='admin'?'👑 Admin':'🧾 Kasir';
  document.getElementById('tb-badge').textContent = (SESSION.role==='admin'?'👑 ':'🧾 ') + SESSION.nama;
  if(SESSION.role==='admin'){
    document.querySelectorAll('.admin-only').forEach(el => el.style.display='');
  }
}

// ── Navigation ──
const TITLES = {kasir:'🧾 Kasir / POS',dashboard:'📊 Dashboard',riwayat:'📋 Riwayat Order',mutasi:'🔄 Mutasi Stok',stok:'📦 Manajemen Stok'};
document.querySelectorAll('.nav').forEach(n => {
  n.addEventListener('click', () => {
    const pg = n.dataset.page;
    document.querySelectorAll('.nav').forEach(x=>x.classList.remove('act'));
    n.classList.add('act');
    document.querySelectorAll('.page').forEach(x=>x.classList.remove('act'));
    document.getElementById('pg-'+pg).classList.add('act');
    document.getElementById('tb-title').textContent = TITLES[pg];
    if(pg==='dashboard') loadDashboard();
    if(pg==='riwayat')   loadRiwayat();
    if(pg==='mutasi')    loadMutasi();
    if(pg==='stok')      loadStok();
  });
});

// ══════════════════════════════════════════
// KASIR
// ══════════════════════════════════════════
let activeCat = '', searchQ = '';
async function loadProducts(){
  const res = await api('/products');
  products = res.data || [];
  renderGrid();
}
const emojiMap = {mieayam:'🍜',bakso:'🥣',pangsit:'🥟',dimsum:'🫕'};
function renderGrid(){
  const q = searchQ.toLowerCase();
  const list = products.filter(p => {
    const catOk = !activeCat || p.jenis===activeCat;
    const srOk  = !q || p.nama_brg.toLowerCase().includes(q) || p.kd_brg.toLowerCase().includes(q);
    return catOk && srOk;
  });
  const el = document.getElementById('pgrid');
  if(!list.length){ el.innerHTML='<div style="grid-column:1/-1;text-align:center;padding:32px;color:#9ca3af">Tidak ditemukan</div>'; return; }
  el.innerHTML = list.map(p => {
    const sc = p.stok==0?'s-no':p.stok<=5?'s-lw':'s-ok';
    const oos = p.stok==0;
    return `<div class="pc${oos?' oos':''}" onclick="${oos?'':  `addCart('${p.kd_brg}')`}">
      <div class="pc-stk ${sc}">${p.stok==0?'Habis':p.stok}</div>
      <div class="pc-em">${emojiMap[p.jenis]||'🍱'}</div>
      <div class="pc-kd">${p.kd_brg}</div>
      <div class="pc-nm">${p.nama_brg}</div>
      <div class="pc-pr">${rp(p.harga)}</div>
    </div>`;
  }).join('');
}
document.querySelectorAll('.cat').forEach(c => {
  c.addEventListener('click', () => {
    document.querySelectorAll('.cat').forEach(x=>x.classList.remove('act'));
    c.classList.add('act'); activeCat = c.dataset.c; renderGrid();
  });
});
document.getElementById('srch').addEventListener('input', e => { searchQ = e.target.value; renderGrid(); });

function addCart(kd){
  const p = products.find(x=>x.kd_brg===kd);
  if(!p||p.stok==0){ notify('Stok habis!','er'); return; }
  const ex = cart.find(x=>x.kd_brg===kd);
  if(ex){ if(ex.qty>=p.stok){ notify('Melebihi stok!','er'); return; } ex.qty++; }
  else cart.push({kd_brg:p.kd_brg,nama_brg:p.nama_brg,harga:Number(p.harga),qty:1});
  renderCart();
}
function changeQty(kd,d){
  const p=products.find(x=>x.kd_brg===kd), ci=cart.find(x=>x.kd_brg===kd);
  if(!ci) return;
  ci.qty+=d;
  if(ci.qty<=0) cart=cart.filter(x=>x.kd_brg!==kd);
  else if(p&&ci.qty>p.stok){ ci.qty=p.stok; notify('Batas stok!','er'); }
  renderCart();
}
function clearCart(){ cart=[]; renderCart(); }
function getTotal(){ return cart.reduce((s,i)=>s+i.harga*i.qty,0); }
function renderCart(){
  const total = getTotal();
  if(!cart.length){
    document.getElementById('cart-items').innerHTML='<div class="empty"><span style="font-size:40px">🛒</span><span>Pilih produk dulu</span></div>';
    document.getElementById('cart-sum').style.display='none';
    document.getElementById('btn-pay').disabled=true;
    document.getElementById('ono').textContent='No. Order: —';
    return;
  }
  document.getElementById('ono').textContent='No. Order: AUTO';
  document.getElementById('cart-items').innerHTML = cart.map(i=>`
    <div class="ci">
      <div class="ci-inf">
        <div class="ci-nm">${i.nama_brg}</div>
        <div class="ci-kd">${i.kd_brg}</div>
        <div class="ci-pr">${rp(i.harga)}/porsi</div>
      </div>
      <div style="display:flex;align-items:center;gap:5px">
        <button class="qb" onclick="changeQty('${i.kd_brg}',-1)">−</button>
        <span class="qn">${i.qty}</span>
        <button class="qb" onclick="changeQty('${i.kd_brg}',+1)">+</button>
      </div>
      <div class="csub">${rp(i.harga*i.qty)}</div>
      <button class="cdel" onclick="cart=cart.filter(x=>x.kd_brg!=='${i.kd_brg}');renderCart()">✕</button>
    </div>`).join('');
  document.getElementById('cart-sum').style.display='block';
  document.getElementById('cs-sub').textContent=rp(total);
  document.getElementById('cs-tot').textContent=rp(total);
  document.getElementById('btn-pay').disabled=false;
}

// ── PAYMENT ──
function openPay(){
  if(!cart.length) return;
  const total = getTotal();
  document.getElementById('m-ono').textContent='Total: '+rp(total);
  document.getElementById('m-sum').innerHTML = cart.map(i=>
    `<div class="mr"><span>${i.nama_brg} ×${i.qty}</span><span>${rp(i.harga*i.qty)}</span></div>`
  ).join('')+`<div class="mr-tot"><span>TOTAL</span><span>${rp(total)}</span></div>`;
  const qcs=[...new Set([total,roundUp(total,5000),roundUp(total,10000),50000,100000,200000])].filter(x=>x>=total).slice(0,5);
  document.getElementById('qc-row').innerHTML=qcs.map(v=>
    `<div class="qcb" onclick="document.getElementById('cash-in').value=${v};calcChange()">${rp(v)}</div>`
  ).join('');
  document.getElementById('cash-in').value='';
  document.getElementById('chg-box').className='chg-box';
  document.getElementById('chg-lbl').textContent='Kembalian';
  document.getElementById('chg-val').textContent='Rp 0';
  document.getElementById('btn-cfm').disabled=true;
  selPMval='Tunai';
  document.querySelectorAll('.pmb').forEach(b=>b.classList.remove('sel'));
  document.querySelector('[data-pm="Tunai"]').classList.add('sel');
  document.getElementById('cash-sec').style.display='block';
  openModal('modal-pay');
}
function selPM(el){
  document.querySelectorAll('.pmb').forEach(b=>b.classList.remove('sel'));
  el.classList.add('sel'); selPMval=el.dataset.pm;
  const isCash=selPMval==='Tunai';
  document.getElementById('cash-sec').style.display=isCash?'block':'none';
  if(!isCash){
    document.getElementById('chg-box').className='chg-box ok';
    document.getElementById('chg-lbl').textContent='Status';
    document.getElementById('chg-val').textContent='Lunas';
    document.getElementById('btn-cfm').disabled=false;
  } else {
    document.getElementById('chg-box').className='chg-box';
    document.getElementById('chg-lbl').textContent='Kembalian';
    document.getElementById('chg-val').textContent='Rp 0';
    document.getElementById('btn-cfm').disabled=true;
  }
}
function calcChange(){
  const total=getTotal(), bayar=Number(document.getElementById('cash-in').value)||0;
  const kembalian=bayar-total;
  const box=document.getElementById('chg-box');
  document.getElementById('chg-lbl').textContent='Kembalian';
  if(bayar>=total){
    box.className='chg-box ok';
    document.getElementById('chg-val').textContent=rp(kembalian);
    document.getElementById('btn-cfm').disabled=false;
  } else {
    box.className='chg-box er';
    document.getElementById('chg-val').textContent='Kurang '+rp(total-bayar);
    document.getElementById('btn-cfm').disabled=true;
  }
}
async function checkout(){
  const total=getTotal(), bayar=selPMval==='Tunai'?Number(document.getElementById('cash-in').value):total;
  const items=cart.map(i=>({kd_brg:i.kd_brg,nama_brg:i.nama_brg,qty:i.qty,harga:i.harga,subtotal:i.harga*i.qty}));
  document.getElementById('btn-cfm').disabled=true;
  document.getElementById('btn-cfm').textContent='⏳ Memproses...';
  const res=await api('/checkout',{items,metode:selPMval,bayar});
  document.getElementById('btn-cfm').textContent='✅ Proses Pembayaran';
  if(!res.ok){ notify('Error: '+res.data,'er'); document.getElementById('btn-cfm').disabled=false; return; }
  const d=res.data;
  closeModal('modal-pay');
  document.getElementById('ok-body').innerHTML=`
    <div style="text-align:center;margin-bottom:20px">
      <div style="font-size:48px">✅</div>
      <h3 style="color:var(--ok);margin:8px 0">Pembayaran Berhasil!</h3>
      <div class="m-ono">${d.no_order}</div>
    </div>
    <div class="msum">
      <div class="ok-r"><span>Total</span><span>${rp(d.total)}</span></div>
      <div class="ok-r"><span>Kembalian</span><span>${rp(d.kembalian)}</span></div>
      <div class="ok-r"><span>Metode</span><span>${selPMval}</span></div>
    </div>
    <button class="btn-pay" onclick="closeModal('modal-ok')">🏠 Transaksi Baru</button>`;
  openModal('modal-ok');
  cart=[]; renderCart(); loadProducts();
  notify('Transaksi '+d.no_order+' berhasil!','ok');
}

// ══════════════════════════════════════════
// DASHBOARD
// ══════════════════════════════════════════
async function loadDashboard(){
  const res=await api('/stats');
  const d=res.data;
  document.getElementById('stats').innerHTML=`
    <div class="sc"><div class="sc-ic">💰</div><div class="sc-lbl">Pendapatan Hari Ini</div><div class="sc-val">${rp(d.todayRev)}</div></div>
    <div class="sc"><div class="sc-ic">📋</div><div class="sc-lbl">Total Transaksi</div><div class="sc-val">${d.totalTrx}</div></div>
    <div class="sc"><div class="sc-ic">💵</div><div class="sc-lbl">Total Pendapatan</div><div class="sc-val">${rp(d.totalRev)}</div></div>
    <div class="sc"><div class="sc-ic">${d.lowStok>0?'⚠️':'✅'}</div><div class="sc-lbl">Stok Kritis (≤5)</div><div class="sc-val">${d.lowStok}</div></div>`;
  const max=d.topProd[0]?.total||1;
  document.getElementById('top-prod').innerHTML=d.topProd.map(p=>`
    <div class="bar-row">
      <div class="bar-lbl">${p.nama_brg}</div>
      <div class="bar-trk"><div class="bar-fill" style="width:${(p.total/max*100).toFixed(0)}%"></div></div>
      <div class="bar-val">${p.total} pcs</div>
    </div>`).join('')||'<p style="color:#9ca3af;font-size:13px">Belum ada data</p>';
  document.getElementById('last-trx').innerHTML=d.lastTrx.map(p=>`
    <div class="trx-row">
      <div><div class="trx-no">${p.no_order||'#'+p.id_jual}</div>
        <div class="trx-time">${fmtDate(p.tgl_penjualan)} · ${p.metode||'-'}</div></div>
      <div class="trx-amt">${rp(p.total)}</div>
    </div>`).join('')||'<p style="color:#9ca3af;font-size:13px">Belum ada transaksi</p>';
}

// ══════════════════════════════════════════
// RIWAYAT
// ══════════════════════════════════════════
async function loadRiwayat(){
  const res=await api('/penjualan');
  const tbody=document.getElementById('riwayat-body');
  if(!res.data?.length){ tbody.innerHTML='<tr><td colspan="7" style="text-align:center;padding:28px;color:#9ca3af">Belum ada data</td></tr>'; return; }
  tbody.innerHTML=res.data.map(p=>`<tr>
    <td class="mono">#${p.id_jual}</td>
    <td class="mono" style="color:var(--b5)">${p.no_order||'ORD-'+p.id_jual}</td>
    <td>${fmtDate(p.tgl_penjualan)}</td>
    <td class="mono" style="color:var(--b6)">${rp(p.total)}</td>
    <td>${p.metode||'-'}</td>
    <td><span class="badge bg-ok">✅ Lunas</span></td>
    <td><button class="btn-sec" onclick="openDet(${p.id_jual})">Detail</button></td>
  </tr>`).join('');
}
async function openDet(id){
  const res=await api(`/detail/${id}`);
  const {penjualan:p,detail:det}=res.data;
  document.getElementById('det-body').innerHTML=`
    <div class="msum">
      <div class="mr"><span>id_jual</span><span>#${p.id_jual}</span></div>
      <div class="mr"><span>Tanggal</span><span>${fmtDate(p.tgl_penjualan)}</span></div>
      <div class="mr"><span>Metode</span><span>${p.metode||'-'}</span></div>
      <div class="mr"><span>Dibayar</span><span>${rp(p.bayar)}</span></div>
      <div class="mr"><span>Kembalian</span><span>${rp(p.kembalian)}</span></div>
      <div class="mr-tot"><span>Total</span><span>${rp(p.total)}</span></div>
    </div>
    <div class="tbl-wrap"><table>
      <thead><tr><th>id_detail</th><th>kd_brg</th><th>Nama</th><th>qty</th><th>Harga</th><th>Subtotal</th></tr></thead>
      <tbody>${det.map(d=>`<tr>
        <td class="mono" style="font-size:11px">${d.id_detail}</td>
        <td class="mono" style="color:var(--b5)">${d.kd_brg}</td>
        <td>${d.nama_brg}</td><td class="mono">${d.qty}</td>
        <td class="mono">${rp(d.harga)}</td>
        <td class="mono" style="color:var(--b6)">${rp(d.subtotal)}</td>
      </tr>`).join('')}</tbody>
    </table></div>`;
  openModal('modal-det');
}

// ══════════════════════════════════════════
// MUTASI
// ══════════════════════════════════════════
async function loadMutasi(){
  const jns=document.getElementById('mut-fil').value;
  const res=await api(`/mutasi?jns=${jns}`);
  const jnsCls={masuk:'bg-ok',keluar:'bg-er',penyesuaian:'bg-wn'};
  const jnsIc={masuk:'📦',keluar:'🔻',penyesuaian:'🔄'};
  const tbody=document.getElementById('mutasi-body');
  if(!res.data?.length){ tbody.innerHTML='<tr><td colspan="7" style="text-align:center;padding:28px;color:#9ca3af">Belum ada data</td></tr>'; return; }
  tbody.innerHTML=res.data.map(m=>`<tr>
    <td class="mono" style="font-size:11px;color:var(--b5)">${m.id_mutasi}</td>
    <td class="mono">${m.kd_brg}</td><td>${m.nama_brg}</td>
    <td><span class="badge ${jnsCls[m.jns_mutasi]||'bg-wn'}">${jnsIc[m.jns_mutasi]||''} ${m.jns_mutasi}</span></td>
    <td class="mono" style="color:${m.jns_mutasi==='masuk'?'var(--ok)':'var(--er)'}">
      ${m.jns_mutasi==='masuk'?'+':'-'}${m.qty}</td>
    <td>${fmtDate(m.tgl_mutasi)}</td>
    <td style="color:var(--g5);font-size:12px">${m.keterangan||'-'}</td>
  </tr>`).join('');
}
async function openAdj(){
  const res=await api('/products');
  document.getElementById('adj-prod').innerHTML=res.data.map(p=>`<option value="${p.kd_brg}">${p.kd_brg} — ${p.nama_brg} (stok: ${p.stok})</option>`).join('');
  openModal('modal-adj');
}
async function saveAdj(){
  const kd_brg=document.getElementById('adj-prod').value;
  const jns_mutasi=document.getElementById('adj-jns').value;
  const qty=parseInt(document.getElementById('adj-qty').value);
  const keterangan=document.getElementById('adj-ket').value||'Penyesuaian manual';
  const res=await api('/mutasi_manual',{kd_brg,jns_mutasi,qty,keterangan});
  if(!res.ok){ notify('Error: '+res.data,'er'); return; }
  notify(`Mutasi berhasil — stok baru: ${res.data.stok_baru}`,'ok');
  closeModal('modal-adj'); loadMutasi(); loadProducts();
}

// ══════════════════════════════════════════
// STOK
// ══════════════════════════════════════════
async function loadStok(){
  const res=await api('/products');
  const list=res.data||[];
  document.getElementById('stok-grid').innerHTML=list.map(p=>{
    const pct=Math.min(100,(p.stok/30*100)).toFixed(0);
    const cls=p.stok==0?'p-er':p.stok<=5?'p-wn':'p-ok';
    const sc=p.stok==0?'s-no':p.stok<=5?'s-lw':'s-ok';
    return `<div class="sk">
      <div class="sk-top"><span class="sk-kd">${p.kd_brg}</span><span class="sk-jenis j-${p.jenis}">${p.jenis}</span></div>
      <div class="sk-nm">${emojiMap[p.jenis]||'🍱'} ${p.nama_brg}</div>
      <div class="sk-pr">${rp(p.harga)}</div>
      <div>
        <div class="sk-prog-wrap"><span>Stok</span>
          <span class="sk-stkn pc-stk ${sc}" style="position:static;padding:2px 8px;border-radius:20px;font-size:10px;font-weight:800">${p.stok}</span></div>
        <div class="sk-bar"><div class="sk-fill ${cls}" style="width:${pct}%"></div></div>
      </div>
    </div>`;
  }).join('');
}
async function openRestock(){
  const res=await api('/products');
  document.getElementById('rs-prod').innerHTML=res.data.map(p=>`<option value="${p.kd_brg}">${p.kd_brg} — ${p.nama_brg} (stok: ${p.stok})</option>`).join('');
  openModal('modal-rs');
}
async function saveRestock(){
  const kd_brg=document.getElementById('rs-prod').value;
  const qty=parseInt(document.getElementById('rs-qty').value);
  const keterangan=document.getElementById('rs-ket').value||'Restock barang';
  const res=await api('/mutasi_manual',{kd_brg,jns_mutasi:'masuk',qty,keterangan});
  if(!res.ok){ notify('Error: '+res.data,'er'); return; }
  notify(`Restock berhasil — stok baru: ${res.data.stok_baru}`,'ok');
  closeModal('modal-rs'); loadStok(); loadProducts();
}

// ── Modal helpers ──
const openModal = id => document.getElementById(id).classList.add('open');
const closeModal= id => document.getElementById(id).classList.remove('open');
document.querySelectorAll('.ov').forEach(ov =>
  ov.addEventListener('click', e => { if(e.target===ov) ov.classList.remove('open'); })
);

// ── INIT ──
initSession().then(() => loadProducts());
