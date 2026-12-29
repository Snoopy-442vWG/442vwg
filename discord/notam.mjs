// Reads version numbers out of NOTAM posts. Only names, version numbers, dates and audience leave this function.
export function readNotams(messages, items) {
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rx = items.map(it => it.match.map(m => new RegExp(`(?<![A-Za-z0-9])${esc(m)}(?![A-Za-z0-9])`, 'i')));
  const ver = /(?<![\d.])\d+(?:\.\d+){1,4}(?!\.?\d)/;
  const found = new Map();
  // Newest first, so the first version found for an item is the current one.
  for (const msg of [...messages].sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))) {
    const content = String(msg.content || '');
    let blocks = [...content.matchAll(/```(?:[a-z]*\n)?([\s\S]*?)```/gi)].map(m => m[1].trim());
    if (!blocks.length) blocks = [content];
    blocks = blocks.filter(b => /^NOTAM\b/i.test(b));
    for (const block of blocks) {
      const who = (block.match(/^NOTAM FOR ALL (.+?) MEMBERS/i)?.[1] || '').trim();
      const sentences = block.split(/\n+/).flatMap(l => l.split(/(?<=[.!?])\s+(?=[A-Z(])/));
      for (const s of sentences) {
        // Where every item's name appears in this sentence.
        const hits = items.flatMap((it, i) => rx[i].map(r => { const m = s.match(r); return m ? { i, at: m.index, end: m.index + m[0].length } : null; }).filter(Boolean));
        for (const h of hits) {
          if (found.has(items[h.i].name)) continue;
          // The version must come after the name and before the next different item's name.
          const next = Math.min(...hits.filter(o => o.i !== h.i && o.at >= h.end).map(o => o.at), s.length);
          const v = s.slice(h.end, next).match(ver);
          if (v) found.set(items[h.i].name, { name: items[h.i].name, version: v[0], date: msg.timestamp.slice(0, 10), for: who && !/^442 vWG$/i.test(who) ? who : 'All members' });
        }
      }
    }
  }
  return items.map(it => found.get(it.name)).filter(Boolean);
}
