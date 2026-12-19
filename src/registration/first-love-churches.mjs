// Office, 19 Dec: every First Love Movement group is its own church, with its own page.
// The group on the Order of Bishops pages → the church its people belong to. A name a UD
// church already has takes "FL" at the end; a name two First Love groups share takes the country.
export const FIRST_LOVE_CHURCHES = {
  'First Love Center': 'First Love Center',
  'First Love Campuses': 'First Love Campuses',
  'First Love UK': 'First Love UK',
  'Only Jesus UK': 'Only Jesus UK',
  "Centre Chrétien de l'Amour – DR Congo": "Centre Chrétien de l'Amour",
  "Fiangonana Fahazavana Velona Int'l – Madagascar": "Fiangonana Fahazavana Velona Int'l",
  'Bénédiction Totale – France': 'Bénédiction Totale',
  'Église du Premier Amour – Cameroon': 'Église du Premier Amour Cameroon',
  'Église du Premier Amour – Switzerland': 'Église du Premier Amour Switzerland',
  'Erste Liebe Kirche – Switzerland': 'Erste Liebe Kirche',
  'First Love Church – Belize': 'First Love Church Belize',
  'First Love Church – Australia': 'First Love Church Australia',
  'First Love Church – Manila': 'First Love Church Manila',
  'First Love Church – New Zealand': 'First Love Church New Zealand',
  "La Belle Eglise – Côte d'Ivoire": 'La Belle Eglise FL',
  'Overcomers House Church – Zambia': 'Overcomers House Church',
  'Enlargement City Church – Chicago': 'Enlargement City Church',
  'Mighty Foundations Ministries – New York': 'Mighty Foundations Ministries',
  'Go Church – Belgium': 'Go Church',
  'Go Ye Church – Netherlands': 'Go Ye Church',
  'Jesus Gefunden – Germany': 'Jesus Gefunden',
  'Love Christian Church – Botswana': 'Love Christian Church',
  'Mikdash Church International – Ethiopia': 'Mikdash Church International',
  "The Mountain of the Lord's House – Kenya": "Mountain of the Lord's House Kenya",
  "The Mountain of the Lord's House – Tanzania": "Mountain of the Lord's House Tanzania",
  'Tell Them Church – Sierra Leone': 'Tell Them Church FL',
  'Others International Church – Zimbabwe': 'Others International Church FL',
};
// The churches that are new with this change (Go Church, Go Ye Church and Jesus Gefunden had pages already).
export const NEW_FIRST_LOVE_CHURCHES = [...new Set(Object.values(FIRST_LOVE_CHURCHES))].filter((n) => !['Go Church', 'Go Ye Church', 'Jesus Gefunden'].includes(n));
// First Love's list of churches: the group churches join it. The old shared "First Love Church"
// (now First Love Center's page) and UD's La Belle Eglise stay valid for older records, but are
// no longer offered to choose.
export const firstLoveList = (list = []) => [...new Set([...list, ...Object.values(FIRST_LOVE_CHURCHES)])].sort((a, b) => a.localeCompare(b));
const NOT_OFFERED = new Set(['first love church', 'la belle eglise']);
export const offeredChurches = (organization, list = [], current = '') => organization !== 'First Love' ? list
  : list.filter((d) => !NOT_OFFERED.has(String(d).toLowerCase()) || String(d).toLowerCase() === String(current || '').toLowerCase());
// The First Love Movement group a church belongs to, for a bishop signing up from its page.
export const groupOfChurch = (church) => { const k = String(church || '').trim().toLowerCase(); return Object.keys(FIRST_LOVE_CHURCHES).find((g) => FIRST_LOVE_CHURCHES[g].toLowerCase() === k) || ''; };
