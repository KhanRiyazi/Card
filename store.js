/* ============================================================
   DA VINCI RESOLUTION — notebook data layer
   Every card is one ledger entry in a JSON array, persisted to
   localStorage so the generator and the dashboard read the same
   notebook. Backup writes that array to a .json file; restore
   reads a .json file back in. No server, no database — the file
   on your disk IS the database.
   ============================================================ */

const STORE_KEY = 'davinci_id_notebook_v1';
const META_KEY  = 'davinci_id_notebook_meta_v1';

// Shared house → color map so the card, the roster, and the chart all agree.
const HOUSES = {
  'Red House':    '#D9534F',
  'Blue House':   '#4F8FD9',
  'Green House':  '#3ED98B',
  'Yellow House': '#E8C766'
};

const Notebook = {

  /* ---------- core read/write ---------- */

  all(){
    try{
      const raw = localStorage.getItem(STORE_KEY);
      return raw ? JSON.parse(raw) : [];
    }catch(e){
      console.error('Notebook: corrupt store, resetting.', e);
      return [];
    }
  },

  _write(list){
    localStorage.setItem(STORE_KEY, JSON.stringify(list));
    localStorage.setItem(META_KEY, JSON.stringify({ updatedAt: new Date().toISOString(), count: list.length }));
  },

  get(id){
    return this.all().find(c => c.id === id) || null;
  },

  add(card){
    const list = this.all();
    const entry = Object.assign({
      id: this._makeId(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }, card);
    list.unshift(entry);
    this._write(list);
    return entry;
  },

  update(id, patch){
    const list = this.all();
    const idx = list.findIndex(c => c.id === id);
    if(idx === -1) return null;
    list[idx] = Object.assign({}, list[idx], patch, { updatedAt: new Date().toISOString() });
    this._write(list);
    return list[idx];
  },

  remove(id){
    const list = this.all().filter(c => c.id !== id);
    this._write(list);
  },

  clear(){
    this._write([]);
  },

  count(){ return this.all().length; },

  _makeId(){
    return 'DVR-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2,6).toUpperCase();
  },

  /* ---------- backup / restore ---------- */

  // Writes the whole notebook to a downloadable .json file
  backup(){
    const payload = {
      notebook: 'davinci-student-id',
      version: 1,
      exportedAt: new Date().toISOString(),
      entries: this.all()
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0,10);
    a.href = url;
    a.download = `davinci-notebook-backup-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return payload.entries.length;
  },

  // Reads a .json file (File object) and merges or replaces the notebook.
  // mode: 'merge' (default, dedupes by id) or 'replace'
  restore(file, mode = 'merge'){
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read that file.'));
      reader.onload = () => {
        try{
          const parsed = JSON.parse(reader.result);
          const incoming = Array.isArray(parsed) ? parsed : parsed.entries;
          if(!Array.isArray(incoming)) throw new Error('That file has no recognizable entries array.');

          if(mode === 'replace'){
            this._write(incoming);
            return resolve({ mode, count: incoming.length });
          }

          const existing = this.all();
          const byId = new Map(existing.map(c => [c.id, c]));
          incoming.forEach(c => { if(c && c.id) byId.set(c.id, c); });
          const merged = Array.from(byId.values()).sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt));
          this._write(merged);
          resolve({ mode, count: merged.length, added: merged.length - existing.length });
        }catch(err){
          reject(err);
        }
      };
      reader.readAsText(file);
    });
  },

  /* ---------- small helpers shared by the UI ---------- */

  initials(name){
    return (name || '?').trim().split(/\s+/).slice(0,2).map(w => w[0]?.toUpperCase() || '').join('');
  },

  byClass(){
    const groups = {};
    this.all().forEach(c => {
      const k = c.className || 'Unassigned';
      groups[k] = (groups[k] || 0) + 1;
    });
    return groups;
  },

  byHouse(){
    const groups = {};
    this.all().forEach(c => {
      const k = c.house || 'Unassigned';
      groups[k] = (groups[k] || 0) + 1;
    });
    return groups;
  },

  // Counts every interest tag across all entries, most common first.
  topInterests(limit = 12){
    const counts = {};
    this.all().forEach(c => {
      (c.interests || []).forEach(tag => {
        const k = (tag || '').trim();
        if(!k) return;
        counts[k] = (counts[k] || 0) + 1;
      });
    });
    return Object.entries(counts).sort((a,b) => b[1]-a[1]).slice(0, limit);
  }
};

/* ---------- tiny toast helper, shared look across pages ---------- */
function toast(msg, isError = false){
  let el = document.querySelector('.toast');
  if(!el){
    el = document.createElement('div');
    el.className = 'toast';
    document.body.appendChild(el);
  }
  el.classList.toggle('error', !!isError);
  el.textContent = msg;
  requestAnimationFrame(() => el.classList.add('show'));
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 3200);
}
