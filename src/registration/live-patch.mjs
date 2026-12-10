import { applyOrderChoices, putInGroup } from './order-choices.mjs';
import { overlayReferences } from './model.mjs';
// Office, 17 Nov: every public page follows the office's corrections the way the
// main directory does. The pages are built ahead of time from the roll; once
// open they fetch the same public data as the directory (no contacts) and apply
// the office's changes: corrections, photos, deletions, hides, role changes and
// people the office added.

// The live roll: the published records with the office's changes applied.
export function liveRoll(referencePeople, publicData) {
  // People who registered but are not on our list (19 Nov) join the Order pages too.
  const listed = overlayReferences(referencePeople, publicData);
  const known = new Set(listed.map(p => p.id));
  const newcomers = (publicData.roll || []).filter(r => !r.referenceId || !known.has(r.referenceId)).map(r => ({ id: r.id, role: r.role, name: r.name, title: r.title, organization: r.organization, denomination: r.denomination || '', group: r.group || '', city: r.city || '', country: r.country || '', image: r.image || '', photo: r.photo || '', bishop: r.bishop || '', branch: r.branch || '', gender: r.gender || '', yearAppointed: r.yearAppointed || '', yearOrdained: r.yearOrdained || '', yearConsecrated: r.yearConsecrated || '', registered: true }));
  const people = [...listed, ...newcomers];
  return {
    people,
    byId: new Map(people.map(p => [p.id, p])),
    baseById: new Map(referencePeople.map(p => [p.id, p])),
    overrides: publicData.overrides || {},
    logos: publicData.catalog?.logos || {}, // the office's church logos (Denominations tab)
    structure: publicData.pageStructure || null, // the office's Order of Bishops structure, if edited
    pastorBoxes: publicData.pastorBoxes || null, // the office's pastors' boxes, if edited
    orderChoices: publicData.orderChoices || {}, // bishops' own groups (19 Nov)
    // Office, 19 Nov: everyone in good standing (their record and their account), for the tick.
    goodStanding: new Set((publicData.roll || []).flatMap(r => [r.id, r.referenceId]).filter(Boolean)),
    year: publicData.year || '',
    // Office, 20 Nov: once the deadline is applied everyone shown is in good standing, so no seal.
    deadlineApplied: Boolean(publicData.deadline?.applied),
  };
}

// One curated bishop card (Order of Bishops, Councils): dropped when the office
// deleted, hid or made them a pastor; otherwise the office's corrections win.
export function patchBishop(entry, live) {
  // Office, 4 Dec: a card placed by hand without a record link follows the record with the
  // same name, so a bishop removed or brought down leaves these pages too.
  const named = (n) => String(n || '').toLowerCase().replace(/[^a-z]/g, '');
  const id = entry.rosterId || [...live.baseById.values(), ...live.people].find((p) => named(p.name) === named(entry.name))?.id;
  if (id && live.overrides[id]?.deleted) return null; // deleted by the office, a record it added itself included (4 Dec)
  if (!id || !live.baseById.has(id) && !live.byId.has(id)) return entry; // not on the roll: keep as published
  const p = live.byId.get(id);
  const o = live.overrides[id] || {}, base = live.baseById.get(id) || {};
  // Deleted or hidden, or made a pastor by the office. (A few bishops are listed
  // here from a pastor record the roll has not caught up with; they stay.)
  if (!p || (p.role !== 'bishop' && o.role !== undefined)) return null;
  if (p.title === 'Lay President') return null; // lay presidents are pastors (office, 19 Nov): never among the bishops
  const out = { ...entry };
  if (o.name !== undefined) out.name = p.name;
  if (o.title !== undefined) out.title = p.title;
  if (o.denomination !== undefined && (!entry.church || entry.church === base.denomination)) out.church = p.denomination;
  if (o.yearConsecrated !== undefined) out.consecrated = p.yearConsecrated;
  if (o.yearAppointed !== undefined) out.appointed = p.yearAppointed;
  else if (!out.appointed && (p?.yearAppointed || base.yearAppointed)) out.appointed = p?.yearAppointed || base.yearAppointed; // office, 19 Nov: the roster's year when the page has none
  if (o.yearOrdained !== undefined) out.ordained = p.yearOrdained;
  else if (!out.ordained && (p?.yearOrdained || base.yearOrdained)) out.ordained = p?.yearOrdained || base.yearOrdained;
  if (p.photo) out.photo = p.photo; // a portrait the office uploaded
  if (o.country !== undefined && entry.country !== undefined) out.country = p.country;
  return out;
}

const cardOf = p => ({ name: p.name, rosterId: p.id, bishop: true, church: p.denomination || '', title: p.title || 'Bishop', image: p.image || '', photo: p.photo || '', consecrated: p.yearConsecrated || '', appointed: p.yearAppointed || '', ordained: p.yearOrdained || '', country: p.country || '' });

// The Order of Bishops / Councils groups with the office's changes. A bishop the
// office added or made a bishop joins the group (or line) where bishops of the
// same church already are; failing that, a group of the same name.
export function patchGroups(groups, live) {
  const patchList = list => list.map(e => patchBishop(e, live)).filter(Boolean);
  const out = groups.map(g => ({ ...g,
    people: patchList(g.people || []),
    ...(g.all ? { all: patchList(g.all) } : {}),
    ...(g.parts ? { parts: g.parts.map(part => ({ ...part, people: patchList(part.people) })) } : {}),
  }));
  const everyone = () => out.flatMap(g => [...g.people, ...(g.all || []), ...(g.parts || []).flatMap(p => p.people)]);
  const shown = new Set(everyone().map(p => p.rosterId).filter(Boolean));
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z]/g, '');
  // A bishop the office re-entered as a new record (the same name as one this page
  // lists, whose own record is gone or not a bishop) takes that card's place,
  // wherever it is, so they keep their councils and groups.
  const dropped = new Map(groups.flatMap(g => [...(g.people || []), ...(g.all || []), ...(g.parts || []).flatMap(x => x.people)])
    .filter(e => e.rosterId && !shown.has(e.rosterId)).map(e => [norm(e.name), e.rosterId]));
  for (const p of live.people.filter(p => p.role === 'bishop' && !shown.has(p.id))) {
    const from = dropped.get(norm(p.name));
    const same = everyone().find(e => norm(e.name) === norm(p.name)); // still listed under its old record
    if (!from && !same) continue;
    const card = cardOf(p);
    if (same) { if (p.photo) for (const e of everyone()) if (norm(e.name) === norm(p.name)) e.photo = p.photo; shown.add(p.id); continue; } // already on the page under that name: no second card, but the office's photo
    // the dropped card was filtered out already: put it back where it stood
    groups.forEach((g, gi) => {
      const put = (src, dst) => src.forEach((e, i) => { if (e.rosterId === from) dst.splice(Math.min(i, dst.length), 0, { ...e, rosterId: p.id, name: p.name, title: p.title || e.title, photo: p.photo || '', church: e.church || card.church }); });
      put(g.people || [], out[gi].people); if (g.all) put(g.all, out[gi].all); (g.parts || []).forEach((x, pi) => put(x.people, out[gi].parts[pi].people));
    });
    shown.add(p.id);
  }
  // Office, 10 Dec: the church groups follow each bishop's record. A bishop whose group
  // changed (UD Ghana to UD Africa, say) leaves his old church group and is placed below
  // in the new one, as a new bishop would be; councils, Emeritus and the rest stay as they are.
  const CHURCH = new Set(['united-denominations', 'first-love-church', 'affiliated-denominations']);
  const homeOf = new Map(groups.map(g => {
    const c = {};
    for (const e of [...(g.people || []), ...(g.all || []), ...(g.parts || []).flatMap(x => x.people)]) { const k = live.baseById.get(e.rosterId)?.group; if (k) c[k] = (c[k] || 0) + 1; }
    return [g.slug, Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] || ''];
  }));
  const moved = new Set();
  for (const g of out.filter(g => CHURCH.has(g.section) && homeOf.get(g.slug))) {
    const leaves = e => { const p = live.byId.get(e.rosterId), b = live.baseById.get(e.rosterId); return Boolean(p && b && p.group && b.group === homeOf.get(g.slug) && p.group !== homeOf.get(g.slug)); };
    for (const list of [g.people, g.all, ...(g.parts || []).map(x => x.people)].filter(Boolean)) for (let i = list.length - 1; i >= 0; i--) if (leaves(list[i])) { moved.add(list[i].rosterId); list.splice(i, 1); }
    if (g.parts) g.parts = g.parts.filter(x => x.people.length);
  }
  const churchOf = id => (live.byId.get(id) || live.baseById.get(id) || {}).denomination;
  const orgOf = id => (live.byId.get(id) || live.baseById.get(id) || {}).organization;
  // New sign-ups are placed exactly as the listed bishops are (office, 22 Nov); one who chose
  // their own groups at sign-up stands only there (below), with no box of their own here.
  const chose = new Set(Object.entries(live.orderChoices || {}).filter(([, g]) => g?.length).map(([id]) => id));
  for (const p of live.people.filter(p => p.role === 'bishop' && !p.lay && p.title !== 'Lay President' && (!shown.has(p.id) || moved.has(p.id)) && !chose.has(p.id))) {
    const card = cardOf(p);
    const sameChurch = list => list.some(e => e.rosterId && churchOf(e.rosterId) === p.denomination && orgOf(e.rosterId) === p.organization);
    let placed = false;
    const home = p.organization === 'First Love' ? 'first-love-church' : p.organization === 'United Denominations' ? 'united-denominations' : '';
    for (const g of [...out.filter(g => g.section === home), ...out.filter(g => g.section !== home)]) {
      if (placed || ['councils', 'para-church'].includes(g.section)) continue;
      if (moved.has(p.id) && homeOf.get(g.slug) && homeOf.get(g.slug) !== p.group) continue; // only a group of his new church
      if (g.large && g.parts && (g.parts.some(x => sameChurch(x.people)))) { putInGroup(g, card); placed = true; continue; } // by country (UD Africa)
      const part = (g.parts || []).find(x => sameChurch(x.people));
      if (part) { part.people.push(card); if (g.all) g.all.push(card); placed = true; }
      else if (sameChurch(g.people) || (g.all && sameChurch(g.all))) { if (g.all) g.all.push(card); else g.people.push(card); placed = true; }
    }
    if (!placed) { const g = out.find(g => p.group && g.name.toLowerCase().includes(p.group.toLowerCase())); if (g) { putInGroup(g, card); placed = true; } }
    // A church new to these pages gets its own box at the end.
    if (!placed) { const slug = `office-${String(p.denomination || p.group || p.organization || 'other').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`; let g = out.find(x => x.slug === slug); if (!g) { g = { slug, name: `The Bishops of ${p.denomination || p.group || p.organization || 'Other Churches'}`, section: 'office', people: [], initials: '', colour: out[out.length % out.length]?.colour || '#1f3a5f' }; out.push(g); } g.people.push(card); placed = true; }
    shown.add(p.id);
  }
  // Bishops who chose their own groups (19 Nov) stand exactly there.
  applyOrderChoices(out, live.orderChoices, id => { const p = live.byId.get(id); return p && p.role === 'bishop' ? cardOf(p) : null; });
  const key = p => p.rosterId || p.name;
  const countOf = list => new Set(list.map(key)).size;
  for (const g of out) g.count = countOf(g.parts ? g.parts.flatMap(p => p.people) : g.all || g.people);
  return { groups: out, total: countOf(out.flatMap(g => g.parts ? g.parts.flatMap(p => p.people) : g.all || g.people)) };
}
