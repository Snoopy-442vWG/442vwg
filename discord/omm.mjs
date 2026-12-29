// Reads an Open Mod Manager repository file and returns package names and versions only.
// Addresses, file names, sizes and checksums never leave this function.
const unent = s => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&amp;/g, '&');
const PKG = /\.(?:zip|omp|7z|rar)$/i;

// "442-vWG_A-10C_II_Upgrade_v18.12.26.zip" -> { name: "442-vWG A-10C II Upgrade", version: "18.12.26" }
export function fromFile(file) {
  const base = unent(file).split(/[\\/]/).pop().replace(PKG, '');
  const m = base.match(/^(.*?)(?:[\s_]+v|[\s_]+|-v)(\d+(?:[._]\d+){0,4}[a-z]?)$/i);
  const name = (m ? m[1] : base).replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  return { name, version: m ? m[2].replace(/_/g, '.') : '' };
}

export function readOmm(xml) {
  const tags = new Map(), out = [];
  for (const m of xml.matchAll(/<([A-Za-z_][\w.-]*)\b([^>]*?)\/?>/g)) {
    const attrs = Object.fromEntries([...m[2].matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)].map(a => [a[1].toLowerCase(), a[2]]));
    const t = tags.get(m[1]) || { n: 0, attrs: new Set() }; t.n++; Object.keys(attrs).forEach(k => t.attrs.add(k)); tags.set(m[1], t);
    const file = Object.entries(attrs).find(([k, v]) => /file|path|name|ident/.test(k) && PKG.test(v))?.[1];
    if (!file) continue;
    const p = fromFile(file);
    const v = attrs.version || attrs.vers || attrs.ver;
    if (v) p.version = unent(v);
    if (p.name) out.push(p);
  }
  if (!out.length) for (const m of xml.matchAll(/>\s*([^<>]+?\.(?:zip|omp|7z|rar))\s*</gi)) { const p = fromFile(m[1]); if (p.name) out.push(p); }
  // Shape of the file, without any values, for the run log.
  const shape = [...tags].map(([k, t]) => `${k}×${t.n}${t.attrs.size ? `(${[...t.attrs].join(',')})` : ''}`).join(' ');
  const seen = new Set();
  return { packages: out.filter(p => { const k = p.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => a.name.localeCompare(b.name)), shape };
}
