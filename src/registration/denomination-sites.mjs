import { normalName, overlayReferences, isLay, bySurname, byMinisterTitle, titleFor } from './model.mjs';
import { publicRosterFrom } from './live-roster.mjs';
import { headFirst } from './denomination-heads.mjs';
import denominationCatalog from './denomination-catalog.json' with { type: 'json' };
import { NEW_FIRST_LOVE_CHURCHES } from './first-love-churches.mjs';

// Office, 19 Dec: each First Love Movement group has its own page, in First Love Church's
// design. The First Love Church page became First Love Center's (its address still works).
const firstLove = denominationCatalog.find((s) => s.path === 'firstlovechurch');
const pathOfName = (name) => String(name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
const firstLoveSite = (name) => { const { path, ...site } = firstLove; return { ...site, name, shortName: name, subtitle: '', denominations: [name], firstLoveGroup: true }; };
const CHURCH_SITES = {
  ...Object.fromEntries(NEW_FIRST_LOVE_CHURCHES.map((name) => [pathOfName(name), name === 'First Love Center' ? { ...firstLoveSite(name), denominations: ['First Love Center', 'First Love Church'] } : firstLoveSite(name)])),
  // Office, 22 Dec: First Love Campuses is now Frontliners; its old address still shows the page.
  firstlovecampuses: { ...firstLoveSite('Frontliners'), denominations: ['Frontliners', 'First Love Campuses'], alias: 'frontliners' },
  // The old address shows First Love Center, and anyone still under the old name "First Love Church".
  ...Object.fromEntries(denominationCatalog.map(({ path, ...site }) => [path, path === 'firstlovechurch' ? { ...firstLoveSite('First Love Center'), denominations: ['First Love Center', 'First Love Church'], alias: 'firstlovecenter' } : site])),
  lighthousechapelinternational: {
    homeConcept: 2,
    name: 'Lighthouse Chapel International', shortName: 'Lighthouse Chapel', subtitle: 'International',
    denominations: ['Lighthouse Chapel International'], logo: 'assets/denominations/lighthouse-chapel.webp', accent: '#786133', directoryAction: 'Explore our ministers', directoryHeading: 'Find a minister',
  },
  pleasantsurprisechurchinternational: {
    homeConcept: 1, visualStyle: 'pleasantsurprise',
    name: 'Pleasant Surprise Church International', shortName: 'Pleasant Surprise Church International', subtitle: '',
    denominations: ['Pleasant Surprise', 'Pleasant Surprise Church International'], logo: 'assets/denominations/pleasant-surprise-cleaned.webp', accent: '#49305b', directoryAction: 'Meet our bishops & pastors', directoryHeading: 'Meet our ministers.',
  },
  // Office, 19 Dec: the four small UD Europe churches get their own pages.
  ...Object.fromEntries([
    ['Deep Love Church International', '#7a2e4d', 1, 'pleasantsurprise'],
    ['If I Live I Live For You Church Int', '#2f5d50', 2, 'gochurch'],
    ['Together Forever Church Int', '#3b4a7a', 1, 'pleasantsurprise'],
    ['Why Worry Church Int', '#6b4f2a', 2, 'gochurch'],
  ].map(([name, accent, homeConcept, visualStyle]) => [pathOfName(name), {
    homeConcept, visualStyle, name, shortName: name, subtitle: '', denominations: [name], logo: '', accent,
    directoryAction: 'View licensed ministers', directoryHeading: 'Licensed ministers',
  }])),
  gochurch: {
    homeConcept: 2,
    name: 'Go Church', shortName: 'Go Church', subtitle: '',
    denominations: ['Go Church'], logo: 'assets/denominations/go-church-cleaned.webp', accent: '#292b28', directoryAction: 'Find a licensed minister', directoryHeading: 'Our people.',
  },
};
// Every church site shares the accessible presentation first made for Pacific
// Islands Missionary Church: larger text, no search, filters or counts, the
// logo beside the church name and the standard heading, a slim header and the
// licensing notice in full. A site can still opt out of any one with false.
const STANDARD_PRESENTATION = { largeText: true, simpleDirectory: true, namedHeading: true, openLicenseNotice: true, logoHeading: true };
export const STANDARD_DIRECTORY_HEADING = 'Licensed Ministers in Good Standing';
export const DENOMINATION_SITES = Object.fromEntries(Object.entries(CHURCH_SITES)
  .map(([path, site]) => [path, { ...STANDARD_PRESENTATION, ...site, directoryHeading: STANDARD_DIRECTORY_HEADING }]));
export const denominationSite = key => DENOMINATION_SITES[key] || null;
// A denomination a bishop added (19 Nov) has no page built for it: its address is
// the name in small letters, and the live site serves it from the live list.
export const churchPathOf = name => String(name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
export function liveChurchFrom(catalog, path) {
  const entry = Object.entries(catalog?.added || {}).find(([name]) => churchPathOf(name) === path);
  if (!entry) return null;
  const [name, a] = entry;
  const logo = a.logo || catalog?.logos?.[name] || '';
  return { ...STANDARD_PRESENTATION, name, shortName: name, subtitle: '', denominations: [name], organization: a.organization,
    logo: logo ? (logo.startsWith('assets/') ? logo : `api/registration/media/blob?path=${encodeURIComponent(logo)}`) : '',
    accent: '#1f3a5f', homeLayout: 'quiet', visualStyle: 'gochurch', directoryAction: 'View bishops and pastors', directoryHeading: STANDARD_DIRECTORY_HEADING, live: true }; // a calm shared design until it has its own
}
// The page for such a church registers itself before it draws.
export const registerLiveChurch = (path, config) => { if (config && !DENOMINATION_SITES[path]) DENOMINATION_SITES[path] = config; };
// A church page's address (office, 19 Nov): kuriakecastle.org/<church>/rollofgoodstanding/licensingauthority/…
export const CHURCH_ROOT = 'rollofgoodstanding/licensingauthority';
export const churchHref = (path, sub = '', base = '') => `${base}/${path}/${CHURCH_ROOT}/${sub ? `${String(sub).replace(/^\/+|\/+$/g, '')}/` : ''}`;
// Scope the saved, current public fields; never infer a church from somebody's
// name, country, or a similar-looking denomination (Go Ye and Lighthouse City
// remain distinct). The main site and office continue to see the whole roster.
export function denominationPeople(snapshot, site, fallback = []) {
  const config = denominationSite(site);
  if (!config) return [];
  const names = new Set(config.denominations.map(normalName));
  const all = overlayReferences(publicRosterFrom(snapshot, fallback), snapshot);
  // Office instruction, 23 Oct: everyone on the denomination rosters
  // is publicly approved for now. This is a presentation policy only: it does
  // not approve an account, verify a payment, or change the central-site rules.
  // Photos follow the roll's rule: the edited portrait we hold stays, whatever a
  // member uploads (their upload is copied onto the record for the office to check).
  const onRoll = new Map((snapshot?.roll || []).filter(r => r.referenceId).map(r => [r.referenceId, r]));
  const photoOf = p => { const r = onRoll.get(p.id); return r ? { photo: r.photo || '', image: r.photo ? '' : r.image || p.image || '' } : p.image ? { photo: '', image: p.image } : {}; };
  const seal = !snapshot?.deadline?.applied; // office, 20 Nov: no seal once the deadline is applied
  const listed = all.filter(p => !p.unclaimed && names.has(normalName(p.denomination))).map(p => ({ ...p, ...photoOf(p), standing: true, goodStanding: seal && onRoll.has(p.id) }));
  // Someone new (not on our lists) who registers and is confirmed joins their
  // church's page by the denomination they chose (17 Nov).
  const newcomers = (snapshot?.roll || []).filter(r => !r.referenceId && names.has(normalName(r.denomination))).map(r => ({ ...r, standing: true, goodStanding: seal }));
  return [...listed, ...newcomers];
}
export const ministerSections = (people, { q = '', city = '', gender = '' } = {}) => {
  const words = normalName(q).split(' ').filter(Boolean);
  const lay = new Set(people.filter(isLay).map(p => normalName(p.name)));
  const matches = people.filter(p => (!city || p.city === city) && (!gender || p.gender === gender) && words.every(w => normalName(`${p.name} ${p.city || ''} ${p.country || ''} ${p.branch || ''}`).includes(w)));
  return {
    // Office, 22 Nov: the church's head bishop first (as on the Order of Pastors), then A to Z.
    bishops: matches.filter(p => p.role === 'bishop' && !isLay(p)).sort(headFirst(bySurname)),
    // Office, 19 Dec: a lay president leads his church's pastors, so he comes first; his pastors'
    // cards name him as their Lay President, not their bishop.
    pastors: matches.filter(p => p.role === 'pastor' || isLay(p)).sort((a, b) => (isLay(b) ? 1 : 0) - (isLay(a) ? 1 : 0) || byMinisterTitle(a, b))
      .map(p => lay.has(normalName(p.bishop || '')) ? { ...p, bishopTitle: 'Lay President' } : p),
  };
};

// Expand the public label without rewriting the office's saved title or rank.
export const ministerDisplayTitle = person => titleFor(person).replace(/\bRev\.(?=\s|$)/g, 'Reverend');
// A church site's signup is the central signup locked to that church. The
// organization and listed denomination come from the office's live catalog,
// so the server's catalog validation accepts the record. An organization with
// no denomination list (HJC) matches by its own or its group's name.
export function churchPlacement(catalog, site, groupNames = {}) {
  const config = denominationSite(site);
  if (!config) return null;
  const names = new Set(config.denominations.map(normalName));
  const church = { path: site, config, names, organization: '', denomination: '' };
  for (const organization of catalog?.organizations || []) {
    if (names.has(normalName(organization)) || names.has(normalName(groupNames[organization] || ''))) return { ...church, organization };
    const denomination = (catalog.denominations?.[organization] || []).find(d => names.has(normalName(d)));
    if (denomination) return { ...church, organization, denomination };
  }
  return church;
}
// Members on a church site only ever see that church's people.
export const inChurch = (church, p) => !church || (church.denomination || !church.organization
  ? church.names.has(normalName(p.denomination))
  : normalName(p.organization) === normalName(church.organization));
export const churchOfDenomination = denomination => Object.keys(DENOMINATION_SITES).filter(key => !DENOMINATION_SITES[key].alias)
  .find(key => DENOMINATION_SITES[key].denominations.some(d => normalName(d) === normalName(denomination))) || '';
