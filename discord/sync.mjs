// Reads Discord once, writes site/data/ato.json, roster.json and notam.json, reads the Wing's Open Mod
// Manager repositories into site/data/omm.json, then exits.
// It only sends GET requests. It never posts to or changes the server.
import { readFile, writeFile } from 'node:fs/promises';
import { readNotams } from './notam.mjs';
import { readOmm } from './omm.mjs';

const { DISCORD_BOT_TOKEN: token, DISCORD_GUILD_ID: guild } = process.env;
const api = process.env.DISCORD_API || 'https://discord.com/api/v10';
const out = process.env.OUT_DIR || 'site/data';
if (!token || !guild) { console.log('Discord is not set up yet, so the current data stays.'); process.exit(0); }

const cfg = JSON.parse(await readFile(new URL('./config.json', import.meta.url), 'utf8'));

async function get(path, tries = 4, root = false) {
  const r = await fetch(`${api}${root ? '' : `/guilds/${guild}`}${path}`, {
    headers: { Authorization: `Bot ${token}`, 'User-Agent': 'DiscordBot (https://discord.gg/442vwg, 1.0)' } });
  if (r.status === 429 && tries) {
    const wait = Number((await r.json()).retry_after) || 1;
    await new Promise(f => setTimeout(f, wait * 1000 + 250));
    return get(path, tries - 1, root);
  }
  if (!r.ok) throw new Error(`Discord answered ${r.status} for ${path.split('?')[0]}. See "If it fails" in the README.`);
  return r.json();
}

// ---- Missions: read from channel posts made by bots (DKS and Apollo) ----
const plain = t => String(t ?? '').replace(/\\([*_~`|\[\]()])/g, '$1').replace(/\*\*|__|\*|`/g, '').trim();
const label = t => plain(t).replace(/[^\p{L}\p{N} ]/gu, '').trim().toLowerCase();
const simple = t => t.toLowerCase().replace(/[^a-z0-9]+/g, '');
const stamp = t => { const m = String(t ?? '').match(/<t:(\d+)(?::\w)?>/); return m ? new Date(m[1] * 1000) : null; };
const words = t => t.length <= 4 || /[()\d/]/.test(t) ? t : t[0].toUpperCase() + t.slice(1).toLowerCase();

function startOf(embed) {
  const f = (embed.fields || []).find(x => ['when', 'time'].includes(label(x.name)));
  return stamp(f?.value) || stamp(embed.description);
}

// Uses each flight's aircraft and task only. Pilot names, RSVPs, seat notes, server and links are never copied.
// A flight with no task shows its aircraft alone; tasks containing "test" are left off.
function readAto(embed) {
  const units = new Set(), tasks = new Set();
  for (const f of embed.fields || []) {
    if (!/\s·\s*\d+\s*\/\s*\d+\s*$/.test(plain(f.name))) continue;
    const [key, ...task] = plain(String(f.value).split('\n')[0]).split('·').map(x => x.trim());
    const known = cfg.aircraft[simple(key)];
    if (!known) continue;
    if (known.unit) units.add(known.unit);
    if (!task[0]) tasks.add(known.name);
    else if (!/test/i.test(task[0])) tasks.add(`${known.name}: ${words(task[0])}`);
  }
  return { units: [...units], tasks: [...tasks] };
}

// The text a planner writes under the ATO title, down to "Open in DKS". Links, mentions, emoji and
// timestamps are removed, and any line that mentions a password is dropped.
function brief(embed) {
  let t = String(embed.description ?? '');
  const cut = t.search(/\[?\s*open in dks/i);
  if (cut > -1) t = t.slice(0, cut);
  t = t.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<(?:@[!&]?|#)\d+>/g, '').replace(/<a?:\w+:\d+>/g, '').replace(/<t:\d+(?::\w)?>/g, '')
    .replace(/https?:\/\/\S+/g, '').replace(/^\s*>+\s?/gm, '').replace(/^\s*#+\s*/gm, '');
  t = t.split('\n').map(l => plain(l).replace(/\s+/g, ' ').trim())
    .filter(l => l && !/pass\s*(word|code)|\bpw\b/i.test(l) && !/^this op has concluded/i.test(l)).join('\n');
  return t.length > 600 ? t.slice(0, 597).trimEnd() + '…' : t;
}

// Seats filled on a DKS post ("2/10 filled · 2 attending"), or null if there is no Seats field.
function seatsFilled(embed) {
  const f = (embed.fields || []).find(x => label(x.name) === 'seats');
  const m = plain(f?.value).match(/(\d+)\s*\/\s*\d+/);
  return m ? Number(m[1]) : null;
}

// Pilots on a DKS post: the larger of seats filled and "N attending" on the Seats line, or an
// "Attending · N" field. One pilot on one ATO counts as one sortie. Null if the post shows none.
function pilotCount(embed) {
  const nums = [];
  for (const f of embed.fields || []) {
    const name = plain(f.name), value = plain(f.value);
    if (label(f.name) === 'seats') {
      const a = value.match(/(\d+)\s*\/\s*\d+/), b = value.match(/(\d+)\s*attending/i);
      if (a) nums.push(Number(a[1])); if (b) nums.push(Number(b[1]));
    }
    const c = name.match(/^attending\s*[·:-]?\s*(\d+)/i);
    if (c) nums.push(Number(c[1]));
  }
  return nums.length ? Math.max(...nums) : null;
}

// DKS title labels: [Training], [Operation], [ARCHIVED], [STOOD DOWN]. Returns the labels and the bare name.
const LABEL = /^\s*\[\s*(training|operation|archived|stood\s*down)\s*\]\s*/i;
function labels(title) {
  let rest = plain(title);
  const tags = new Set();
  for (let m; (m = rest.match(LABEL));) { tags.add(m[1].toLowerCase().replace(/\s+/g, ' ')); rest = rest.slice(m[0].length); }
  return { tags, name: rest.trim() };
}

// The DKS "Server" field decides training (green) or combat (red); map names are the fallback.
// Server and map names are never published.
function mapKind(embed) {
  const fields = embed.fields || [];
  const server = fields.find(f => label(f.name) === 'server');
  if (server) {
    const hit = Object.entries(cfg.servers || {}).find(([name]) => simple(plain(server.value)) === simple(name));
    if (hit) return hit[1] === 'combat' ? 'combat' : 'training';
  }
  const named = fields.filter(f => ['map', 'theater', 'theatre', 'terrain'].includes(label(f.name))).map(f => plain(f.value));
  const text = (named.length ? named : [embed.title, embed.description, ...fields.map(f => `${f.name} ${f.value}`)]).map(plain).join(' ').toLowerCase();
  const found = list => (list || []).some(m => new RegExp(`\\b${m.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(text));
  if (found(cfg.maps?.training)) return 'training';
  if (named.length || found(cfg.maps?.combat)) return 'combat';
  return cfg.maps?.ifUnknown === 'combat' ? 'combat' : 'training';
}

async function posts(channels, name) {
  const hit = channels.filter(c => (c.type === 0 || c.type === 5) && simple(c.name) === simple(name));
  if (hit.length !== 1) throw new Error(`The bot can see ${hit.length} channels named "${name}". Check its channel permissions and discord/config.json.`);
  const all = [];
  for (let before = ''; all.length < 1000;) {
    const page = await get(`/channels/${hit[0].id}/messages?limit=100${before}`, 4, true);
    all.push(...page);
    if (page.length < 100) break;
    before = `&before=${page.at(-1).id}`;
  }
  const bots = all.filter(m => m.author?.bot), embeds = bots.flatMap(m => (m.embeds || []).map(e => ({ ...e, id: m.id })));
  if (bots.length && !embeds.length) throw new Error(`Posts in "${name}" arrived empty. Turn on Message Content Intent.`);
  if (embeds.length && !embeds.some(startOf)) throw new Error(`No dates could be read in "${name}". The post layout may have changed.`);
  return embeds;
}

const channels = await get('/channels');
const now = Date.now(), from = cfg.historyStart ? Date.parse(cfg.historyStart) : 0;

// What the site already shows, by Discord message ID. It keeps each ATO's name and type from when it
// was first posted, because DKS replaces both when it archives or stands down an op.
const saved = JSON.parse(await readFile(`${out}/ato.json`, 'utf8').catch(() => '{"sample":true}'));
const prev = new Map(saved.sample ? [] : saved.missions.filter(e => e.id).map(e => [e.id, e]));
const seen = new Set(), gone = new Set();

// #ato (DKS bot). Every post is read again on each run, so edits are picked up.
const ato = (await posts(channels, cfg.atoChannel)).flatMap(e => {
  const { tags, name } = labels(e.title), before = prev.get(e.id);
  seen.add(e.id);
  if (tags.has('stood down')) { gone.add(e.id); return []; }          // stood down: off the calendar
  const start = startOf(e) || (before && new Date(before.start));     // the scheduled time decides upcoming or past
  if (!start || start < from) return [];
  const archived = tags.has('archived');
  const title = (archived && before?.name) || name || before?.name || 'Mission';
  if (/^disregard$/i.test(title) || /^disregard$/i.test(name)) return [];
  if (archived && seatsFilled(e) === 0) return [];                    // archived with no one signed up: never flew
  const read = readAto(e);
  // [Training] in the title = training. DKS does not always add [Operation], so anything else is combat.
  // Archived and past posts keep the type already saved: DKS rewrites archived titles, and posts made
  // before DKS added the labels have none.
  const kind = tags.has('training') ? 'training' : before?.kind && (archived || start < now) ? before.kind : 'combat';
  // Only upcoming, live ATOs keep their text: the data file is public, and past posts hold planning notes.
  const text = !archived && start > now - 4 * 3600e3 ? brief(e) : '';
  return [{
    id: e.id, start: start.toISOString(), name: title, ...(text ? { brief: text } : {}),
    units: read.units.length ? read.units : before?.units || [],
    tasks: read.tasks.length ? read.tasks : before?.tasks || [], kind,
    ...((pilots => pilots == null ? {} : { pilots })(pilotCount(e) ?? before?.pilots ?? null)),
  }];
});

// #calendar (Apollo bot): title and time only. Attendees, creators and descriptions are not copied.
// The two flight-night posts are skipped by exact title, because #ato already covers them.
const hidden = new Set((cfg.calendarHide || []).map(simple));
const has = (title, x) => title.toLowerCase().includes(x.toLowerCase());
const calendar = (await posts(channels, cfg.calendarChannel)).flatMap(e => {
  seen.add(e.id);
  const start = startOf(e), name = plain(e.title);
  if (!name || !start || start < from || hidden.has(simple(name))) return [];
  // Apollo's own reminder posts ("REMINDER: Event starting …") repeat an event that is already listed.
  if ((cfg.calendarSkipStarting || []).some(x => name.toLowerCase().startsWith(x.toLowerCase()))) return [];
  return [{ id: e.id, start: start.toISOString(), name: cfg.calendarRename.find(r => has(name, r.contains))?.showAs || name, units: [], tasks: [], kind: 'event' }];
});

// Past events already on the site stay, even if the post is later deleted or too old to be read.
// An upcoming event whose post was deleted is dropped, and stood-down ops are removed by message ID.
const kept = [...prev.values()].filter(e => !seen.has(e.id) && !gone.has(e.id) && Date.parse(e.start) < now && Date.parse(e.start) >= from);
if (kept.length) console.log(`Kept ${kept.length} past item(s) no longer found in Discord: ${kept.map(e => `${e.name} (${e.start.slice(0, 10)}, id ${e.id})`).join('; ')}`);
const missions = [...new Map([...kept, ...ato, ...calendar].map(e => [e.id, e])).values()]
  .sort((a, b) => a.start.localeCompare(b.start));

// ---- Roster: read from roles ----
const roles = await get('/roles');
const roleProblems = [];
const id = name => {
  const hit = roles.filter(r => r.name.trim().toLowerCase() === name.trim().toLowerCase());
  if (hit.length === 1) return hit[0].id;
  const key = simple(name), stem = key.replace(/s$/, '');
  const near = roles.map(r => r.name).filter(n => { const k = simple(n); return k === key || k.replace(/s$/, '') === stem; });
  roleProblems.push(`"${name}": found ${hit.length}${near.length ? `; similar: ${near.map(n => `"${n}"`).join(', ')}` : ''}`);
  return null;
};
const units = cfg.units.map(u => ({ ...u, id: id(u.role) }));
const statuses = cfg.statuses.map(s => ({ ...s, id: id(s.role) }));
const wingCmd = cfg.wingCommand ? { ...cfg.wingCommand, id: id(cfg.wingCommand.role) } : null;
if (roleProblems.length) throw new Error(`These role names in discord/config.json don't match exactly one Discord role:\n  ${roleProblems.join('\n  ')}`);

const people = [];
for (let after = '0'; ;) {
  const page = await get(`/members?limit=1000&after=${after}`);
  people.push(...page);
  if (page.length < 1000) break;
  after = page.at(-1).user.id;
}
const pattern = cfg.callsignPattern ? new RegExp(cfg.callsignPattern) : null;
let skipped = 0;
const members = people.filter(p => !p.user.bot).flatMap(p => {
  const mine = units.filter(u => p.roles.includes(u.id));
  const wing = wingCmd && p.roles.includes(wingCmd.id);
  if (!mine.length && !wing) return [];
  // Server nickname only: account names were never cleared for the public site.
  const nick = p.nick || '';
  // Retired members keep their roles but are left off the public roster.
  if ((cfg.skipNicknamesWith || []).some(x => nick.toLowerCase().includes(x.toLowerCase()))) return [];
  const raw = (pattern ? nick.match(pattern)?.[1] : nick)?.trim();
  const callsign = cfg.callsignFix?.[raw] || raw;
  if (!callsign) { skipped++; return []; }
  // Labels such as Command Team or Student. A label with a "unit" shows only in that unit's entry.
  const tag = u => {
    const t = [...new Set(statuses.filter(s => p.roles.includes(s.id) && (!s.unit || s.unit === u.unit)).map(s => s.status))];
    // Everyone who is not a student or flight examiner in that unit is a line pilot.
    if (cfg.lineLabel && !t.some(x => cfg.lineLabel.unless.includes(x))) t.push(cfg.lineLabel.status);
    return t.join(' · ') || cfg.defaultStatus;
  };
  // Wing Command Team members also get a wing entry, shown under the wing shield.
  const wingEntry = wing ? [{ callsign, unit: wingCmd.unit, aircraft: '', airframes: mine.map(u => u.aircraft), status: wingCmd.status }] : [];
  return [...wingEntry, ...mine.map(u => ({ callsign, unit: u.unit, aircraft: u.aircraft, status: tag(u) }))];
}).sort((a, b) => cfg.units.findIndex(u => u.unit === a.unit) - cfg.units.findIndex(u => u.unit === b.unit) || a.callsign.localeCompare(b.callsign));
// (Wing entries have no unit index, so they sort first.)
if (!members.length) throw new Error('No roster members were found, so nothing was changed. Check role names and server nicknames.');

const save = (f, d) => writeFile(`${out}/${f}`, JSON.stringify(d, null, 1) + '\n');
// NOTAMs: current versions of DCS World, SRS, JAFDTC and DART (mods come from Open Mod Manager below). Only item names, version numbers
// and the audience are saved; links and the rest of each post stay in Discord.
// A problem here is reported but never stops the ATO and roster update.
if (cfg.notams?.items?.length) {
  try {
    const want = simple(cfg.notams.channel || 'notams');
    const text = channels.filter(c => c.type === 0 || c.type === 5);
    const hit = text.filter(c => simple(c.name) === want).length ? text.filter(c => simple(c.name) === want) : text.filter(c => simple(c.name).startsWith(want.replace(/s$/, '')));
    if (hit.length !== 1) throw new Error(`the bot can see ${hit.length} channels named like "${cfg.notams.channel}"`);
    const msgs = [];
    for (let before = ''; msgs.length < 500;) {
      const page = await get(`/channels/${hit[0].id}/messages?limit=100${before}`, 4, true);
      msgs.push(...page);
      if (page.length < 100) break;
      before = `&before=${page.at(-1).id}`;
    }
    if (msgs.length && msgs.every(m => !m.content)) throw new Error('posts arrived empty (Message Content Intent)');
    const items = readNotams(msgs, cfg.notams.items, { ignore: cfg.notams.ignore, generic: false });
    if (!items.length) throw new Error(`no version numbers found in ${msgs.length} posts`);
    await writeFile(`${out}/notam.json`, JSON.stringify({ sample: false, items: items.map(({ new: _, ...i }) => i) }, null, 1) + '\n');
    console.log(`NOTAM versions saved: ${items.map(i => `${i.name} ${i.version}`).join(', ')}.`);
    const added = items.filter(i => i.new);
    if (added.length) console.log(`::notice::Not on the NOTAM list in discord/config.json, shown as written: ${added.map(i => `${i.name} ${i.version}`).join(', ')}. Add them to the list to control their names.`);
  } catch (e) {
    console.log(`::warning::NOTAM versions were not updated: ${e.message}. The site keeps the last ones.`);
  }
}
// Open Mod Manager: package names and versions from the Wing's two repository files. The addresses are
// GitHub secrets and are never written to a file or the log. A problem here never stops the rest.
{
  const repos = [['DCS', process.env.OMM_REPO_DCS], ['Saved Games', process.env.OMM_REPO_SAVEDGAMES]].filter(r => r[1]);
  const done = [];
  for (const [label, url] of repos) {
    try {
      const r = await fetch(url.trim(), { headers: { 'User-Agent': '442vWG-website' } });
      if (!r.ok) throw new Error(`answered ${r.status}`);
      const xml = await r.text();
      const read = readOmm(xml), shape = read.shape;
      // Optional packages are left out; only required mods show on the site.
      const packages = read.packages.filter(p => !/\boptional\b/i.test(p.for));
      if (!packages.length) console.log(`OMM ${label} sample: ${[...xml.matchAll(/<mod\b[^>]*>/g)].slice(0, 3).map(m => { const id = m[0].match(/ident="([^"]*)"/)?.[1]; const f = m[0].match(/file="([^"]*)"/)?.[1] || ''; return `ident=${id} file-ending=${f.slice(-8).replace(/.*\//, '')}`; }).join(' ; ')}`);
      console.log(`OMM ${label}: ${packages.length} packages. File layout: ${shape.slice(0, 600)}`);
      if (!packages.length) throw new Error('no packages could be read');
      done.push({ label, packages });
    } catch (e) {
      console.log(`::warning::The OMM ${label} repository couldn't be read (${e.message}). The site keeps the last list.`);
    }
  }
  if (repos.length && done.length === repos.length) {
    await writeFile(`${out}/omm.json`, JSON.stringify({ sample: false, repos: done }, null, 1) + '\n');
    console.log(`OMM packages saved: ${done.map(d => d.packages.map(p => `${p.name} ${p.version}`).join(', ')).join(' | ')}.`);
  }
}
await save('ato.json', { sample: false, missions });
await save('roster.json', { sample: false, members });
console.log(`${missions.length} missions and ${members.length} roster entries saved. ${skipped} members skipped because they have no usable server nickname.`);
