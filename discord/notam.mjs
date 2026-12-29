// Reads version numbers out of NOTAM posts. Only names, version numbers and audience leave this function.
// opts.ignore: words that mean a line is not about a mod (for example "mission").
// opts.generic: false = only the listed items, never names found in the text.
export function readNotams(messages, items, opts = {}) {
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // "A-10C Skin Pack" also matches "A10C skin pack", "A-10C SkinPack" and "a-10c skin-pack".
  const loose = m => esc(m).replace(/\\-|\s+|-/g, '[\\s-]?');
  const rx = items.map(it => it.match.map(m => new RegExp(`(?<![A-Za-z0-9])${loose(m)}(?![A-Za-z0-9])`, 'i')));
  const ver = /(?<![\d.])v?(\d+(?:\.\d+){1,4})(?!\.?\d)/i;
  const ignore = (opts.ignore || []).map(w => new RegExp(`\\b${esc(w)}\\b`, 'i'));
  // For mods not on the list: "<name> has been updated to version 1.2.3", "<name> upgraded to 1.2", "<NAME> UPDATED (1.2.3)".
  const generic = [
    /([A-Za-z0-9][\w .&'+\/-]{1,60}?)\s+(?:has\s+been\s+|has\s+|was\s+|is\s+)?(?:updated|upgraded)\s+to\s+(?:version\s+)?v?(\d+(?:\.\d+){1,4})(?!\.?\d)/i,
    /([A-Za-z0-9][\w .&'+\/-]{1,40}?)\s+(?:updated|upgraded)\s*\(\s*v?(\d+(?:\.\d+){1,4})\s*\)/i,
  ];
  const tidy = n => n.replace(/^(?:\d+[.)]\s*)?(?:the\s+)/i, '').replace(/^\d+[.)]\s*/, '').replace(/\s+(?:has|have|was)$/i, '').trim();
  const found = new Map(), extra = new Map();
  for (const msg of [...messages].sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))) {
    const content = String(msg.content || '');
    let blocks = [...content.matchAll(/```(?:[a-z]*\n)?([\s\S]*?)```/gi)].map(m => m[1].trim());
    if (!blocks.length) blocks = [content.trim()];
    blocks = blocks.filter(b => /^NOTAM\b/i.test(b));
    for (const block of blocks) {
      const who = (block.match(/^NOTAM\s+FOR\s+(?:ALL\s+)?(.+?)\s+MEMBERS/i)?.[1] || '').trim();
      const aud = who && !/^442\s*vWG$/i.test(who) ? who : 'All members';
      const sentences = block.split(/\n+/).flatMap(l => l.split(/(?<=[.!?])\s+(?=[A-Z(])/));
      for (const s of sentences) {
        if (ignore.some(r => r.test(s))) continue;
        const hits = items.flatMap((it, i) => rx[i].map(r => { const m = s.match(r); return m ? { i, at: m.index, end: m.index + m[0].length } : null; }).filter(Boolean));
        for (const h of hits) {
          if (found.has(items[h.i].name)) continue;
          const next = Math.min(...hits.filter(o => o.i !== h.i && o.at >= h.end).map(o => o.at), s.length);
          const v = s.slice(h.end, next).match(ver);
          if (v) found.set(items[h.i].name, { name: items[h.i].name, version: v[1], for: aud });
        }
        if (hits.length || opts.generic === false) continue;
        for (const g of generic) {
          const m = s.match(g); if (!m) continue;
          const name = tidy(m[1]);
          if (name.length < 2 || /^(?:members?|it|this|everything|all)$/i.test(name)) continue;
          const key = name.toLowerCase().replace(/[^a-z0-9]/g, '');
          if (!extra.has(key)) extra.set(key, { name, version: m[2], for: aud, new: true });
          break;
        }
      }
    }
  }
  return [...items.map(it => found.get(it.name)).filter(Boolean), ...extra.values()];
}
