"use strict";
/* Catálogo en PDF estilo folleto para el hogar: portada con categorías y cómo pedir,
   productos en tarjetas con foto, un color por categoría, ofertas y kits destacados. */
const pdfTxt = s => String(s ?? '').replace(/[–—]/g,'-').replace(/[‘’]/g,"'").replace(/[“”]/g,'"')
  .replace(/[^ -~ -ÿ]/g,'').replace(/\s+/g,' ').trim();
const pdfMoney = n => '$' + (Math.round((+n||0)*100)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const pdfPrice = n => { const v=Math.round((+n||0)*100)/100; return '$'+v.toLocaleString('en-US',{minimumFractionDigits:v%1?2:0,maximumFractionDigits:2}); };

/* Paleta por categoría: [color fuerte, fondo suave] */
const CAT_COLORS = [
  ['herramient',[230,92,25],[255,236,224]], ['plomer',[22,120,200],[223,239,252]], ['electric',[226,160,0],[255,245,210]],
  ['pintur',[190,60,150],[250,228,243]], ['tornill',[80,100,120],[230,236,242]], ['construc',[170,95,50],[245,232,220]],
  ['jardin',[45,150,70],[224,245,228]], ['segur',[205,45,45],[252,228,228]], ['cerraj',[120,80,190],[237,230,250]]
];
const CAT_CYCLE = [[0,140,150],[235,110,60],[100,90,200],[200,80,110],[60,140,90],[210,140,20]];
function catColor(c, i){
  const n = String(c||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
  for (const [k,a,b] of CAT_COLORS) if (n.includes(k)) return { c:a, bg:b };
  const a = CAT_CYCLE[i % CAT_CYCLE.length];
  return { c:a, bg:a.map(v => Math.round(v + (255-v)*0.86)) };
}
const CAT_LINES = [['herramient','Para arreglar, armar y dar mantenimiento'],['plomer','Llaves, tubos y conexiones para baño y cocina'],['electric','Focos, apagadores y cable para tu instalación'],
  ['pintur','Dale color nuevo a tu casa'],['tornill','Tornillos, taquetes y todo para fijar'],['construc','Material para obra y reparaciones'],['jardin','Para tu jardín y patio'],['segur','Candados y protección para tu hogar'],['cerraj','Chapas, llaves y cerraduras']];
const catLine = c => { const n = String(c||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase(); for (const [k,t] of CAT_LINES) if (n.includes(k)) return t; return 'Lo que necesitas para tu casa'; };

/* Emoji a imagen (los PDF no traen fuente de emoji). Si el equipo no tiene emoji de color, devuelve null. */
const EMO = {};
function emojiImg(e){
  if (e in EMO) return EMO[e];
  try {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '100px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    x.fillText(e, 64, 70);
    const d = x.getImageData(0,0,128,128).data; let color = 0;
    for (let i = 0; i < d.length; i += 16) { const r=d[i],g=d[i+1],b=d[i+2]; if (d[i+3] > 100 && Math.max(r,g,b) - Math.min(r,g,b) > 40) color++; }
    EMO[e] = color > 30 ? c.toDataURL('image/png') : null;
  } catch (_) { EMO[e] = null; }
  return EMO[e];
}

function buildCatalogPdf(data, lib){
  const IMG = data.images || {};
  const { jsPDF } = lib || window.jspdf;
  const doc = new jsPDF({ unit:'pt', format:'letter' });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 36;
  const INK = [33,37,41], MUTED = [110,116,122], CREAM = [255,249,240], WHITE = [255,255,255], LINE = [236,228,216];
  const SUN = [255,196,0], RED = [226,49,49], GREEN = [37,170,85], WA = [31,168,85], HOT = [240,90,30];
  const st = data.store || {};
  const name = pdfTxt(st.name) || 'Ferretería';
  const wa = String(st.whatsapp||'').replace(/\D/g,'');
  const waShow = wa ? '+' + wa : '';
  const month = new Date().toLocaleDateString('es-MX',{month:'long',year:'numeric'});
  const alpha = a => { try { doc.setGState(new doc.GState({ opacity:a })); } catch(_){} };
  const fill = c => doc.setFillColor(...c), color = c => doc.setTextColor(...c);
  const font = (w, sz) => { doc.setFont('helvetica', w); doc.setFontSize(sz); };
  const fitLines = (t, w, max) => { let l = doc.splitTextToSize(pdfTxt(t), w); if (l.length > max) { l = l.slice(0,max); l[max-1] = l[max-1].replace(/\s*\S*$/,'') + '...'; } return l; };

  const items = data.products.filter(p => p.active !== false && (+p.stock||0) > 0).sort((a,b)=>a.name.localeCompare(b.name,'es'));
  const offers = items.filter(onOffer);
  const pkgs = (data.packages||[]).filter(k => k.active !== false).map(k => ({ k, i: pkgInfo(k) })).filter(x => x.i.items.length && x.i.max > 0);
  const byCat = {};
  items.forEach(p => { (byCat[p.category || 'General'] = byCat[p.category || 'General'] || []).push(p); });
  const catNames = Object.keys(byCat).sort((a,b)=>a.localeCompare(b,'es'));
  const CC = {}; catNames.forEach((c,i) => CC[c] = catColor(c,i));

  function drawIcon(cat, cx, cy, size, bg){
    const im = emojiImg(icon(cat));
    if (im) { try { doc.addImage(im, 'PNG', cx-size/2, cy-size/2, size, size); return; } catch(_){} }
    font('bold', size*0.7); color(bg || WHITE); doc.text(pdfTxt(cat).charAt(0).toUpperCase() || '?', cx, cy + size*0.25, { align:'center' });
  }
  function drawPhoto(p, x, y, w, h, r){
    const im = IMG[p.id];
    if (im) {
      const k = Math.max(w/im.w, h/im.h), iw = im.w*k, ih = im.h*k;
      try {
        doc.saveGraphicsState(); doc.roundedRect(x, y, w, h, r, r, null); doc.clip(); doc.discardPath();
        doc.addImage(im.data, 'JPEG', x+(w-iw)/2, y+(h-ih)/2, iw, ih);
        doc.restoreGraphicsState(); return true;
      } catch(_){ try { doc.restoreGraphicsState(); } catch(__){} }
    }
    drawIcon(p.category, x+w/2, y+h/2, Math.min(w,h)*0.5, (CC[p.category||'General']||{c:INK}).c);
    return false;
  }

  /* ---------- portada ---------- */
  fill(CREAM); doc.rect(0,0,W,H,'F');
  const topH = 262;
  fill(HOT); doc.rect(0,0,W,topH,'F');
  alpha(0.25); fill(SUN); doc.circle(W-70, 60, 120, 'F'); fill([255,255,255]); doc.circle(W-180, topH-10, 60, 'F'); fill(SUN); doc.circle(30, topH+10, 70, 'F'); alpha(1);
  fill(SUN); doc.roundedRect(M, 46, 210, 26, 13, 13, 'F');
  font('bold', 11); color(INK); doc.text(('Catálogo · ' + month).toUpperCase(), M+105, 63, { align:'center' });
  font('bold', 46); color(WHITE);
  const nl = doc.splitTextToSize(name, W - 2*M - 40).slice(0,3);
  doc.text(nl, M, 130);
  let ty = 130 + nl.length*46;
  font('normal', 17); doc.text(doc.splitTextToSize(pdfTxt(st.tagline) || 'Todo lo que necesitas para tu casa, en un solo lugar.', W-2*M-60).slice(0,2), M, ty);
  if (st.address) { font('normal', 11); alpha(0.9); doc.text(doc.splitTextToSize(pdfTxt(st.address), W-2*M-60).slice(0,2), M, topH-28); alpha(1); }

  /* categorías */
  let y = topH + 44;
  font('bold', 22); color(INK); doc.text('¿Qué necesitas para tu casa?', M, y);
  y += 16;
  const tiles = [];
  if (offers.length) tiles.push({ name:'Ofertas', n:offers.length, c:{ c:RED, bg:[252,226,226] }, ico:'Ofertas' });
  if (pkgs.length) tiles.push({ name:'Kits listos', n:pkgs.length, c:{ c:GREEN, bg:[222,245,230] }, ico:'Kits' });
  catNames.forEach(c => tiles.push({ name:c, n:byCat[c].length, c:CC[c], ico:c }));
  const tc = 4, tg = 10, tw = (W - 2*M - tg*(tc-1)) / tc, th = 56;
  const maxTiles = 12;
  tiles.slice(0, maxTiles).forEach((t, i) => {
    const tx = M + (i % tc)*(tw+tg), tyy = y + Math.floor(i/tc)*(th+tg);
    fill(WHITE); doc.setDrawColor(...LINE); doc.setLineWidth(1); doc.roundedRect(tx, tyy, tw, th, 10, 10, 'FD');
    const ix = tx+24, iy = tyy+th/2;
    fill(t.c.bg); doc.circle(ix, iy, 16, 'F');
    if (t.ico === 'Ofertas') { font('bold', 15); color(t.c.c); doc.text('%', ix, iy+5, { align:'center' }); }
    else if (t.ico === 'Kits') { const im = emojiImg('🧰'); if (im) doc.addImage(im,'PNG',ix-10,iy-10,20,20); else { font('bold',13); color(t.c.c); doc.text('K', ix, iy+5, {align:'center'}); } }
    else drawIcon(t.ico, ix, iy, 20, t.c.c);
    const nx = tx+46, nw = tw-52, nm = pdfTxt(t.name);
    let fs = 11; font('bold', fs); const longest = () => Math.max(...nm.split(' ').map(w => doc.getTextWidth(w)));
    while (fs > 8 && longest() > nw) { fs -= 0.5; font('bold', fs); }
    const nlines = fitLines(nm, nw, 2); color(INK); doc.text(nlines, nx, tyy + (nlines.length > 1 ? 21 : 26));
    font('normal', 9); color(MUTED); doc.text(t.n + (t.n === 1 ? ' producto' : ' productos'), nx, tyy+th-11);
  });
  const rowsUsed = Math.ceil(Math.min(tiles.length, maxTiles)/tc);
  y += rowsUsed*(th+tg) + 26;

  /* cómo pedir */
  const sy0 = y;
  font('bold', 18); color(INK); doc.text('Así de fácil pides', M, sy0);
  const steps = [['Elige','Busca en este catálogo lo que necesitas.'],['Mándanos WhatsApp','Dinos qué productos y cuántos quieres.'],['Recoge o te lo llevamos','Te confirmamos el total y la entrega.']];
  const sw = (W - 2*M - 20) / 3, stepCol = [HOT, [22,120,200], GREEN];
  steps.forEach(([t,d], i) => {
    const x = M + i*(sw+10), yy = sy0 + 14;
    fill(WHITE); doc.setDrawColor(...LINE); doc.roundedRect(x, yy, sw, 78, 10, 10, 'FD');
    fill(stepCol[i]); doc.circle(x+24, yy+24, 14, 'F'); font('bold', 15); color(WHITE); doc.text(String(i+1), x+24, yy+29.5, { align:'center' });
    font('bold', 12); color(INK); doc.text(fitLines(t, sw-56, 2), x+46, yy+22);
    font('normal', 10); color(MUTED); doc.text(fitLines(d, sw-24, 2), x+12, yy+54);
  });
  if (wa) {
    const by = H - 96;
    fill(WA); doc.roundedRect(M, by, W-2*M, 64, 14, 14, 'F');
    font('bold', 13); color(WHITE); doc.text('PIDE POR WHATSAPP', M+22, by+26);
    font('bold', 24); doc.text(waShow, M+22, by+50);
    fill(WHITE); doc.roundedRect(W-M-150, by+17, 130, 30, 15, 15, 'F');
    font('bold', 12); color(WA); doc.text('Toca aquí  >', W-M-85, by+36, { align:'center' });
    doc.link(M, by, W-2*M, 64, { url:'https://wa.me/' + wa });
  }

  /* ---------- páginas de productos ---------- */
  const TOP = M, BOTTOM = H - 58;
  let cy = BOTTOM + 1;
  const newPage = () => { doc.addPage(); fill(CREAM); doc.rect(0,0,W,H,'F'); cy = TOP; };
  function band(title, sub, col, iconFn){
    const bh = 58;
    if (cy + bh + 220 > BOTTOM) newPage(); else if (cy > TOP) cy += 14;
    fill(col.c); doc.roundedRect(M, cy, W-2*M, bh, 14, 14, 'F');
    alpha(0.18); fill(WHITE); doc.circle(W-M-40, cy+10, 46, 'F'); alpha(1);
    fill(WHITE); doc.circle(M+30, cy+bh/2, 20, 'F'); iconFn(M+30, cy+bh/2);
    font('bold', 22); color(WHITE); doc.text(pdfTxt(title), M+62, cy+27);
    font('normal', 11); doc.text(pdfTxt(sub), M+62, cy+44);
    cy += bh + 14;
  }
  const cols = 3, gap = 12, cw = (W - 2*M - gap*(cols-1)) / cols, ch = 216, ph = 120;
  function grid(list, col, isOffer){
    list.forEach((p, i) => {
      const c = i % cols;
      if (c === 0) { if (i > 0) cy += ch + gap; if (cy + ch > BOTTOM) { newPage(); } }
      const x = M + c*(cw+gap), y0 = cy, pc = (CC[p.category||'General'] || col);
      const off = onOffer(p);
      fill(WHITE); doc.setDrawColor(...LINE); doc.setLineWidth(1); doc.roundedRect(x, y0, cw, ch, 12, 12, 'FD');
      fill(pc.bg); doc.roundedRect(x+6, y0+6, cw-12, ph, 9, 9, 'F');
      drawPhoto(p, x+6, y0+6, cw-12, ph, 9);
      if (off) {
        const pct = Math.round((1 - p.offer/p.price)*100);
        fill(RED); doc.roundedRect(x+12, y0+12, 62, 22, 11, 11, 'F');
        font('bold', 11); color(WHITE); doc.text('-' + pct + '%', x+43, y0+27, { align:'center' });
      }
      font('bold', 11.5); color(INK); doc.text(fitLines(p.name, cw-22, 2), x+11, y0+ph+36);
      const py = y0 + ch - 13;
      if (off) {
        font('bold', 21); color(RED); doc.text(pdfPrice(p.offer), x+11, py);
        const pw = doc.getTextWidth(pdfPrice(p.offer));
        font('normal', 11); color(MUTED); const old = pdfPrice(p.price), ox = x+17+pw; doc.text(old, ox, py-1);
        doc.setDrawColor(...MUTED); doc.setLineWidth(0.9); doc.line(ox-1, py-5, ox+doc.getTextWidth(old)+1, py-5);
      } else { font('bold', 21); color(pc.c); doc.text(pdfPrice(p.price), x+11, py); }
      font('normal', 9); color(pc.c); doc.text(pdfTxt(p.category||'').toUpperCase(), x+11, y0+ph+20);
    });
    if (list.length) cy += ch + gap;
  }

  if (offers.length) {
    band('¡Ofertas!', 'Precios especiales mientras haya existencia', { c:RED }, (x,y) => { font('bold',18); color(RED); doc.text('%', x, y+6, { align:'center' }); });
    grid(offers, { c:RED, bg:[252,226,226] }, true);
  }
  if (pkgs.length) {
    band('Kits listos para tu casa', 'Todo lo que necesitas junto y más barato', { c:GREEN }, (x,y) => { const im = emojiImg('🧰'); if (im) doc.addImage(im,'PNG',x-13,y-13,26,26); else { font('bold',16); color(GREEN); doc.text('K',x,y+6,{align:'center'}); } });
    const kc = 2, kw = (W - 2*M - gap) / kc;
    const khOf = ({k,i}) => 92 + Math.min(i.items.length,6)*15 + (i.items.length>6?15:0) + (k.desc ? 14 : 0);
    let rowH = 0;
    pkgs.forEach(({k,i}, idx) => {
      const lines = i.items.slice(0,6);
      if (idx % kc === 0) { if (idx > 0) cy += rowH + gap; rowH = Math.max(...pkgs.slice(idx, idx+kc).map(khOf)); if (cy + rowH > BOTTOM) newPage(); }
      const kh = rowH;
      const x = M + (idx % kc)*(kw+gap), y0 = cy;
      fill(WHITE); doc.setDrawColor(...GREEN); doc.setLineWidth(1.6); doc.roundedRect(x, y0, kw, kh, 12, 12, 'FD');
      font('bold', 15); color(INK); doc.text(fitLines(k.name, kw-24, 1), x+12, y0+24);
      let ly = y0 + 40;
      if (k.desc) { font('normal', 10); color(MUTED); doc.text(fitLines(k.desc, kw-24, 1), x+12, ly); ly += 14; }
      font('normal', 10.5); color(INK);
      lines.forEach(it => { fill(GREEN); doc.circle(x+16, ly-3.5, 2.5, 'F'); doc.text(fitLines((Math.round(it.qty*100)/100) + ' x ' + it.p.name, kw-40, 1), x+24, ly); ly += 15; });
      if (i.items.length > 6) { color(MUTED); doc.text('y ' + (i.items.length-6) + ' más', x+24, ly); }
      const by = y0 + kh - 18;
      font('bold', 22); color(GREEN); doc.text(pdfPrice(k.price), x+12, by);
      if (i.save > 0) { fill(SUN); const t = 'Ahorras ' + pdfPrice(i.save); font('bold', 10.5); const tw2 = doc.getTextWidth(t) + 18; doc.roundedRect(x+kw-12-tw2, by-15, tw2, 20, 10, 10, 'F'); color(INK); doc.text(t, x+kw-12-tw2/2, by-1, { align:'center' }); }
    });
    cy += rowH + gap;
  }
  catNames.forEach(c => {
    const col = CC[c];
    band(c, catLine(c), col, (x,y) => drawIcon(c, x, y, 24, col.c));
    grid(byCat[c], col, false);
  });

  /* pie en todas las páginas menos la portada */
  const n = doc.getNumberOfPages();
  for (let i = 2; i <= n; i++) {
    doc.setPage(i);
    fill(WHITE); doc.setDrawColor(...LINE); doc.roundedRect(M, H-44, W-2*M, 28, 14, 14, 'FD');
    font('bold', 10); color(INK); doc.text(name, M+14, H-26);
    if (wa) { font('bold', 10); color(WA); doc.text('Pide por WhatsApp ' + waShow, W/2, H-26, { align:'center' }); doc.link(W/2-90, H-44, 180, 28, { url:'https://wa.me/' + wa }); }
    font('normal', 9.5); color(MUTED); doc.text('Página ' + (i-1) + ' de ' + (n-1), W-M-14, H-26, { align:'right' });
    font('normal', 7.5); doc.text('Precios sujetos a cambio y a existencia.', M+14, H-8);
  }
  if (n === 1) { newPage(); color(MUTED); font('normal', 13); doc.text('Aún no hay productos disponibles en el catálogo.', M, 100); }
  return doc;
}

async function downloadCatalogPdf(share){
  toast('Preparando catálogo…');
  const images = await loadPdfImages(prods());
  const doc = buildCatalogPdf({ store: S.config, products: prods(), packages: Object.values(S.packages), images });
  const fname = 'catalogo-' + (pdfTxt(S.config.name || 'ferreteria').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || 'ferreteria') + '.pdf';
  if (share) {
    try {
      const file = new File([doc.output('blob')], fname, { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Catálogo ' + (S.config.name||'') }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  doc.save(fname);
}

/* Fotos: se reducen y convierten a JPEG (cualquier formato de origen, PDF más ligero) */
function loadPdfImages(list){
  const out = {};
  const one = p => new Promise(res => {
    if (!p.photo) return res();
    fetch(p.photo).then(r => r.ok ? r.blob() : Promise.reject()).then(b => new Promise((ok, no) => {
      const u = URL.createObjectURL(b), im = new Image();
      im.onload = () => { try {
        const k = Math.min(1, 480 / Math.max(im.width, im.height)), w = Math.max(1, Math.round(im.width*k)), h = Math.max(1, Math.round(im.height*k));
        const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0,0,w,h); x.drawImage(im, 0, 0, w, h);
        out[p.id] = { data: c.toDataURL('image/jpeg', 0.85), w, h }; } catch(_){} URL.revokeObjectURL(u); ok(); };
      im.onerror = () => { URL.revokeObjectURL(u); no(); }; im.src = u;
    })).then(res).catch(() => res());
  });
  return Promise.all(list.filter(p => p.active !== false && (+p.stock||0) > 0).map(one)).then(() => out);
}

/* ---------- Etiquetas con código de barras (Code 128, dibujadas como vectores) ---------- */
function code128Bits(text){ const o={}; JsBarcode(o, String(text), { format: 'CODE128' }); return o.encodings.map(e => e.data).join(''); }
function buildLabelsPdf(items, lib){
  const { jsPDF } = lib || window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const W = 612, H = 792, cols = 3, rows = 10, lw = 190, lh = 72, mx = (W - cols*lw)/2, my = (H - rows*lh)/2;
  const labels = []; items.forEach(it => { for (let i = 0; i < (it.copies||1); i++) labels.push(it); });
  labels.forEach((it, i) => {
    const pos = i % (cols*rows); if (i > 0 && pos === 0) doc.addPage();
    const c = pos % cols, r = Math.floor(pos / cols), x = mx + c*lw, y = my + r*lh;
    doc.setDrawColor(200); doc.setLineWidth(0.4); doc.setLineDashPattern([2,2],0); doc.rect(x+2, y+2, lw-4, lh-4); doc.setLineDashPattern([],0);
    doc.setTextColor(20); doc.setFont('helvetica','bold'); doc.setFontSize(8);
    const lines = doc.splitTextToSize(pdfTxt(it.name), lw-66).slice(0,2);
    doc.text(lines, x+9, y+14);
    if (it.price) { doc.setFontSize(10); doc.text(pdfMoney(it.price), x+lw-9, y+15, { align: 'right' }); }
    const bits = code128Bits(it.code), bw = lw-30, mod = bw/bits.length, bx = x+15, by = y + (lines.length > 1 ? 30 : 24), bh = 26;
    doc.setFillColor(0,0,0);
    for (let k = 0; k < bits.length;) { if (bits[k] === '1') { let n = k; while (n < bits.length && bits[n] === '1') n++; doc.rect(bx + k*mod, by, (n-k)*mod, bh, 'F'); k = n; } else k++; }
    doc.setFont('helvetica','normal'); doc.setFontSize(7.5); doc.text(String(it.code), x+lw/2, by+bh+9, { align: 'center' });
  });
  return doc;
}
async function downloadLabelsPdf(items, share){
  const doc = buildLabelsPdf(items);
  if (share) {
    try {
      const file = new File([doc.output('blob')], 'etiquetas.pdf', { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Etiquetas' }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  doc.save('etiquetas.pdf');
}
