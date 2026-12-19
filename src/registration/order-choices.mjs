// Office, 19 Nov: bishops choose their own groups on the Order of Bishops pages
// (several if they belong to several, each with an optional role), at sign-up
// and from their account. The pages then place them where they chose, with no
// work for the office. Pastors are never asked: they keep their own details.
const slugOk = (s) => /^[a-z0-9][a-z0-9-]{0,79}$/.test(String(s || ''));

// Every group a bishop can choose, by section, from the Order structure in use
// (the office's saved one, or the published one).
export function orderGroupOptions(structure) {
  const sections = [];
  for (const g of structure?.groups || []) for (const o of g.organisations || []) {
    const options = (o.directoryGroups || []).filter((x) => x.slug && x.name).map((x) => ({ slug: x.slug, name: x.name.replace(/^The /, '') }));
    if (options.length) sections.push({ slug: o.slug, name: o.name.replace(/^The /, '').trim(), options });
  }
  return sections;
}

// Office, 19 Dec: a First Love Movement bishop sent to start his church in a country that
// has no group yet ticks "my church in a new country". His group is then named from his own
// record, church and country ("Go Ye Church – Belgium"), and is made on the Order pages the
// first time; if he moves country it follows him. A name already listed joins that group.
export const NEW_BRANCH = 'new-branch';
export const FIRST_LOVE_SECTION = 'first-love-church';
const branchKey = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['\u2019]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^the /, '');
const titled = (s) => { const t = String(s || '').trim(); return t === t.toLowerCase() ? t.replace(/\b\p{L}/gu, (c) => c.toUpperCase()) : t; };
export const branchName = (church, country) => { const c = titled(church), k = titled(country); return c && k ? `${c} – ${k}` : ''; };
export function firstLoveGroups(structure) {
  for (const g of structure?.groups || []) for (const o of g.organisations || []) if (o.slug === FIRST_LOVE_SECTION) return (o.directoryGroups || []).filter((x) => x.slug && x.name);
  return [];
}
// The listed group with this name, if there is one (by name or by its address).
export const sameBranch = (x, name) => { const k = branchKey(name); return Boolean(k) && (branchKey(String(x.name || '').replace(/^The Bishops? of /, '')) === k || String(x.slug || '').replace(/-/g, ' ') === k); };
// The group's name for a bishop who ticked it: the listed one, or his own church and country.
export function branchOf(structure, person) {
  const name = branchName(person?.denomination ?? person?.church, person?.country);
  return name ? firstLoveGroups(structure).find((x) => sameBranch(x, name))?.name || name : '';
}

// The group a new bishop starts with: the First Love Movement group of the church he chose.
export function startingGroups(structure, rosterId, groupName) {
  const mine = orderGroupsOf(structure, rosterId);
  if (mine.length || !groupName) return mine;
  const g = firstLoveGroups(structure).find((x) => x.name === groupName);
  return g ? [{ slug: g.slug, role: '' }] : [];
}
// The groups (and roles) a listed bishop is in today, to start their choice from.
export function orderGroupsOf(structure, rosterId) {
  if (!rosterId) return [];
  const out = [];
  for (const g of structure?.groups || []) for (const o of g.organisations || []) for (const x of o.directoryGroups || [])
    for (const p of x.people || []) if (p.rosterId === rosterId && !out.some((c) => c.slug === x.slug)) out.push({ slug: x.slug, role: p.role || '' });
  return out;
}

// The member's choice, checked: known-looking slugs, short roles, no repeats.
export function cleanOrderGroups(value) {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set();
  return value.slice(0, 40).map((c) => ({ slug: String(c?.slug || '').trim(), role: String(c?.role || '').trim().slice(0, 80) }))
    .filter((c) => slugOk(c.slug) && !seen.has(c.slug) && seen.add(c.slug));
}

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Place each bishop who chose groups exactly where they chose (live pages).
// groups: the patched page groups; choices: { personId: [{ slug, role }] };
// cardFor(personId) builds a card for someone not yet on the page.
// A card into a group: a group shown by country or by church takes it on the
// bishop's own country or church line (made if new), like everyone listed there.
export function putInGroup(g, card) {
  if (g.parts) {
    const key = g.large ? norm(card.country) : norm(card.church);
    let part = g.parts.find((p) => p.slug === `${g.slug}-${key}`) || (key && g.parts.find((p) => norm(p.name).endsWith(key)));
    if (!part) { part = { slug: `${g.slug}-${key || 'other'}`, name: `The Bishops of ${g.large ? card.country || 'Other' : card.church || 'Other'}`, people: [], colour: g.parts[0]?.colour }; g.parts.push(part); }
    part.people.push(card); if (g.all) g.all.push(card);
    return;
  }
  (g.all || g.people).push(card);
}
// "My church in a new country" becomes the First Love line of his church and country: the one
// listed, or a new line made for it at the end.
function newBranch(groups, picked, id, cardFor) {
  const rest = picked.filter((c) => c.slug !== NEW_BRANCH);
  const fl = groups.find((g) => g.section === FIRST_LOVE_SECTION && g.parts);
  const all = (g) => [...(g.people || []), ...(g.all || []), ...(g.parts || []).flatMap((p) => p.people)];
  const who = cardFor(id) || groups.flatMap(all).find((c) => c.rosterId === id);
  const name = branchName(who?.church, who?.country);
  if (!fl || !name) return rest;
  let part = fl.parts.find((p) => sameBranch(p, name));
  if (!part) { part = { slug: `branch-${branchKey(name).replace(/ /g, '-')}`.slice(0, 80), name: `The Bishops of ${name}`, people: [], initials: '', colour: fl.parts[(fl.parts.length * 5 + 3) % Math.max(fl.parts.length, 1)]?.colour, branch: true }; fl.parts.push(part); }
  const role = picked.find((c) => c.slug === NEW_BRANCH)?.role || '';
  return rest.some((c) => c.slug === part.slug) ? rest : [...rest, { slug: part.slug, role }];
}
const KEPT = new Set(['emeritus']);
const CHURCH_SECTIONS = new Set(['united-denominations', 'first-love-church', 'affiliated-denominations']);
export function applyOrderChoices(groups, choices, cardFor) {
  if (!choices || !Object.keys(choices).length) return groups;
  const lists = (g) => [g.people || [], ...(g.all ? [g.all] : []), ...(g.parts || []).map((p) => p.people)];
  for (const [id, picked] of Object.entries(choices)) {
    const chosen = picked.some((c) => c.slug === NEW_BRANCH) ? newBranch(groups, picked, id, cardFor) : picked;
    const existing = [];
    // Office, 10 Dec: Emeritus is the office's to keep; a bishop's own choice never takes them off it.
    // His church groups follow his choice only if he chose a church group, and his councils and
    // para-church groups only if he chose one of those: choosing none of a kind leaves him as he is.
    const kindOf = (g) => (CHURCH_SECTIONS.has(g.section) ? 'church' : 'other');
    const findGroup = (slug) => groups.find((x) => x.slug === slug) || groups.find((x) => (x.parts || []).some((p) => p.slug === slug));
    const kinds = new Set(chosen.map((c) => findGroup(c.slug)).filter(Boolean).map(kindOf));
    for (const g of groups) for (const list of lists(g)) for (let i = list.length - 1; i >= 0; i--)
      if (list[i].rosterId === id) { existing.push({ group: g.slug, card: list[i] }); if (!KEPT.has(g.slug) && kinds.has(kindOf(g))) list.splice(i, 1); }
    const base = existing[0]?.card || cardFor(id);
    if (!base) continue;
    for (const { slug, role } of chosen) {
      // A whole group (UD Ghana West), or one part of a group (a First Love church, a council).
      const g = groups.find((x) => x.slug === slug) || groups.find((x) => (x.parts || []).some((p) => p.slug === slug));
      if (!g || (lists(g).some((l) => l.some((c) => c.rosterId === id)) && (KEPT.has(g.slug) || !kinds.has(kindOf(g))))) continue;
      const before = existing.find((e) => e.group === g.slug)?.card;
      const peers = g.parts?.find((p) => p.slug === slug)?.people || g.people || [];
      // A council's cards name the council; a church group's name the church.
      const label = peers.find((p) => p.councilLabel);
      const card = { ...(before || base), role: role || '', ...(label ? { church: label.church, councilLabel: true } : before ? {} : { councilLabel: false }) };
      if (g.parts && g.slug !== slug) { g.parts.find((p) => p.slug === slug).people.push(card); if (g.all) g.all.push(card); continue; }
      putInGroup(g, card);
    }
  }
  const key = (p) => p.rosterId || p.name;
  for (const g of groups) {
    g.parts = g.parts?.filter((p) => p.people.length);
    for (const p of g.parts || []) if (p.branch) p.name = p.name.replace(/^The Bishops? of /, new Set(p.people.map((c) => c.rosterId || c.name)).size === 1 ? 'The Bishop of ' : 'The Bishops of ');
    g.count = new Set((g.parts ? g.parts.flatMap((p) => p.people) : g.all || g.people).map(key)).size;
  }
  return groups;
}

// Office, 29 Nov: the Order of Bishops groups (UD Ghana Central, West, East and every
// other) are offered in every group filter, alongside each record's own group. A
// bishop is in the groups the Order pages show them in, or the ones they chose; a
// pastor is in their bishop's. Built from the structure in use, so the office's
// changes to the Order pages reach the filters too.
const nameKey = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const CHURCH_ORGS = new Set(['united-denominations', 'first-love-church', 'affiliated-denominations']);
export function withOrderGroups(list, structure, choices = {}) {
  const bySlug = new Map(), byPerson = new Map(), kindBySlug = new Map(), kindByName = new Map();
  let keptName = '';
  const add = (id, name) => { if (!byPerson.has(id)) byPerson.set(id, new Set()); byPerson.get(id).add(name); };
  // Office, 10 Dec: a church group (UD Ghana Central, UD Africa, a First Love church) holds a bishop
  // only while his record is in that church's group, as on the Order pages; a bishop who moved
  // is found under his new group instead.
  const groupOf = new Map(list.flatMap((p) => [[p.referenceId || p.id, p.group], [p.id, p.group]]));
  for (const g of structure?.groups || []) for (const o of g.organisations || []) for (const x of o.directoryGroups || []) {
    if (!x.slug || !x.name) continue;
    bySlug.set(x.slug, x.name);
    const kind = CHURCH_ORGS.has(o.slug) ? 'church' : 'other';
    kindBySlug.set(x.slug, kind); kindByName.set(x.name, kind);
    for (const part of x.parts || []) if (part.slug) kindBySlug.set(part.slug, kind);
    if (KEPT.has(x.slug)) keptName = x.name;
    const cards = x.parts ? x.parts.flatMap((part) => part.people || []) : x.people || [];
    const count = {};
    for (const p of cards) { const k = groupOf.get(p.rosterId); if (k) count[k] = (count[k] || 0) + 1; }
    const home = CHURCH_ORGS.has(o.slug) ? Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0] : '';
    // A card added by hand may have no record id: it is matched by name (Stanley Osei-Bonsu).
    for (const p of cards) {
      if (home && groupOf.get(p.rosterId) && groupOf.get(p.rosterId) !== home) continue;
      if (p.rosterId) add(p.rosterId, x.name); else if (p.name && p.bishop !== false) add(`name:${nameKey(p.name)}`, x.name);
      // Office, 19 Dec: a card whose record was replaced by a new one (Bishop Joshua Heward-Mills's
      // card still points to his old record) is found by the bishop's name.
      if (p.rosterId && !groupOf.has(p.rosterId) && p.name && p.bishop !== false) add(`name:${nameKey(p.name)}`, x.name);
    }
  }
  // As on the pages (10 Dec): Emeritus stays, and a kind of group he chose none of stays as it was.
  kindBySlug.set(NEW_BRANCH, 'church');
  const personOf = new Map(list.flatMap((p) => [[p.id, p], ...(p.referenceId ? [[p.referenceId, p]] : [])]));
  for (const [id, chosen] of Object.entries(choices || {})) if (chosen?.length) {
    const kinds = new Set(chosen.map((c) => kindBySlug.get(c.slug)).filter(Boolean));
    const kept = [...(byPerson.get(id) || [])].filter((name) => name === keptName || !kinds.has(kindByName.get(name)));
    const named = chosen.map((c) => c.slug === NEW_BRANCH ? branchOf(structure, personOf.get(id)) : bySlug.get(c.slug)).filter(Boolean);
    byPerson.set(id, new Set([...kept, ...named]));
  }
  // Office, 19 Dec: a lay president is not on the Order pages, but the office places him in a
  // group (orderGroup), so he and his pastors are counted in it (filters, deadlines).
  const layGroup = (p) => p.title === 'Lay President' && p.orderGroup && kindByName.has(p.orderGroup) ? new Set([p.orderGroup]) : null;
  const own = (p) => layGroup(p) || byPerson.get(p.referenceId || p.id) || byPerson.get(p.id) || (p.role === 'bishop' ? byPerson.get(`name:${nameKey(p.name)}`) : null) || null;
  const bishops = new Map();
  for (const p of list) if (p.role === 'bishop' && own(p)) bishops.set(nameKey(p.name), own(p));
  // Office, 19 Dec: a bishop renamed on her record (Joy-Philippe Bruce is now Joy Bruce) keeps the
  // pastors who still name her the old way: same first and last name, and no other bishop like it.
  const ends = (s) => { const w = nameKey(s).split(' ').filter(Boolean); return w.length ? `${w[0]} ${w[w.length - 1]}` : ''; };
  const byEnds = new Map();
  for (const [k, g] of bishops) { const e = ends(k); byEnds.set(e, byEnds.has(e) ? null : g); }
  const bishopGroups = (name) => bishops.get(nameKey(name)) || (name ? byEnds.get(ends(name)) || undefined : undefined);
  return list.map((p) => {
    const groups = p.role === 'bishop' ? own(p) : bishopGroups(p.bishop);
    return groups?.size ? { ...p, orderGroups: [...groups] } : p;
  });
}
export const inGroup = (p, group) => !group || p.group === group || Boolean(p.orderGroups?.includes(group));
export const groupNames = (list) => [...new Set(list.flatMap((p) => [p.group, ...(p.orderGroups || [])]).filter(Boolean))].sort();
