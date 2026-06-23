/* ============================================================
   DA VINCI RESOLUTION — shared card renderer
   Pure rendering functions so the generator, the dashboard, and
   the "view card" lightbox all draw the exact same premium card.
   The card is drawn inset inside a padded, transparent canvas so
   its drop shadow is baked into anything downloaded or shared.
   ============================================================ */

const CARD_W = 1012, CARD_H = 625, CARD_PAD = 56, CARD_RADIUS = 26;
const CARD_TOTAL_W = CARD_W + CARD_PAD*2;
const CARD_TOTAL_H = CARD_H + CARD_PAD*2;

function loadImage(src){
  return new Promise(resolve => {
    if(!src) return resolve(null);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundRectPath(ctx, x, y, w, h, r){
  if(ctx.roundRect){ ctx.beginPath(); ctx.roundRect(x,y,w,h,r); return; }
  ctx.beginPath();
  ctx.moveTo(x+r,y);
  ctx.arcTo(x+w,y,x+w,y+h,r);
  ctx.arcTo(x+w,y+h,x,y+h,r);
  ctx.arcTo(x,y+h,x,y,r);
  ctx.arcTo(x,y,x+w,y,r);
  ctx.closePath();
}

function hashPattern(seed, cols, rows){
  let h = 0;
  for(let i=0;i<seed.length;i++) h = (h*31 + seed.charCodeAt(i)) >>> 0;
  const cells = [];
  for(let i=0;i<cols*rows;i++){
    h = (h ^ (h << 13)) >>> 0; h = (h ^ (h >>> 17)) >>> 0; h = (h ^ (h << 5)) >>> 0;
    cells.push(h % 3 === 0);
  }
  return cells;
}

function formatDob(iso){
  if(!iso) return '';
  const d = new Date(iso + 'T00:00:00');
  if(isNaN(d)) return iso;
  return d.toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'numeric' });
}

function drawChip(ctx, x, y, text, color){
  ctx.font = '500 13px "JetBrains Mono", monospace';
  const w = ctx.measureText(text).width + 24;
  roundRectPath(ctx, x, y, w, 26, 13);
  ctx.fillStyle = color + '1f';
  ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = color;
  ctx.fillText(text, x + 12, y + 18);
  return x + w + 8;
}

function drawField(ctx, label, value, x, y){
  ctx.fillStyle = '#5C6962';
  ctx.font = '400 12px "JetBrains Mono", monospace';
  ctx.fillText(label, x, y);
  ctx.fillStyle = '#ECE6D6';
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.fillText(value || '—', x, y + 24);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines){
  const words = (text || '—').split(/\s+/);
  let line = '', yy = y, lines = 0;
  for(let n=0;n<words.length;n++){
    const test = line + words[n] + ' ';
    if(ctx.measureText(test).width > maxWidth && n > 0){
      ctx.fillText(line, x, yy);
      line = words[n] + ' ';
      yy += lineHeight; lines++;
      if(lines >= maxLines - 1){
        line = words.slice(n+1).length ? line.trim() + '…' : line.trim();
        ctx.fillText(line, x, yy);
        return;
      }
    } else { line = test; }
  }
  ctx.fillText(line, x, yy);
}

/* ---------- card surface: shadow, foil frame, sheen, spiral watermark ----------
   Draws everything common to both faces, clips to a rounded rect, and
   translates into the card's own 0..CARD_W / 0..CARD_H coordinate space.
   Returns a function the caller must invoke once finished drawing,
   to restore the clip/translate. */

function drawCardSurface(ctx, ox, oy){
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.55)';
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 22;
  ctx.fillStyle = '#0A0E0C';
  roundRectPath(ctx, ox, oy, CARD_W, CARD_H, CARD_RADIUS);
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, ox, oy, CARD_W, CARD_H, CARD_RADIUS);
  ctx.clip();
  ctx.translate(ox, oy);

  const bg = ctx.createLinearGradient(0,0,CARD_W,CARD_H);
  bg.addColorStop(0,'#121A14'); bg.addColorStop(.55,'#0D1310'); bg.addColorStop(1,'#0A0E0C');
  ctx.fillStyle = bg; ctx.fillRect(0,0,CARD_W,CARD_H);

  // holographic sheen — a soft diagonal band of light, like foil stock
  ctx.save();
  ctx.globalAlpha = .05;
  ctx.translate(CARD_W*0.18, 0);
  ctx.rotate(-0.35);
  const sheen = ctx.createLinearGradient(0,-250,0,CARD_H+250);
  sheen.addColorStop(0,'rgba(255,255,255,0)');
  sheen.addColorStop(.5,'rgba(255,255,255,1)');
  sheen.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(-220,-350,230,CARD_H*2.4);
  ctx.restore();

  // foil double frame
  const foil = ctx.createLinearGradient(0,0,CARD_W,CARD_H);
  foil.addColorStop(0,'#E8C766'); foil.addColorStop(.5,'#C9A227'); foil.addColorStop(1,'#8F721B');
  ctx.strokeStyle = foil; ctx.lineWidth = 2.4;
  roundRectPath(ctx, 10, 10, CARD_W-20, CARD_H-20, CARD_RADIUS-8);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(62,217,139,.3)'; ctx.lineWidth = 1;
  roundRectPath(ctx, 22, 22, CARD_W-44, CARD_H-44, CARD_RADIUS-14);
  ctx.stroke();

  // golden-ratio spiral watermark, top right
  ctx.save();
  ctx.translate(CARD_W-200,40);
  ctx.strokeStyle = 'rgba(201,162,39,.3)'; ctx.lineWidth = 1.3;
  let r = 150, ang = Math.PI;
  ctx.beginPath();
  for(let i=0;i<5;i++){ ctx.arc(0,0,r,ang,ang+Math.PI/2); ang += Math.PI/2; r/=1.618; }
  ctx.stroke();
  ctx.restore();

  return () => ctx.restore();
}

// a small seal — concentric rings, radiating ticks, φ at center —
// stands in for a plain brand mark and reads as an authenticity mark
function drawSeal(ctx, cx, cy, color){
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.globalAlpha = .85; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(0,0,20,0,Math.PI*2); ctx.stroke();
  ctx.beginPath(); ctx.arc(0,0,15,0,Math.PI*2); ctx.stroke();
  ctx.globalAlpha = .5;
  for(let i=0;i<16;i++){
    const a = (Math.PI*2/16)*i;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a)*22, Math.sin(a)*22);
    ctx.lineTo(Math.cos(a)*26, Math.sin(a)*26);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.font = '600 17px "Cinzel", serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('φ', 0, 1);
  ctx.restore();
}

/* ---------- front face ---------- */

function drawFront(ctx, entry, photoImg){
  const restore = drawCardSurface(ctx, CARD_PAD, CARD_PAD);
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  const W = CARD_W, H = CARD_H;

  ctx.fillStyle = '#ECE6D6';
  ctx.font = '600 27px "Cinzel", serif';
  ctx.fillText((entry.school || 'YOUR SCHOOL NAME').toUpperCase(), 48, 58);

  ctx.fillStyle = '#5C6962';
  ctx.font = '400 14px "JetBrains Mono", monospace';
  const headBits = [
    entry.board ? `${entry.board} AFFILIATED` : null,
    entry.academicYear ? `AY ${entry.academicYear}` : null,
    entry.admissionNo ? `ADM NO ${entry.admissionNo}` : null
  ].filter(Boolean).join(' · ') || 'STUDENT IDENTITY · φ 1.618';
  ctx.fillText(headBits, 48, 80);

  drawSeal(ctx, W-66, 56, '#3ED98B');
  ctx.textAlign = 'right';
  ctx.fillStyle = '#E8C766';
  ctx.font = '400 10px "JetBrains Mono", monospace';
  ctx.fillText('DA VINCI RESOLUTION', W-48, 92);
  ctx.textAlign = 'left';

  const houseColor = HOUSES[entry.house] || '#233028';
  ctx.save();
  ctx.shadowColor = houseColor; ctx.shadowBlur = 10;
  const stripe = ctx.createLinearGradient(48,0,W-48,0);
  stripe.addColorStop(0, houseColor); stripe.addColorStop(1, houseColor + '55');
  ctx.fillStyle = stripe;
  roundRectPath(ctx, 48, 100, W-96, 8, 4);
  ctx.fill();
  ctx.restore();
  if(entry.house){
    ctx.textAlign = 'right';
    ctx.fillStyle = '#9CA89E';
    ctx.font = '700 9px "JetBrains Mono", monospace';
    ctx.fillText(entry.house.toUpperCase(), W-50, 124);
    ctx.textAlign = 'left';
  }

  const px = 92, py = 274, pr = 78;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 8;
  ctx.beginPath(); ctx.arc(px,py,pr+4,0,Math.PI*2); ctx.fillStyle = '#0A0E0C'; ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath(); ctx.arc(px,py,pr,0,Math.PI*2); ctx.closePath(); ctx.clip();
  if(photoImg){
    ctx.drawImage(photoImg, px-pr, py-pr, pr*2, pr*2);
  }else{
    const g = ctx.createRadialGradient(px-pr*0.3,py-pr*0.4,4,px,py,pr);
    g.addColorStop(0,'#1F6B45'); g.addColorStop(1,'#0A0E0C');
    ctx.fillStyle = g; ctx.fillRect(px-pr,py-pr,pr*2,pr*2);
  }
  ctx.restore();
  ctx.strokeStyle = '#E8C766'; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.arc(px,py,pr+5,0,Math.PI*2); ctx.stroke();
  ctx.strokeStyle = houseColor; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(px,py,pr,0,Math.PI*2); ctx.stroke();

  if(!photoImg){
    ctx.fillStyle = '#3ED98B';
    ctx.font = '600 34px "Cinzel", serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(Notebook.initials(entry.name), px, py+2);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }

  const tx = 212;
  ctx.fillStyle = '#ECE6D6';
  ctx.font = '600 36px "Cinzel", serif';
  ctx.fillText(entry.name || 'Unnamed Student', tx, 222);

  const lines = [];
  lines.push({ text:`CLASS ${entry.className || '—'}   ROLL ${entry.roll || '—'}`, color:'#9CA89E' });
  if(entry.course) lines.push({ text:`STREAM ${entry.course.toUpperCase()}`, color:'#9CA89E' });
  const dobValid = [entry.dob ? `DOB ${formatDob(entry.dob)}` : null, entry.validThru ? `VALID ${entry.validThru}` : null].filter(Boolean).join('   ');
  if(dobValid) lines.push({ text:dobValid, color:'#9CA89E' });
  if(entry.blood) lines.push({ text:`BLOOD GROUP ${entry.blood.toUpperCase()}`, color:'#E8C766' });

  ctx.font = '500 17px "JetBrains Mono", monospace';
  let ly = 256;
  lines.slice(0,4).forEach(l => { ctx.fillStyle = l.color; ctx.fillText(l.text, tx, ly); ly += 26; });

  const interests = (entry.interests || []).slice(0,4);
  if(interests.length){
    let cx = tx, cy = 372;
    interests.forEach(tag => {
      if(cx > W - 110){ cx = tx; cy += 34; }
      cx = drawChip(ctx, cx, cy, tag, '#3ED98B');
    });
  }

  ctx.fillStyle = '#5C6962';
  ctx.font = '400 13px "JetBrains Mono", monospace';
  ctx.fillText(`${entry.id || ''} · FRONT`, 48, H-40);
  ctx.fillStyle = '#8F721B';
  ctx.font = '400 10px "JetBrains Mono", monospace';
  ctx.fillText('AUTHENTIC DIGITAL ID', 48, H-24);

  const cols=14, rows=14, cell=8, qx=W-48-cols*cell, qy=H-48-rows*cell;
  const cells = hashPattern(entry.id || entry.name || 'seed', cols, rows);
  for(let r2=0;r2<rows;r2++){
    for(let c2=0;c2<cols;c2++){
      if(cells[r2*cols+c2]){
        ctx.fillStyle = (r2+c2) % 2 ? '#3ED98B' : '#2A9966';
        ctx.fillRect(qx+c2*cell, qy+r2*cell, cell-1.5, cell-1.5);
      }
    }
  }

  restore();
}

/* ---------- back face ---------- */

function drawBack(ctx, entry){
  const restore = drawCardSurface(ctx, CARD_PAD, CARD_PAD);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const W = CARD_W, H = CARD_H;

  ctx.fillStyle = '#ECE6D6';
  ctx.font = '600 22px "Cinzel", serif';
  ctx.fillText((entry.school || 'YOUR SCHOOL NAME').toUpperCase(), 48, 56);
  ctx.fillStyle = '#E8C766';
  ctx.font = '400 13px "JetBrains Mono", monospace';
  ctx.fillText('STUDENT INFORMATION · BACK OF CARD', 48, 78);
  drawSeal(ctx, W-58, 56, '#E8C766');

  ctx.strokeStyle = 'rgba(92,105,98,.5)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(48,96); ctx.lineTo(W-48,96); ctx.stroke();

  const fields = [
    ['ADMISSION NO', entry.admissionNo],
    ['DATE OF BIRTH', formatDob(entry.dob)],
    ['BLOOD GROUP', entry.blood],
    ['HOUSE', entry.house],
    ['ACADEMIC YEAR', entry.academicYear],
    ['BOARD', entry.board],
    ["GUARDIAN'S / FATHER'S NAME", entry.guardianName],
    ['EMERGENCY CONTACT', entry.emergency],
    ['TRANSPORT', entry.transport]
  ];
  fields.forEach((f, i) => {
    const col = i % 2, row = Math.floor(i/2);
    const x = col ? 540 : 48;
    const y = 140 + row * 60;
    drawField(ctx, f[0], f[1], x, y);
  });

  const addrY = 140 + Math.ceil(fields.length/2) * 60 + 6;
  ctx.fillStyle = '#5C6962';
  ctx.font = '400 12px "JetBrains Mono", monospace';
  ctx.fillText('ADDRESS', 48, addrY);
  ctx.fillStyle = '#ECE6D6';
  ctx.font = '500 17px "JetBrains Mono", monospace';
  wrapText(ctx, entry.address || '—', 48, addrY + 24, W-96, 22, 2);

  ctx.strokeStyle = '#5C6962'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(48, H-100); ctx.lineTo(320, H-100); ctx.stroke();
  ctx.fillStyle = '#5C6962';
  ctx.font = '400 12px "JetBrains Mono", monospace';
  ctx.fillText("PRINCIPAL'S SIGNATURE", 48, H-82);

  ctx.textAlign = 'right';
  ctx.fillText(`ISSUED ${new Date(entry.createdAt || Date.now()).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})}`, W-48, H-100);
  ctx.textAlign = 'left';

  ctx.font = '400 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('PROPERTY OF THE ISSUING SCHOOL · IF FOUND, RETURN TO THE SCHOOL OFFICE', W/2, H-48);
  ctx.textAlign = 'left';
  ctx.fillText(`${entry.id || ''} · BACK`, 48, H-26);

  restore();
}

/* ---------- public API ---------- */

// Renders one face of a card onto a canvas. `canvas` should already be
// sized to CARD_TOTAL_W x CARD_TOTAL_H. If photoOverride is omitted, the
// student photo is loaded fresh from entry.photo (a data URL); pass null
// explicitly to force the initials placeholder.
async function renderCard(canvas, entry, side = 'front', photoOverride){
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0,0,canvas.width,canvas.height);
  if(!entry) return;
  const img = photoOverride !== undefined ? photoOverride : await loadImage(entry.photo);
  if(side === 'front') drawFront(ctx, entry, img);
  else drawBack(ctx, entry);
}

function downloadCanvasPNG(canvas, filename){
  canvas.toBlob(blob => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  });
}

// Returns 'shared', 'downloaded' (fallback used), or 'cancelled'.
function shareCanvasPNG(canvas, filename, title, text){
  return new Promise(resolve => {
    canvas.toBlob(async blob => {
      const file = new File([blob], filename, { type:'image/png' });
      if(navigator.share && navigator.canShare && navigator.canShare({ files:[file] })){
        try{ await navigator.share({ files:[file], title, text }); resolve('shared'); }
        catch(err){ resolve('cancelled'); }
      }else{
        downloadCanvasPNG(canvas, filename);
        resolve('downloaded');
      }
    });
  });
}
