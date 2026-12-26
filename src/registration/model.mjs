import { cleanOrderGroups, withOrderGroups, NEW_BRANCH, firstLoveGroups, branchOf } from './order-choices.mjs';
import { FIRST_LOVE_CHURCHES, firstLoveList } from './first-love-churches.mjs';
import { ORGANISATIONS as ORDER_STRUCTURE } from './ministry-organisations.mjs';
import { checkReceipt, keptRates } from './receipt-auto.mjs';
import { DENOMINATIONS } from "./denominations.mjs";
import { GROUPS } from "./groups.mjs";
import { LOGOS } from "./logos.mjs";
import { canonicalBishopName, canonicalPersonName, canonicalPerson, canonicalOfficeNames } from './name-corrections.mjs';
import { mergeCurrentReferences } from './reference-merges.mjs';
// Full names for display; the short keys stay as stored identifiers.
export const ORGANIZATION_LABEL = {
  "First Love": "First Love Church",
  "United Denominations": "United Denominations",
  HJC: "Healing Jesus Campaign",
  FLOW: "FLOW",
  DHMM: "DHMM",
};
export const orgLabel = (key) => ORGANIZATION_LABEL[key] || key || "";
// The official-attire example that applies: women by organization (First Love
// red, United Denominations yellow), men by role (bishop red jacket, pastor
// clerical collar for a Rev.; a dark suit and tie for a Pastor).
export function attireExample({ role, gender, organization, title } = {}) {
  // Women bishops, whichever organization: the office's reference portrait (red jacket and hat).
  if (gender === "female" && role === "bishop")
    return { file: "assets/brand/female-bishop-example.jpg", caption: "Required: Official Attire for Female Bishops", alt: "Required attire example for female bishops" };
  if (gender === "female")
    return organization === "United Denominations"
      ? { file: "assets/brand/female-united-denominations-example.jpg", caption: "Required: Official United Denominations Attire", alt: "Required attire example for women in the United Denominations" }
      : { file: "assets/brand/female-first-love-example.jpg", caption: "Required: Official First Love Attire", alt: "Required attire example for women in First Love" };
  if (role === "bishop")
    return { file: "assets/brand/bishop-example-2.jpg", caption: "Required: official red jacket", alt: "Required bishop red-jacket example" };
  // A Rev. wears the clerical collar; a Pastor wears a dark suit and tie.
  if (title === "Rev.")
    return { file: "assets/brand/pastor-example.jpg", caption: "Required: dark jacket or suit with a clerical collar", alt: "Required attire example for a Rev.: clerical collar" };
  return { file: "assets/brand/pastor-suit-example.jpg", caption: "Required: dark suit and tie", alt: "Required attire example for a Pastor: dark suit and tie" };
}
export const ORGANIZATIONS = [
  "First Love",
  "United Denominations",
  "DHMM",
  "FLOW",
  "HJC",
  "Affiliated Denominations", // office, 17 Nov 2026
];
export const STORAGE_KEY = "drogs-registration-v1";
export const splitName = (name) => { const parts = String(name || "").trim().split(/\s+/); return parts.length > 1 ? { given: parts.slice(0, -1).join(" "), surname: parts.at(-1) } : { given: "", surname: parts[0] || "" }; };
export const bySurname = (a, b) => splitName(a.name).surname.localeCompare(splitName(b.name).surname) || a.name.localeCompare(b.name);
export const AMOUNTS = { bishop: 100, pastor: 20 }; // Office, 16 Nov 2026: pastors $20 (was $25)
// What a member types as the reference on their mobile-money transfer, so the
// line on the office's statement points back to one registration.
export const paymentReference = (r) =>
  `KC-${r.year}-${String(r.userId).replace(/-/g, "").slice(-6).toUpperCase()}`;
export const normalName = (value) =>
  canonicalBishopName(value)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
export const normalEmail = (value) =>
  String(value || "")
    .trim()
    .toLowerCase();
export const normalPhone = (value) => String(value || "").replace(/\D/g, "");
// Dialling codes for the countries on the roll, so a number typed the local way
// ("024 123 4567" in Ghana) becomes the international form WhatsApp needs.
export const DIAL_CODES = {
  ghana: "233", nigeria: "234", "united states": "1", usa: "1", "united kingdom": "44", uk: "44", "south africa": "27",
  kenya: "254", mozambique: "258", botswana: "267", zambia: "260", liberia: "231", togo: "228", italy: "39", uganda: "256",
  zimbabwe: "263", namibia: "264", "sierra leone": "232", benin: "229", switzerland: "41", australia: "61", canada: "1",
  cameroon: "237", guyana: "592", rwanda: "250", "cote d'ivoire": "225", "cote d'ivoire (ivory coast)": "225", "ivory coast": "225",
  germany: "49", tanzania: "255", "guinea-bissau": "245", jamaica: "1", guinea: "224", eswatini: "268", "new zealand": "64",
  france: "33", brazil: "55", gabon: "241", madagascar: "261", gambia: "220", "burkina faso": "226", mali: "223", senegal: "221",
  niger: "227", chad: "235", ethiopia: "251", malawi: "265", angola: "244", "cape verde": "238", "cabo verde": "238", netherlands: "31",
  belgium: "32", spain: "34", portugal: "351", ireland: "353", sweden: "46", norway: "47", denmark: "45", india: "91",
  "united arab emirates": "971", uae: "971", "trinidad and tobago": "1", "saint kitts and nevis": "1", "st kitts & nevis": "1", barbados: "1",
  "congo": "242", "dr congo": "243", "democratic republic of the congo": "243", "equatorial guinea": "240", "central african republic": "236",
  "south sudan": "211", sudan: "249", egypt: "20", morocco: "212", lesotho: "266", mauritius: "230", seychelles: "248", haiti: "509",
  "burundi": "257", "sao tome and principe": "239", "fiji": "679", "papua new guinea": "675",
};
// "+233 024 123 4567", "0241234567" (with a country), "233241234567" → "+233241234567".
// Returns "" when the number cannot be made international.
export function whatsappNumber(value, country = "") {
  let digits = normalPhone(value);
  const typedPlus = /^\s*\+/.test(String(value || "")) || /^\s*00/.test(String(value || ""));
  if (/^\s*00/.test(String(value || ""))) digits = digits.replace(/^00/, "");
  const code = DIAL_CODES[String(country || "").trim().toLowerCase()] || "";
  const codes = Object.values(DIAL_CODES).sort((a, b) => b.length - a.length);
  if (!typedPlus) {
    if (digits.startsWith("0")) {
      if (!code) return ""; // a local number with no country to place it in
      digits = code + digits.slice(1); // local form: the 0 stands for the country code
    } else if (code ? !digits.startsWith(code) : !codes.some((c) => digits.startsWith(c))) return "";
  }
  // A trunk 0 kept after the country code ("+233 024…") is dropped.
  const dial = codes.find((c) => digits.startsWith(c));
  if (dial && digits[dial.length] === "0" && digits.length - dial.length > 8) digits = dial + digits.slice(dial.length + 1);
  if (digits.length < 8 || digits.length > 15) return "";
  return `+${digits}`;
}
// Dates come as day/month/year from spreadsheets, or ISO from the form.
export function parseDob(value) {
  const v = String(value ?? "").trim();
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  let y, mo, d;
  if (m) [y, mo, d] = [m[1], m[2], m[3]];
  else if ((m = v.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/))) {
    [d, mo, y] = [m[1], m[2], m[3]];
    if (y.length === 2) y = (Number(y) > 30 ? "19" : "20") + y;
  } else return "";
  const iso = `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
  const t = new Date(`${iso}T00:00:00Z`);
  return Number.isFinite(t.getTime()) && t.toISOString().slice(0, 10) === iso ? iso : "";
}
// Same birthday, or one written with day and month swapped, or a day out.
export function dobClose(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  const [ay, am, ad] = a.split("-"), [by, bm, bd] = b.split("-");
  if (ay === by && am === bd && ad === bm) return true;
  return Math.abs(Date.parse(a) - Date.parse(b)) <= 86400000;
}
export const registrationEmail = (accountEmail, submittedEmail) =>
  String(accountEmail || "").endsWith("@drogs.invalid")
    ? normalEmail(submittedEmail)
    : normalEmail(accountEmail);
export const emptyState = () => ({
  version: 1,
  year: 2027,
  profiles: [],
  registrations: [],
  rosters: [],
  audit: [],
  // Office-editable structure and roster corrections (all optional; defaults apply when empty).
  hidden: [], // reference ids hidden from the public roll
  catalog: null, // { organizations: [...], denominations: { org: [...] } } or null for the built-in lists
  fees: null, // { bishop, pastor } in USD or null for AMOUNTS
  overrides: {}, // reference id → corrected fields, or { deleted: true }
  extraReferences: [], // people added to the roster by hand
  // Pause new sign-ups (general door and the pastoral-appointments door separately); existing members carry on.
  signup: { closed: false, notice: "", appointments: { closed: false, notice: "" } },
  // Office, 19 Nov: the registration deadline. While applied, the public pages show
  // only those in good standing; every record stays for the office.
  deadline: { applied: false, at: "", by: "", date: "" },
  // TEST (office, 21 Nov): email addresses used to test sign-up. Only these accounts
  // skip payment and have 30 minutes (not one week) for their bishop to confirm them.
  testEmails: [],
  blocked: [], // people refused at sign-up (office, 24 Nov)
});
// TEST (office, 21 Nov): is this a test account (by the email it signs in with)?
export const testEmailsOf = (state) => (Array.isArray(state?.testEmails) ? state.testEmails : []).map((e) => String(e || "").trim().toLowerCase()).filter(Boolean);
export const isTestEmail = (state, email) => Boolean(email) && testEmailsOf(state).includes(String(email).trim().toLowerCase());
export const SIGNUP_PAUSED = "Registration is paused at the moment. Please check back later.";
export const ENTRANCES = ["general", "appointments"];
export const entranceOf = (value) => (value === "appointments" ? "appointments" : "general");
export const signupOf = (state) => ({
  closed: Boolean(state?.signup?.closed),
  notice: String(state?.signup?.notice || "").trim(),
  appointments: { closed: Boolean(state?.signup?.appointments?.closed), notice: String(state?.signup?.appointments?.notice || "").trim() },
});
// The pause that applies to a given door: { closed, notice }.
export const pauseFor = (state, entrance) => { const s = signupOf(state); return entranceOf(entrance) === "appointments" ? s.appointments : { closed: s.closed, notice: s.notice }; };
// The organizations and denominations in force: the office's edited catalog, else the built-in lists.
// Groups sit between an organization and its denominations (UD Ghana, UD Africa,
// United Islands…). A person's group is the one on their record, else the group
// that lists their denomination.
// After a new roll is built, the office's saved structure and record corrections are brought in line with it
// (run once per roll by the server at start-up): every denomination the roll uses is in the structure, each
// United Denominations group lists what its bishops and pastors use. Office corrections remain
// authoritative; hidden ids that no longer exist are forgotten.
// One-off fixes to the office's saved decisions, each applied once at the next
// start-up and remembered in officeFixes so it never repeats.
// Office, 17 Nov 2026: while removing pastors listed under two bishops, the office
// and this site each deleted a different copy, so seven people vanished. Their
// records are restored once; nothing else the office did changes, and they can be
// deleted or hidden again on the admin page like anyone else.
// FLOW's pastors and bishops are all listed in Accra, Ghana (office, 19 Nov),
// never "Online" or another town.
export const FLOW_CITY = 'Accra', FLOW_COUNTRY = 'Ghana';
const OFFICE_FIXES = [{ id: 'restore-seven-2026-11-17', restore: ['Sb8c7d044', 'PF158', 'Sdb542231', 'S0ec63b27', 'S391d2dfe', 'PF260', 'S961d9198'] },
  // Office, 17 Nov: a member's own upload is only for the office to confirm it is
  // them. Uploads that registration copied onto records come off, so the edited
  // photos show again; photos the office uploaded stay.
  { id: 'member-photos-off-records-2026-11-17', memberPhotos: true },
  // Office, 17 Nov: the pastors still unregistered on Mother Nina Masuku's (B334)
  // uploaded list wait for her to confirm them, like everyone else.
  { id: 'nina-confirms-her-pastors-2026-11-17', claimRequired: ['B334'] },
  // Office, 18 Nov: registrations in FLOW (no list of denominations) blanked the
  // denomination on the record (Darius Phiri, Calvince Dondi). Blanks come off.
  { id: 'blank-denominations-2026-11-18', blankDenominations: true },
  // Pastors already waiting when the bishop's deadline starts get a fresh two weeks (office, 19 Nov).
  { id: 'claim-deadline-fresh-start-2026-11-19', freshDeadline: true },
  // Joshua Gbafa registered without his middle name and was not linked to his listed record (office, 19 Nov).
  { id: 'link-joshua-gbafa-2026-11-19', link: [{ userId: '6aa10206-ca20-4fae-a4ed-38504c43a70c', referenceId: 'S7f891fda' }] },
  // Walter Woelle's roll shows his edited portrait again (office, 19 Nov).
  { id: 'walter-edited-photo-2026-11-19', editedPhoto: ['903239e8-aa44-455f-8c15-360c1c0a69ec'] },
  // Three bishops on the Order of Bishops whose records said otherwise (office, 19 Nov).
  { id: 'three-bishops-2026-11-19', makeBishops: ['PN2177b36054d9', 'P5088'],
    addRecords: [{ id: 'Xstanleyoseibonsu', role: 'bishop', name: 'Stanley Osei-Bonsu', title: 'Bishop', gender: 'male', organization: 'United Denominations', denomination: 'Deep Love Church International', group: 'UD Europe', image: 'assets/organisations/people/stanley-osei-bonsu.webp', yearConsecrated: '2026', city: '', country: '' }] },
  // Office, 19 Nov: Bishop Victor Collins Asabere and the Suriname pastors move
  // from United Islands to Eschatos; United Islands is a group only now.
  { id: 'united-islands-to-eschatos-2026-11-19', renameDenominations: [{ from: 'United Islands', to: 'Eschatos', organization: 'United Denominations', group: 'Eschatos' }] },
  // Office, 19 Nov: the groups' names as the office writes them: Healing Jesus,
  // FLOW, DHMM, Makarios Ministers and Affiliated Denominations.
  { id: 'group-names-2026-11-19', setFields: ['BA1', 'BA2', 'BA3', 'BA4'].map(id => ({ id, fields: { group: 'Affiliated Denominations' } })) },
  // Office, 19 Nov: Bishops Heywood Osei-Bonsu and Allan David Opiyo show in
  // their red bishop's jacket on their church pages too.
  { id: 'new-bishops-red-portraits-2026-11-19', setFields: [
    { id: 'P5088', fields: { image: 'assets/organisations/people/heywood-osei-bonsu.webp' } },
    { id: 'PN2177b36054d9', fields: { image: 'assets/organisations/people/allan-opiyo-159533ae.webp' } }] },
  // Confirmed pastors whose line on their bishop's list is missing get it back, once (Walter Woelle, 19 Nov).
  { id: 'heal-bishop-lists-2026-11-19', healLists: true },
  // Office, 19 Nov: the Adjutancy's four archbishops (Eddie Fabin, Jacob
  // Godwyll, Kweku Amonoo-Neizer, Emmanuel Sakyi) are titled Archbishop, and
  // Joshua Heward-Mills was consecrated in 2019.
  { id: 'archbishops-and-joshua-2026-11-19', setFields: [
    { id: 'B41', fields: { title: 'Archbishop' } }, { id: 'B86', fields: { title: 'Archbishop' } },
    { id: 'B121', fields: { title: 'Archbishop' } }, { id: 'B49', fields: { title: 'Archbishop' } },
    { id: 'B194', fields: { yearConsecrated: '2019' } }] },
  { id: 'flow-accra-ghana-2026-11-19', flowAccra: true },
  // Joshua Heward-Mills's current record is the office's newer one (his first,
  // B194, is hidden): consecrated 2019 goes on it too (office, 19 Nov).
  { id: 'joshua-2019-current-record-2026-11-19', setFields: [{ id: 'Xd4988f0d7a', fields: { yearConsecrated: '2019' } }] },
  // Justice Gaisie is a bishop now (office, 19 Nov): one record, his bishop
  // record. His old Rev. record is hidden and anything linked to it moves over.
  { id: 'justice-gaisie-one-record-2026-11-19', retire: [{ id: 'P2498', into: 'Xc63d313fea' }] },
  // Office, 19 Nov: the three UK bishops are bishops only, each in his own
  // church under UD Europe, no longer Pleasant Surprise or anyone's pastor.
  { id: 'uk-bishops-own-churches-2026-11-19', onlyBishop: ['P177', 'P823', 'P2265'], setFields: [
    { id: 'P177', fields: { role: 'bishop', title: 'Bishop', bishop: '', organization: 'United Denominations', group: 'UD Europe', denomination: 'Together Forever Church Int' } },
    { id: 'P823', fields: { role: 'bishop', title: 'Bishop', bishop: '', organization: 'United Denominations', group: 'UD Europe', denomination: 'Why Worry Church Int' } },
    { id: 'P2265', fields: { role: 'bishop', title: 'Bishop', bishop: '', organization: 'United Denominations', group: 'UD Europe', denomination: 'If I Live I Live For You Church Int' } }] },
  // Office, 19 Nov: Joy Bruce (First Love) is a Mother, not an Episcopal Sister.
  { id: 'joy-bruce-mother-2026-11-19', setFields: [{ id: 'B323', fields: { title: 'Mother' } }] },
  // Office, 19 Nov: the denomination "Malawi" is First Love Malawi, a United
  // Denominations church in UD Africa (despite its name, not First Love).
  { id: 'first-love-malawi-2026-11-19', renameDenomination: { from: 'Malawi', to: 'First Love Malawi', organization: 'United Denominations', group: 'UD Africa' } },
  // Office, 19 Nov: the denomination "Seychelles" is First Love Seychelles, a
  // United Denominations church in United Islands.
  // Pastor Almudena Andeme Nguema Mondoho (Equatorial Guinea) stays with her
  // bishop Oreal Valerius Lartey's church, Malabo City State Church.
  { id: 'first-love-seychelles-2026-11-19', setFields: [{ id: 'Sa9ac3d2c', fields: { denomination: 'Malabo City State Church', organization: 'United Denominations', group: 'UD Africa' } }], renameDenomination: { from: 'Seychelles', to: 'First Love Seychelles', organization: 'United Denominations', group: 'United Islands' } },
  // Office, 19 Nov: Equatorial Guinea is two churches, each with its bishops'
  // pastors: Bata City State Church (Bishop Kwabena Asamoah Jnr, Josie Marie
  // Asamoah) and Malabo City State Church (Bishop Oreal Valerius Lartey).
  { id: 'equatorial-guinea-two-churches-2026-11-19', splitDenomination: { from: 'Equatorial Guinea', organization: 'United Denominations', group: 'UD Africa',
    byBishop: { B117: 'Bata City State Church', B101: 'Bata City State Church', B146: 'Malabo City State Church' } } },
  // Office, 19 Nov: both names carry the word Church.
  { id: 'first-love-church-malawi-2026-11-19', renameDenomination: { from: 'First Love Malawi', to: 'First Love Church Malawi', organization: 'United Denominations', group: 'UD Africa' } },
  { id: 'first-love-church-seychelles-2026-11-19', renameDenomination: { from: 'First Love Seychelles', to: 'First Love Church Seychelles', organization: 'United Denominations', group: 'United Islands' } },
  // Office, 19 Nov: one denomination each, whatever the country; everyone
  // keeps their own city and country. Jesus Gefunden and First Love Church
  // Zimbabwe are First Love, not United Denominations.
  // Office, 19 Nov: Bishops Joel and Sara Lanita Obuobisa and the Papua New
  // Guinea pastors (under Bishop John Boffah) move from United Islands to
  // Pacific Islands Missionary Church; Bishop Victor Collins Asabere and his
  // Suriname pastors stay in United Islands.
  { id: 'united-islands-to-pacific-islands-2026-11-19', splitDenomination: { from: 'United Islands', organization: 'United Denominations', group: 'United Islands',
    byBishop: { B92: 'Pacific Islands Missionary Church', B179: 'Pacific Islands Missionary Church', B94: 'Pacific Islands Missionary Church' } } },
  // Office, 19 Nov: the full names, with church pages at the new addresses.
  { id: 'full-church-names-2026-11-19', renameDenominations: [
    { from: "Pleasant Surprise", to: "Pleasant Surprise Church International", organization: "United Denominations", group: "UD Europe" },
    { from: "Everything By Prayer Center", to: "Everything By Prayer Church", organization: "United Denominations", group: "UD Africa" }] },
  { id: 'one-denomination-each-2026-11-19', renameDenominations: [
    { from: "Strong Christian Church South Africa", to: "Strong Christian Church", organization: "United Denominations", group: "UD Africa" },
    { from: "Tell Them", to: "Tell Them Church", organization: "United Denominations", group: "UD Europe" },
    { from: "Rose Of Sharon", to: "Rose of Sharon", organization: "United Denominations", group: "UD Europe" },
    { from: "Precious Souls Namibia", to: "Precious Souls Church", organization: "United Denominations", group: "UD Africa" },
    { from: "Precious Souls Church – Eswatini", to: "Precious Souls Church", organization: "United Denominations", group: "UD Africa" },
    { from: "Precious Souls Swaziland", to: "Precious Souls Church", organization: "United Denominations", group: "UD Africa" },
    { from: "Grace Internationale Sahel - Burkina Faso", to: "Grace Internationale Sahel", organization: "United Denominations", group: "UD Africa" },
    { from: "Grace Internationale Sahel - Mali", to: "Grace Internationale Sahel", organization: "United Denominations", group: "UD Africa" },
    { from: "Grace Internationale Sahel - Niger", to: "Grace Internationale Sahel", organization: "United Denominations", group: "UD Africa" },
    { from: "Grace Internationale Sahel - Chad", to: "Grace Internationale Sahel", organization: "United Denominations", group: "UD Africa" },
    { from: "La Belle Eglise Gabon", to: "La Belle Église", organization: "United Denominations", group: "UD Africa" },
    { from: "La Belle Église Car", to: "La Belle Église", organization: "United Denominations", group: "UD Africa" },
    { from: "Serious Christian Church Lesotho", to: "Serious Christian Church", organization: "United Denominations", group: "UD Africa" },
    { from: 'Jesus Gefunden', to: 'Jesus Gefunden', organization: 'First Love', group: 'First Love' },
    { from: 'First Love Church', to: 'First Love Church', organization: 'First Love', group: 'First Love', onlyOrganization: 'United Denominations' }] },
  // Office, 22 Nov: Poimen Church Gambia and Poimen Church Senegal-Gambia were one church twice: now "Poimen Church".
  { id: 'poimen-church-2026-11-22', renameDenominations: [
    { from: 'Poimen Church Gambia', to: 'Poimen Church', organization: 'United Denominations', group: 'UD Africa' },
    { from: 'Poimen Church Senegal-Gambia', to: 'Poimen Church', organization: 'United Denominations', group: 'UD Africa' }] },
  // Office, 22 Nov: Nacanieli Lawevuso and Nacanieli Fomilo are one pastor (same photo): he is Nacanieli Fomilo.
  { id: 'nacanieli-fomilo-one-record-2026-11-22', retire: [{ id: 'P3191', into: 'Sa28b2989' }] },
  // Office, 26 Nov: bishops have one week (not two) to confirm a waiting pastor.
  { id: 'one-week-to-confirm-2026-11-26', oneWeekDeadline: true },
  // Office, 27 Nov: rebuild the structure once so Deep Love Church International (Stanley Osei-Bonsu) is in it.
  { id: 'deep-love-in-structure-2026-11-27' },
  // Office, 29 Nov: Reverends whose sign-up had no title keep "Rev." (Noah Fomadedzi).
  { id: 'record-titles-2026-11-29', recordTitles: true },
  // Office, 30 Nov: Rev. Daniel Acheampong was on our list twice (same man, same photo):
  // under Phillippa-Marka Coker (PB21, the record he signed up on) and under Jude
  // Orraca-Tetteh (Sd52fd988, the one Bishop Jude's list names). One record: PB21.
  { id: 'daniel-acheampong-one-record-2026-11-30', retire: [{ id: 'Sd52fd988', into: 'PB21' }] },
  // Office, 2 Dec: five pastors signed up as new under a changed name; the office confirmed
  // from the photos that each is the person on our list. Their sign-up joins their record.
  // Office, 2 Dec: Bishop Sompa Osei moves to Makarios City Church. His pastors in The
  // Machaneh Church International move to Bishop Kwabena Asare Asamoa (UD Ghana Central's
  // chairman), keeping their confirmation; those in Makarios City Church stay with him.
  // Laurina N Sneh (Machaneh, under Bishop Pazzy) moves to Bishop Kwabena too.
  { id: 'sompa-makarios-2026-12-02', setFields: [{ id: 'BO21', fields: { denomination: 'Makarios City Church' } }],
    moveToBishop: { to: 'B116',
      records: ['P636', 'P3678', 'S8ddb3c77', 'P1910', 'S2e0cdab5', 'PNe7868a070eb6', 'P3742', 'S6f160c18', 'S4ebdb99a', 'P1005', 'P671', 'P2796', 'S59172d00', 'P83'],
      users: ['4f1e35ae-7865-40e0-bf15-53b96daee12d', '6a2b1757-1031-4566-8931-9312b03bfe62', '5b4857cd-b9a8-4920-9d7f-a49ff93da2ef', 'a199bb27-c067-4d9c-a962-1a5ada92de23',
        '4a926865-1a98-4b1b-bcb3-cb66d377f923', '367a684d-85cd-47f0-a621-bd2af6fafc04', '378b6ecf-657a-4dde-81ab-51846fc273b5', 'd51f5a63-e92e-43e9-a612-90358e7f0294',
        '5a0e2ef0-6c55-4bd0-85ee-22a157b7bff0', '302994ec-4e2e-4b14-961c-8d9aa5605b45', '70eec9f6-b13a-4609-80c5-3fc261ee640f', '001ea4c6-bbc1-4472-8ad0-315c532ea746'] } },
  // Office, 2 Dec (evening): one week again now emails arrive. Pastors already waiting get
  // one week from when they signed up, but never less than three days from today, and
  // never more than the two weeks they were promised.
  { id: 'back-to-one-week-2026-12-02', backToOneWeek: true },
  // Office, 7 Dec: one exception. The pastors due to be removed on 8 December get one day
  // more (the same time on 9 December). No other day changes, and nobody is emailed.
  { id: 'eighth-to-ninth-2026-12-07', oneDayMore: { day: '2026-12-08' } },
  { id: 'office-moves-keep-photo-2026-12-03', officeMovesKeepPhoto: true },
  // Office, 3 Dec: nobody shows their own upload after a move; the portrait we hold comes back
  // (and is put in the right uniform by the photo service).
  { id: 'moved-keep-our-portrait-2026-12-03', movedKeepPortrait: true },
  { id: 'name-changes-linked-2026-12-02', link: [
    { userId: 'decffd59-7e91-4c39-a341-54e0b6a1a422', referenceId: 'P3316' }, // Nora-M. Osei-Bonsu = Nora Mercy Osei-Bonsu
    { userId: 'b1f64bfb-049f-4113-9e27-371e6f791d2f', referenceId: 'P3379' }, // Godfried Osei-Boakye = Osei-Boakye Godfred
    { userId: '0c301cb2-c7c6-4f38-be71-56075593ea59', referenceId: 'P3343' }, // Offeibea Adwoa Agyei = Offeibea Adwoa Ketemefi
    { userId: '062a8e73-65e4-45d6-b373-5cab6a132b06', referenceId: 'PF715' }, // Jerry Brenya Adjei = Jerry Agyei-Brenya
    { userId: 'da72bb48-419a-4c52-9437-6df5aa07c8d7', referenceId: 'P3497' }, // Peter Akiola = Peter Asiedu
  ] },
  // Office, 26 Nov: the United Reasonable Service Church group is now also a denomination.
  // Its 21 bishops and their pastors move to it; their old church becomes their branch.
  // Joel and Sara Obuobisa stay in Pacific Islands Missionary Church; the rest of
  // Machaneh and Makarios City Church stay where they are.
  { id: 'ursc-denomination-2026-11-26', moveToDenomination: { to: 'United Reasonable Service Church', organization: 'United Denominations', group: 'Reasonable Service',
    bishops: ['B121', 'B110', 'B155', 'B94', 'B113', 'B10', 'B45', 'B19', 'BO200', 'BO201', 'B39', 'B188', 'B324', 'B148', 'B327', 'BO207', 'BO208', 'BO202', 'B152', 'B138', 'B322'],
    emptied: ['Allos Mega Church', 'Anointed People International', 'Anointed Word Chapel Int', 'Glory Life Hope Center', 'Keep My Word Chapel International', 'The Mega Church – Grace Chapel', 'The Mega Church – Nachal Cathedral', 'True Son Chapel International'] } },
  // Office, 12 Dec: the five pastors brought back from the 10 Dec backup move from Bishop
  // Kenneth Kissi Bamfo to Bishop Emmanuel Tetteh, who confirms them (Edward Boateng, Isaac
  // Affum, Godfred Gyamfi, James Ofori, Stella Adane). The other five on the office's list
  // were already under him.
  // Office, 13 Dec: every pastor registered under Episcopal Sister Adelaide Heward-Mills moves
  // to Bishop Glen Kwame Opoku, keeping their confirmation and good standing.
  // Office, 14 Dec: Pastor Kevin Ataa Nii Sowah Mensah's sign-up was linked to the record of
  // Pastor Kevin Mensah. It moves to his own record; Kevin Mensah is unclaimed again.
  { id: 'kevin-sowah-mensah-2026-12-14', relink: [{ userId: '4409e786-75bd-458c-b1d9-d1e477757aeb', from: 'P2584', to: 'P2585' }] },
  // Office, 14 Dec: Rev. Eddie Adiamah's sign-up was linked to Pastor Edward Adama Armah's record.
  // It moves to his own record with its details; Edward's own sign-up is UD, not First Love.
  // Office, 14 Dec: Qodesh moved from First Love to UD; some sign-ups and records still said First Love.
  { id: 'qodesh-to-ud-2026-12-14', moveChurches: { match: '^qodesh', from: 'First Love', to: 'United Denominations' } },
  // Office, 16 Dec: Pastor Kevin Mensah's record still had Bishop Glen Kwame Opoku and Sowah's
  // photo; it goes back to what our list holds (Bishop Phillippa-Marka Coker, his own portrait).
  // Office, 19 Dec: Bishop Isaac Koranteng and his pastors (First Love Campuses) are in Ghana; their
  // records had no country. Only a blank is filled, and their own answer when they register wins.
  // Office, 19 Dec: pastors whose photo shows the Reverend's clerical collar are Reverends
  // (First Love Center, Campuses, UK, Madagascar, Mighty Foundations, Qodesh Family Churches).
  // Office, 20 Dec: one spelling for First Love Center's main branch.
  // Office, 22 Dec: First Love Campuses is now called Frontliners (records, sign-ups, lists, pages).
  { id: 'frontliners-2026-12-22', renameChurch: { from: 'First Love Campuses', to: 'Frontliners' } },
  // Office, 26 Dec: West End City Church(es) is UD Ghana West's in every grouping. The old spelling
  // without "es" joins the church's name, and the chairman's list always holds it.
  { id: 'west-end-ud-ghana-west-2026-12-26', renameChurch: { from: 'West End City Church', to: 'West End City Churches' }, chairDenominations: { 'West End City Churches': 'UD Ghana West' } },
  { id: 'first-love-center-branch-2026-12-20', mergeBranches: { from: ['First Love Center Hq', 'First Love Centre'], to: 'First Love Center' } },
  { id: 'collar-reverends-2026-12-19', setFields: [{ id: 'P4808', fields: { title: 'Rev.' } }, { id: 'P261', fields: { title: 'Rev.' } }, { id: 'P1186', fields: { title: 'Rev.' } }, { id: 'P1286', fields: { title: 'Rev.' } }, { id: 'P2062', fields: { title: 'Rev.' } }, { id: 'P2607', fields: { title: 'Rev.' } }, { id: 'P3931', fields: { title: 'Rev.' } }, { id: 'P4523', fields: { title: 'Rev.' } }, { id: 'P4526', fields: { title: 'Rev.' } }, { id: 'P4552', fields: { title: 'Rev.' } }, { id: 'P4608', fields: { title: 'Rev.' } }, { id: 'S60d7924b', fields: { title: 'Rev.' } }, { id: 'S3cd8eae7', fields: { title: 'Rev.' } }, { id: 'P4880', fields: { title: 'Rev.' } }, { id: 'S0e52f70b', fields: { title: 'Rev.' } }] },
  { id: 'armar-to-ud-2026-12-19', setOrganization: { ids: ['B325'], organization: 'United Denominations', group: 'UD Africa', from: 'First Love' } },
  { id: 'lay-president-groups-2026-12-19', fillBlank: [{ ids: ['P2615'], fields: { orderGroup: 'UD Ghana East' } }, { ids: ['P1062'], fields: { orderGroup: 'UD Europe' } }, { ids: ['P2499'], fields: { orderGroup: 'UD North America' } }] },
  { id: 'first-love-churches-2026-12-19', firstLoveChurches: FIRST_LOVE_CHURCHES },
  { id: 'koranteng-ghana-2026-12-19', fillBlank: [{ ids: ['B219','P3224','P4666','PF79','P3645','Sc13f7b33','PNb4979e641b6a','P4669','P1018','P973','P1442','P4670','S979b52f5','P1979','P2942','S146d05cb','P4672','PNd7b2ba667567','P4289','P4674','P2928','P4675','P3618','P4676','P3852','P4677','P3142','P4678','P4680','P4681','P3962','P514','PN8d8b40b7d769','P4682','S803c02ab','P4684','P353','P4326','P3445','P4685','S5c88b065','PNc05fe50133ad','PN5e09d64649bf','PN12a4884139f0','PNcac22be23559'], fields: { country: 'Ghana' } }] },
  { id: 'kevin-mensah-record-2026-12-16', clearFields: [{ id: 'P2584', fields: ['photo', 'memberPhoto', 'bishop'] }] },
  { id: 'eddie-adiamah-2026-12-14', relink: [{ userId: 'c697ea45-593b-49f9-a6e3-dd80b988e671', from: 'P1109', to: 'P1078', useRecord: true }],
    correctSignUp: [{ userId: 'd72a1b0e-afea-4758-b7d6-41caa04f5b10', data: { organization: 'United Denominations', gender: 'male' } }] },
  { id: 'adelaide-to-glen-2026-12-13', moveToBishop: { to: 'B74', from: 'B4' } },
  { id: 'five-to-tetteh-2026-12-12', moveToBishop: { to: 'B55', users: ['93675bf9-59ce-4deb-b4ee-f26696e35f17', 'a6861c43-19b4-480d-a8a9-6f00bb53f718', '2b0f2497-a8d3-43cd-a2f5-49934b7673f4', '120e522c-f47a-489e-8bf6-dfd119a64668', '44e795f1-52b9-4389-872c-f914b794bbf2'] } },
];
const pendingFixes = (state) => OFFICE_FIXES.filter(f => !(state.officeFixes || []).includes(f.id));
export function syncRoll(state, people, version) {
  if (state.rollSync === version && state.submittedSourceSync === 'submitted-only-v1' && !pendingFixes(state).length) return null;
  state = canonicalOfficeNames(mergeCurrentReferences(state, people));
  const aligned = reconcileSubmittedState(state, people);
  state = aligned.state;
  const saved = state.catalog?.organizations?.length && state.audit.some(a => a.action === 'setCatalog' && a.actor !== 'system') ? state.catalog : null;
  const organizations = [...new Set([...ORGANIZATIONS, ...(saved?.organizations || [])])];
  const denominations = {};
  for (const o of organizations) denominations[o] = new Set([...(DENOMINATIONS[o] || []), ...((saved?.denominations || {})[o] || [])]);
  const groups = {};
  for (const [name, g] of Object.entries({ ...(saved?.groups || {}), ...GROUPS })) groups[name] = { organization: g.organization, denominations: new Set([...((saved?.groups || {})[name]?.denominations || []), ...(GROUPS[name]?.denominations || [])]) };
  // Denominations bishops added themselves (19 Nov) stay on the list.
  for (const [name, a] of Object.entries(state.catalog?.added || {})) {
    if (!denominations[a.organization]) { organizations.push(a.organization); denominations[a.organization] = new Set(); }
    denominations[a.organization].add(name);
    if (a.group && groups[a.group]) groups[a.group].denominations.add(name);
  }
  // Records the office added (extraReferences) count too (office, 27 Nov: Stanley Osei-Bonsu's church).
  for (const raw of [...people, ...(state.extraReferences || [])]) {
    // Office, 19 Dec: under the organisation the office moved it to (a record moved to UD lists its church under UD).
    const p = { ...raw, organization: state.overrides?.[raw.id]?.organization ?? raw.organization };
    if (!p.denomination || !p.organization) continue;
    if (!denominations[p.organization]) { organizations.push(p.organization); denominations[p.organization] = new Set(); }
    if (p.organization !== "FLOW" && p.organization !== "HJC") denominations[p.organization].add(p.denomination);
    if (p.group && groups[p.group]) groups[p.group].denominations.add(p.denomination);
  }
  const ids = new Set([...people, ...(state.extraReferences || [])].map((p) => p.id));
  const overrides = {};
  // A deployment changes the base roster, not the office's saved decisions.
  for (const [id, o] of Object.entries(state.overrides || {})) if (ids.has(id)) overrides[id] = { ...o };
  const next = {
    ...state,
    catalog: { organizations, denominations: Object.fromEntries(Object.entries(denominations).map(([o, d]) => [o, [...d].sort((a, b) => a.localeCompare(b))])), groups: Object.fromEntries(Object.entries(groups).map(([n, g]) => [n, { organization: g.organization, denominations: [...g.denominations].sort((a, b) => a.localeCompare(b)) }])), logos: { ...LOGOS, ...Object.fromEntries(Object.entries(state.catalog?.added || {}).filter(([, a]) => a.logo).map(([n, a]) => [n, a.logo])), ...(saved?.logos || {}) }, ...(state.catalog?.added ? { added: state.catalog.added } : {}) },
    overrides,
    hidden: (state.hidden || []).filter((id) => ids.has(id)),
    rollSync: version,
    submittedSourceSync: 'submitted-only-v1',
  };
  const fixes = pendingFixes(state);
  for (const fix of fixes) for (const id of fix.restore || []) if (next.overrides[id]?.deleted) next.overrides[id] = { ...next.overrides[id], deleted: false };
  for (const fix of fixes) for (const ref of fix.claimRequired || []) {
    const accounts = new Set((state.profiles || []).filter(p => p.referenceId === ref).map(p => p.id));
    next.rosters = (next.rosters || state.rosters || []).map(row => accounts.has(row.bishopId) && row.status === 'active' && !row.pastorId ? { ...row, claimRequired: true } : row);
  }
  if (fixes.some(f => f.blankDenominations)) {
    for (const [id, o] of Object.entries(next.overrides)) if (o && o.denomination === '') { const { denomination, ...rest } = o; next.overrides[id] = rest; }
    for (const r of next.registrations || []) if (r.data && !r.data.denomination && ORGANIZATION_DENOMINATION[r.data.organization]) r.data = { ...r.data, denomination: ORGANIZATION_DENOMINATION[r.data.organization] };
  }
  // Office, 14 Dec: a sign-up linked to the wrong record moves to the right one. The wrong
  // record gets back what our list holds (what the sign-up copied onto it comes off) and is
  // unclaimed again; the sign-up keeps its confirmation and good standing on the right record.
  // `useRecord`: their sign-up takes the details of the right record (title, church, years);
  // their contact details and date of birth stay their own. A photo edited from the wrong
  // record's portrait is dropped, so their own portrait is put in the right uniform again.
  const freshPhoto = { autoPhoto: '', autoPhotoSource: '', autoPhotoGroup: '', autoPhotoTries: 0, autoPhotoFailed: false, autoPhotoOk: false, autoPhotoNote: '', autoPhotoError: '', displayPhoto: undefined, photoByOffice: false };
  for (const fix of fixes) for (const { userId, from, to, useRecord } of fix.relink || []) {
    const rec = [...people, ...(state.extraReferences || [])].find((p) => p.id === to);
    if (!rec || !ids.has(from)) continue;
    const parts = rec.name.trim().split(/\s+/), lastName = parts.pop(), firstName = parts.join(' ');
    const details = useRecord ? Object.fromEntries(Object.entries({ title: rec.title, organization: rec.organization, denomination: rec.denomination, church: rec.branch, yearAppointed: rec.yearAppointed, yearOrdained: rec.yearOrdained, city: rec.city, country: rec.country, gender: rec.gender }).filter(([, v]) => v)) : {};
    next.profiles = (next.profiles || []).map((p) => p.id === userId ? { ...p, referenceId: to, name: rec.name } : p);
    next.registrations = (next.registrations || []).map((r) => r.userId === userId
      ? { ...r, ...(useRecord ? freshPhoto : {}), possibleRecord: '', recordFor: undefined, recordRole: undefined, recordDenomination: undefined, data: { ...r.data, ...details, referenceId: to, name: rec.name, firstName, lastName } } : r);
    next.rosters = (next.rosters || []).map((x) => x.pastorId === userId ? { ...x, referenceId: to, name: rec.name } : x);
    const o = next.overrides[from];
    if (o) {
      const kept = new Set(o._officeFields || []), copied = ['name', 'gender', 'dob', 'title', 'branch', 'yearAppointed', 'yearOrdained', 'yearConsecrated', 'city', 'country', 'denomination', 'organization', 'group', 'phone', 'email', 'photo', 'memberPhoto', 'bishop'];
      next.overrides[from] = Object.fromEntries(Object.entries(o).filter(([k]) => kept.has(k) || !copied.includes(k)));
    }
    const email = (next.registrations || []).find((r) => r.userId === userId)?.data?.email;
    if (next.contacts?.[from] && (!next.contacts[from].email || next.contacts[from].email === email)) { const { [from]: _, ...rest } = next.contacts; next.contacts = rest; }
    for (const r of next.registrations) if (r.userId === userId && r.year === next.year) syncReference(next, r);
  }
  // Office, 19 Dec: a field our list left blank is filled in, without becoming the office's.
  for (const fix of fixes) for (const { ids: list, fields } of fix.fillBlank || []) for (const id of list) {
    const rec = [...people, ...(state.extraReferences || [])].find((p) => p.id === id);
    if (!rec) continue;
    const o = next.overrides[id] || {};
    const add = Object.fromEntries(Object.entries(fields).filter(([k]) => !String(o[k] ?? rec[k] ?? '').trim()));
    if (Object.keys(add).length) next.overrides[id] = { ...o, ...add };
  }
  // Office, 19 Dec: each First Love Movement group is its own church with its own page. Everyone
  // whose church was "First Love Church" takes their group's church (a pastor his bishop's group),
  // on their record and their sign-ups, and First Love's list of churches offers the group churches.
  for (const fix of fixes) if (fix.firstLoveChurches) {
    const churchOf = fix.firstLoveChurches, old = (d) => normalName(d || '') === 'first love church';
    const list = withOrderGroups(directoryPeople(next, people), next.pageStructure || ORDER_STRUCTURE, orderChoicesOf(next));
    const records = new Map(), users = new Map();
    for (const p of list) {
      if (p.organization !== 'First Love' || !old(p.denomination)) continue;
      const to = (p.orderGroups || []).map((g) => churchOf[g]).find(Boolean);
      if (!to) continue;
      if (String(p.id).startsWith('new:')) users.set(p.id.slice(4), to); else records.set(p.id, to);
      if (p.registration?.userId) users.set(p.registration.userId, to);
    }
    for (const [id, to] of records) {
      const o = next.overrides[id] || {};
      next.overrides[id] = { ...o, denomination: to, _officeFields: [...new Set([...(o._officeFields || []), 'denomination'])] };
    }
    next.extraReferences = (next.extraReferences || []).map((x) => records.has(x.id) ? { ...x, denomination: records.get(x.id) } : x);
    // A sign-up still in progress follows its record, or its bishop's church.
    const bishopOf = new Map((next.profiles || []).filter((p) => records.has(p.referenceId)).map((p) => [p.id, records.get(p.referenceId)]));
    for (const [u, to] of users) bishopOf.set(u, to);
    next.registrations = (next.registrations || []).map((r) => {
      const d = r.data || {};
      const to = users.get(r.userId) || records.get(d.referenceId) || (d.role === 'pastor' ? bishopOf.get(d.bishopId) : '');
      return to && old(d.denomination) ? { ...r, data: { ...d, denomination: to, ...(old(d.church) ? { church: to } : {}) } } : r;
    });
    if (next.catalog?.denominations?.['First Love']) {
      const logo = next.catalog.logos?.['First Love Church'];
      next.catalog = { ...next.catalog, denominations: { ...next.catalog.denominations, 'First Love': firstLoveList(next.catalog.denominations['First Love']) },
        ...(logo ? { logos: { ...next.catalog.logos, ...Object.fromEntries(Object.values(churchOf).filter((n) => !next.catalog.logos[n]).map((n) => [n, logo])) } } : {}) };
    }
  }
  // Office, 20 Dec: branch names that mean the same place become one (records and sign-ups).
  for (const fix of fixes) if (fix.mergeBranches) {
    const { from, to } = fix.mergeBranches, old = new Set(from.map(normalName));
    const same = (b) => Boolean(b) && old.has(normalName(b));
    for (const raw of people) {
      const o = next.overrides[raw.id] || {};
      if (!same(o.branch ?? raw.branch)) continue;
      next.overrides[raw.id] = { ...o, branch: to, _officeFields: [...new Set([...(o._officeFields || []), 'branch'])] };
    }
    for (const r of next.extraReferences || []) if (same(next.overrides[r.id]?.branch ?? r.branch)) { r.branch = to; if (next.overrides[r.id]?.branch) next.overrides[r.id] = { ...next.overrides[r.id], branch: to }; }
    next.registrations = (next.registrations || []).map((r) => same(r.data?.church) ? { ...r, data: { ...r.data, church: to }, ...(r.shownData && same(r.shownData.church) ? { shownData: { ...r.shownData, church: to } } : {}) } : r);
  }
  // Office, 22 Dec: a church takes a new name; its people keep their organisation and group.
  for (const fix of fixes) if (fix.renameChurch) {
    const { from, to } = fix.renameChurch, swap = (v) => v === from ? to : v;
    for (const raw of [...people, ...(next.extraReferences || [])]) {
      const o = next.overrides[raw.id] || {};
      if ((o.denomination ?? raw.denomination) !== from) continue;
      next.overrides[raw.id] = { ...o, denomination: to, _officeFields: [...new Set([...(o._officeFields || []), 'denomination'])] };
    }
    next.extraReferences = (next.extraReferences || []).map((x) => x.denomination === from ? { ...x, denomination: to } : x);
    const fixData = (d) => d && (d.denomination === from || d.church === from) ? { ...d, denomination: swap(d.denomination), church: swap(d.church) } : d;
    next.registrations = (next.registrations || []).map((r) => ({ ...r, data: fixData(r.data), ...(r.shownData ? { shownData: fixData(r.shownData) } : {}) }));
    if (next.catalog) {
      const logos = { ...(next.catalog.logos || {}) };
      if (logos[from]) { logos[to] ||= logos[from]; delete logos[from]; }
      const list = (l) => [...new Set((l || []).map(swap))];
      next.catalog = { ...next.catalog, logos,
        denominations: Object.fromEntries(Object.entries(next.catalog.denominations || {}).map(([k, l]) => [k, list(l)])),
        groups: Object.fromEntries(Object.entries(next.catalog.groups || {}).map(([k, g]) => [k, { ...g, denominations: list(g.denominations) }])) };
    }
  }
  // Office, 26 Dec: a church is placed in a chairman's group (his Group admin list).
  for (const fix of fixes) if (fix.chairDenominations) next.chairDenominations = { ...(next.chairDenominations || {}), ...fix.chairDenominations };
  // Office, 19 Dec: a record (and its sign-ups) moves to another organisation; its church leaves
  // the old organisation's list when nobody there uses it any more (UD's Others International Church).
  for (const fix of fixes) if (fix.setOrganization) {
    const { ids: list, organization, group, from } = fix.setOrganization;
    const all = [...people, ...(next.extraReferences || [])];
    const churches = new Set();
    for (const id of list) {
      const rec = all.find((p) => p.id === id);
      if (!rec) continue;
      const o = next.overrides[id] || {};
      churches.add(o.denomination ?? rec.denomination);
      next.overrides[id] = { ...o, organization, ...(group ? { group } : {}), _officeFields: [...new Set([...(o._officeFields || []), 'organization', ...(group ? ['group'] : [])])] };
    }
    const users = new Set((next.profiles || []).filter((p) => list.includes(p.referenceId)).map((p) => p.id));
    next.registrations = (next.registrations || []).map((r) => (list.includes(r.data?.referenceId) || users.has(r.userId)) ? { ...r, data: { ...r.data, organization } } : r);
    const still = (d) => all.some((p) => !list.includes(p.id) && ((next.overrides[p.id]?.organization ?? p.organization) === from) && ((next.overrides[p.id]?.denomination ?? p.denomination) === d));
    if (next.catalog?.denominations?.[from]) next.catalog = { ...next.catalog, denominations: { ...next.catalog.denominations, [from]: next.catalog.denominations[from].filter((d) => !churches.has(d) || still(d)),
      ...(next.catalog.denominations[organization] ? { [organization]: [...new Set([...next.catalog.denominations[organization], ...churches])].sort((a, b) => a.localeCompare(b)) } : {}) } };
  }
  // Office, 16 Dec: fields on a record that go back to what our list holds, even if the office set them.
  for (const fix of fixes) for (const { id, fields } of fix.clearFields || []) {
    const o = next.overrides[id];
    if (!o) continue;
    const rest = Object.fromEntries(Object.entries(o).filter(([k]) => !fields.includes(k)));
    if (rest._officeFields) rest._officeFields = rest._officeFields.filter((k) => !fields.includes(k));
    next.overrides[id] = rest;
  }
  // Office, 14 Dec: a sign-up's details corrected by the office (Edward Adama Armah is UD, not
  // First Love); a photo edited in the wrong uniform is done again.
  for (const fix of fixes) for (const { userId, data } of fix.correctSignUp || []) {
    next.registrations = (next.registrations || []).map((r) => r.userId === userId ? { ...r, ...freshPhoto, data: { ...r.data, ...data } } : r);
    for (const r of next.registrations) if (r.userId === userId && r.year === next.year) syncReference(next, r);
  }
  // Office, 14 Dec: a church that moved organisation (Qodesh, First Love → UD): it leaves the
  // old organisation's list, and every sign-up and record in it says the new organisation.
  for (const fix of fixes) if (fix.moveChurches) {
    const { match, from, to } = fix.moveChurches, re = new RegExp(match, 'i');
    if (next.catalog?.denominations?.[from]) next.catalog = { ...next.catalog, denominations: { ...next.catalog.denominations, [from]: next.catalog.denominations[from].filter((d) => !re.test(d)) } };
    for (const [id, o] of Object.entries(next.overrides)) {
      const rec = [...people, ...(state.extraReferences || [])].find((p) => p.id === id);
      if (o?.organization === from && re.test(o.denomination || rec?.denomination || '')) next.overrides[id] = { ...o, organization: to };
    }
    next.registrations = (next.registrations || []).map((r) => r.data?.organization === from && re.test(r.data.denomination || '')
      ? { ...r, autoPhoto: '', autoPhotoSource: '', autoPhotoGroup: '', autoPhotoTries: 0, autoPhotoFailed: false, autoPhotoOk: false, autoPhotoNote: '', autoPhotoError: '', data: { ...r.data, organization: to } } : r);
  }
  for (const fix of fixes) for (const { userId, referenceId } of fix.link || []) {
    if (!ids.has(referenceId)) continue;
    next.profiles = (next.profiles || []).map(p => p.id === userId ? { ...p, referenceId } : p);
    next.registrations = (next.registrations || []).map(r => r.userId === userId ? { ...r, data: { ...r.data, referenceId } } : r);
    for (const r of next.registrations) if (r.userId === userId && r.year === next.year) syncReference(next, r);
  }
  for (const fix of fixes) for (const userId of fix.editedPhoto || [])
    next.registrations = (next.registrations || []).map(r => r.userId === userId && r.autoPhoto ? { ...r, displayPhoto: undefined, photoByOffice: false } : r);
  for (const fix of fixes) for (const id of fix.makeBishops || []) {
    if (!ids.has(id)) continue;
    const o = next.overrides[id] || {};
    next.overrides[id] = { ...o, role: 'bishop', title: 'Bishop', bishop: '', _officeFields: [...new Set([...(o._officeFields || []), 'role', 'title', 'bishop'])] };
  }
  for (const fix of fixes) for (const { id, fields } of fix.setFields || []) {
    if (!ids.has(id)) continue;
    const o = next.overrides[id] || {};
    next.overrides[id] = { ...o, ...fields, _officeFields: [...new Set([...(o._officeFields || []), ...Object.keys(fields)])] };
    // Their registration says the same, so the roll and emails agree.
    next.registrations = (next.registrations || []).map(r => r.data?.referenceId === id ? officeMovedRecord({ ...r, data: { ...r.data, ...fields } }) : r);
  }
  // Office, 3 Dec: Bishop Sompa Osei's move was the office's; his edited portrait comes back.
  if (fixes.some(f => f.movedKeepPortrait)) for (const [id, o] of Object.entries(next.overrides)) {
    if (!o?.memberPhoto) continue;
    const { memberPhoto, ...rest } = o;
    const upload = (next.registrations || []).find((r) => r.data?.referenceId === id)?.data?.photo;
    if (rest.photo && rest.photo === upload) delete rest.photo;
    next.overrides[id] = rest;
  }
  if (fixes.some(f => f.officeMovesKeepPhoto)) next.registrations = (next.registrations || []).map(r => ['BO21'].includes(r.data?.referenceId) ? officeMovedRecord({ ...r }) : r);
  if (fixes.some(f => f.flowAccra)) {
    const place = { city: FLOW_CITY, country: FLOW_COUNTRY };
    for (const p of [...people, ...(next.extraReferences || [])]) {
      const o = next.overrides[p.id] || {};
      if ((o.organization ?? p.organization) !== 'FLOW') continue;
      next.overrides[p.id] = { ...o, ...place, _officeFields: [...new Set([...(o._officeFields || []), 'city', 'country'])] };
    }
    next.registrations = (next.registrations || []).map(r => r.data?.organization === 'FLOW' ? { ...r, data: { ...r.data, ...place } } : r);
  }
  // Pastors moved to another bishop by the office (2 Dec): their records, their sign-ups and
  // the bishops' lists, so they stay confirmed under the new bishop.
  for (const fix of fixes) if (fix.moveToBishop) {
    const { to, records = [], from = '' } = fix.moveToBishop, users = [...(fix.moveToBishop.users || [])];
    const toRef = [...people, ...(next.extraReferences || [])].find((p) => p.id === to);
    if (!toRef) continue;
    const toName = next.overrides[to]?.name || toRef.name, parts = toName.trim().split(/\s+/);
    const toAccount = (next.profiles || []).find((p) => p.referenceId === to)?.id;
    const recs = new Set(records.filter((id) => ids.has(id)));
    // Office, 13 Dec: everyone registered under a bishop (by his record or his account).
    if (from) {
      const fromAccounts = new Set((next.profiles || []).filter((p) => p.referenceId === from).map((p) => p.id));
      for (const r of next.registrations || []) if (r.data?.role === 'pastor' && (r.data.bishopId === from || fromAccounts.has(r.data.bishopId))) users.push(r.userId);
      const fromName = normalName(next.overrides[from]?.name || [...people, ...(next.extraReferences || [])].find((p) => p.id === from)?.name || '');
      if (fromName) for (const p of [...people, ...(next.extraReferences || [])]) if (p.role === 'pastor' && normalName(next.overrides[p.id]?.bishop ?? p.bishop ?? '') === fromName) recs.add(p.id);
    }
    for (const id of recs) { const o = next.overrides[id] || {}; next.overrides[id] = { ...o, bishop: toName, _officeFields: [...new Set([...(o._officeFields || []), 'bishop'])] }; }
    const moved = new Set([...users, ...(next.registrations || []).filter((r) => recs.has(r.data?.referenceId)).map((r) => r.userId), ...(next.profiles || []).filter((p) => recs.has(p.referenceId)).map((p) => p.id)]);
    next.registrations = (next.registrations || []).map((r) => moved.has(r.userId) && r.data?.role === 'pastor' ? { ...r, data: { ...r.data, bishopId: to, bishopFirstName: parts.slice(0, -1).join(' '), bishopLastName: parts.at(-1), ...(r.data.bishopName ? { bishopName: toName } : {}) } } : r);
    if (toAccount) next.rosters = (next.rosters || []).map((x) => x.status === 'active' && (moved.has(x.pastorId) || recs.has(x.referenceId)) ? { ...x, bishopId: toAccount } : x);
  }
  for (const fix of fixes) for (const { id, into } of fix.retire || []) {
    if (!ids.has(id) || !ids.has(into)) continue;
    if (!next.hidden.includes(id)) next.hidden = [...next.hidden, id];
    next.profiles = (next.profiles || []).map(p => p.referenceId === id ? { ...p, referenceId: into } : p);
    next.registrations = (next.registrations || []).map(r => r.data?.referenceId === id ? { ...r, data: { ...r.data, referenceId: into } } : r);
    // A bishop's list that named the retired record names the one kept (30 Nov).
    next.rosters = (next.rosters || []).map(x => x.referenceId === id ? { ...x, referenceId: into } : x);
  }
  for (const fix of fixes) for (const id of fix.onlyBishop || []) {
    if (!ids.has(id)) continue;
    const users = new Set([...(next.profiles || []).filter(p => p.referenceId === id).map(p => p.id), ...(next.registrations || []).filter(r => r.data?.referenceId === id).map(r => r.userId)]);
    const name = normalName((people.find(p => p.id === id) || {}).name || '');
    next.registrations = (next.registrations || []).map(r => users.has(r.userId) ? { ...r, data: { ...r.data, role: 'bishop', title: r.data?.role === 'pastor' ? '' : r.data?.title, bishopId: '', bishopFirstName: '', bishopLastName: '' } } : r);
    next.profiles = (next.profiles || []).map(p => users.has(p.id) && p.role === 'pastor' ? { ...p, role: 'bishop' } : p);
    // Off every bishop's list of pastors.
    next.rosters = (next.rosters || []).filter(x => !users.has(x.pastorId) && !(name && normalName(x.name || '') === name));
  }
  // A group of bishops becomes a denomination of its own (office, 26 Nov: United Reasonable
  // Service Church): each listed bishop and every pastor under them moves to it, and the
  // church they were in becomes their branch. Their registrations say the same.
  for (const fix of fixes) if (fix.moveToDenomination) {
    const { to, organization, group, bishops } = fix.moveToDenomination;
    const all = [...people, ...(next.extraReferences || [])];
    const eff = p => ({ ...p, ...(next.overrides[p.id] || {}) });
    const ids = new Set(bishops), names = new Set(all.filter(p => ids.has(p.id)).map(p => normalName(eff(p).name)));
    const moving = all.filter(p => ids.has(p.id) || (eff(p).role !== 'bishop' && names.has(normalName(eff(p).bishop || ''))));
    const moved = new Set();
    for (const raw of moving) {
      const p = eff(raw);
      if (p.denomination === to) continue;
      const fields = { denomination: to, organization, group, ...(p.denomination ? { branch: p.denomination } : {}) };
      const o = next.overrides[raw.id] || {};
      next.overrides[raw.id] = { ...o, ...fields, _officeFields: [...new Set([...(o._officeFields || []), ...Object.keys(fields)])] };
      next.extraReferences = (next.extraReferences || []).map(x => x.id === raw.id ? { ...x, ...fields } : x);
      moved.add(raw.id);
    }
    const accounts = new Set((next.profiles || []).filter(p => ids.has(p.referenceId)).flatMap(p => [p.id, p.referenceId]));
    next.registrations = (next.registrations || []).map(r => {
      const d = r.data || {};
      if (!(moved.has(d.referenceId) || ids.has(d.referenceId) || (d.role === 'pastor' && accounts.has(d.bishopId))) || d.denomination === to) return r;
      return officeMovedRecord({ ...r, data: { ...d, denomination: to, organization, group, church: d.denomination || d.church || '' } });
    });
  }
  for (const fix of fixes) for (const { from, to, organization, group, onlyOrganization } of fix.renameDenominations || []) {
    const moved = { denomination: to, organization, group };
    for (const p of [...people, ...(next.extraReferences || [])]) {
      const o = next.overrides[p.id] || {};
      if ((o.denomination ?? p.denomination) !== from) continue;
      if (onlyOrganization && (o.organization ?? p.organization) !== onlyOrganization) continue;
      next.overrides[p.id] = { ...o, ...moved, _officeFields: [...new Set([...(o._officeFields || []), 'denomination', 'organization', 'group'])] };
    }
    next.extraReferences = (next.extraReferences || []).map(p => p.denomination === from && (!onlyOrganization || p.organization === onlyOrganization) ? { ...p, ...moved } : p);
    next.registrations = (next.registrations || []).map(r => (r.data?.denomination === from || (!r.data?.denomination && r.data?.church === from)) && (!onlyOrganization || r.data?.organization === onlyOrganization) ? { ...r, data: { ...r.data, ...moved, ...(r.data.church === from ? { church: to } : {}) } } : r);
  }
  for (const fix of fixes) if (fix.renameDenomination) {
    const { from, to, organization, group } = fix.renameDenomination;
    const moved = { denomination: to, organization, group };
    for (const p of [...people, ...(next.extraReferences || [])]) {
      const o = next.overrides[p.id] || {};
      if ((o.denomination ?? p.denomination) !== from) continue;
      next.overrides[p.id] = { ...o, ...moved, _officeFields: [...new Set([...(o._officeFields || []), 'denomination', 'organization', 'group'])] };
    }
    next.extraReferences = (next.extraReferences || []).map(p => p.denomination === from ? { ...p, ...moved } : p);
    next.registrations = (next.registrations || []).map(r => r.data?.denomination === from || (!r.data?.denomination && r.data?.church === from) ? { ...r, data: { ...r.data, ...moved, ...(r.data.church === from ? { church: to } : {}) } } : r);
  }
  for (const fix of fixes) if (fix.splitDenomination) {
    const { from, organization, group, byBishop } = fix.splitDenomination;
    const all = [...people, ...(next.extraReferences || [])];
    const eff = p => ({ ...p, ...(next.overrides[p.id] || {}) });
    const byName = new Map(Object.entries(byBishop).map(([id, to]) => [normalName(eff(all.find(p => p.id === id) || {}).name || ''), to]));
    const target = p => byBishop[p.id] || (p.role === 'pastor' ? byName.get(normalName(p.bishop || '')) : null);
    const moved = new Map();
    for (const raw of all) {
      const p = eff(raw);
      if (p.denomination !== from) continue;
      const to = target(p);
      if (!to) continue;
      const o = next.overrides[raw.id] || {};
      next.overrides[raw.id] = { ...o, denomination: to, organization, group, _officeFields: [...new Set([...(o._officeFields || []), 'denomination', 'organization', 'group'])] };
      moved.set(raw.id, to);
    }
    next.registrations = (next.registrations || []).map(r => {
      const to = moved.get(r.data?.referenceId) || ((r.data?.denomination === from || r.data?.church === from) && byName.get(normalName(`${r.data?.bishopFirstName || ''} ${r.data?.bishopLastName || ''}`)));
      return to ? { ...r, data: { ...r.data, denomination: to, organization, group, ...(r.data.church === from ? { church: to } : {}) } } : r;
    });
  }
  for (const fix of fixes) for (const rec of fix.addRecords || [])
    if (!(next.extraReferences || []).some(x => x.id === rec.id || (x.role === rec.role && normalName(x.name) === normalName(rec.name))))
      next.extraReferences = [...(next.extraReferences || []), rec];
  if (fixes.some(f => f.healLists)) {
    const rows = [...(next.rosters || [])];
    for (const r of next.registrations || []) {
      if (r.year !== next.year || r.data?.role !== 'pastor' || r.status !== 'confirmed' || r.holdMatch) continue;
      if (rows.some(x => x.year === r.year && x.pastorId === r.userId && x.status === 'active')) continue;
      const owner = bishopKeyed(next, r.data.bishopId);
      if (!owner) continue;
      rows.push({ id: crypto.randomUUID(), bishopId: owner.id, year: r.year, name: r.data.name, dob: r.data.dob, email: r.data.email, phone: r.data.phone, status: 'active', pastorId: r.userId, confirmedBy: 'system', confirmedAt: new Date().toISOString(), createdAt: new Date().toISOString() });
    }
    next.rosters = rows;
  }
  if (fixes.some(f => f.freshDeadline)) {
    const start = new Date().toISOString();
    next.registrations = (next.registrations || []).map(r => r.data?.role === 'pastor' && r.status === 'unclaimed' && !r.claimWaitFrom ? { ...r, claimWaitFrom: start } : r);
  }
  // Office, 26 Nov: one week instead of two. Pastors already waiting keep whichever comes
  // first, their old deadline or one week from today, so nobody is removed at once.
  for (const f of fixes.filter(f => f.oneDayMore)) {
    next.registrations = (next.registrations || []).map(r => {
      if (r.data?.role !== 'pastor' || r.status !== 'unclaimed' || r.testAccount || r.manual) return r;
      const from = Math.max(Date.parse(r.submittedAt || r.createdAt || '') || 0, Date.parse(r.claimWaitFrom || '') || 0);
      if (!from || new Date(from + 7 * 86400000).toISOString().slice(0, 10) !== f.oneDayMore.day) return r;
      return { ...r, claimWaitFrom: new Date(from + 86400000).toISOString() };
    });
  }
  if (fixes.some(f => f.oneWeekDeadline)) {
    const now = Date.now();
    next.registrations = (next.registrations || []).map(r => {
      if (r.data?.role !== 'pastor' || r.status !== 'unclaimed' || r.testAccount) return r;
      const old = Math.max(Date.parse(r.submittedAt || r.createdAt || '') || 0, Date.parse(r.claimWaitFrom || '') || 0);
      if (!old) return r;
      return { ...r, claimWaitFrom: new Date(Math.min(old + 7 * 86400000, now)).toISOString() };
    });
  }
  // Office, 29 Nov: sign-ups that came without a title take their record's (Rev., Lady
  // Rev.), and an automatic edit made in the pastor's uniform comes off, so the
  // portrait we hold shows again; the photo is then checked afresh in the right uniform.
  if (fixes.some(f => f.recordTitles)) {
    const recs = new Map([...people, ...(next.extraReferences || [])].map(p => [p.id, { ...p, ...(next.overrides[p.id] || {}) }]));
    next.registrations = (next.registrations || []).map(r => {
      const title = r.data?.title || recordTitle(recs.get(r.data?.referenceId), r.data);
      if (r.data?.role !== 'pastor' || !/rev/i.test(title || '')) return r;
      const out = { ...r, data: { ...r.data, title } };
      if (String(r.autoPhotoGroup || '').startsWith('pastor-'))
        Object.assign(out, { autoPhoto: '', autoPhotoSource: '', autoPhotoGroup: '', autoPhotoTries: 0, autoPhotoOk: false, autoPhotoFailed: false, autoPhotoNote: '', autoPhotoError: '' });
      return out;
    });
  }
  if (fixes.some(f => f.backToOneWeek)) {
    const now = Date.now(), DAY = 86400000;
    next.registrations = (next.registrations || []).map(r => {
      if (r.data?.role !== 'pastor' || r.status !== 'unclaimed' || r.testAccount || r.manual) return r;
      const from = Math.max(Date.parse(r.submittedAt || r.createdAt || '') || 0, Date.parse(r.claimWaitFrom || '') || 0);
      if (!from) return r;
      const deadline = Math.min(from + 14 * DAY, Math.max(from + 7 * DAY, now + 3 * DAY));
      return deadline === from + 7 * DAY ? r : { ...r, claimWaitFrom: new Date(deadline - 7 * DAY).toISOString() };
    });
  }
  if (fixes.some(f => f.memberPhotos)) for (const r of state.registrations || []) {
    const id = r.data?.referenceId || state.profiles?.find(p => p.id === r.userId)?.referenceId;
    const o = id && next.overrides[id];
    if (o?.photo && r.data?.photo && o.photo === r.data.photo && String(o.photo).startsWith(`${r.userId}/`)) { const { photo, ...rest } = o; next.overrides[id] = rest; }
  }
  // Office, 22 Nov: a church name joined into another stops being offered once nobody carries it.
  {
    const old = new Set([...OFFICE_FIXES.flatMap(f => [...(f.renameDenominations || []), ...(f.renameDenomination ? [f.renameDenomination] : [])]).filter(r => r.from !== r.to).map(r => r.from), ...OFFICE_FIXES.flatMap(f => f.moveToDenomination?.emptied || [])]);
    const used = new Set([...people, ...(next.extraReferences || [])].map(p => (next.overrides[p.id] || {}).denomination ?? p.denomination));
    for (const r of next.registrations || []) used.add(r.data?.denomination);
    const keep = d => !old.has(d) || used.has(d);
    next.catalog.denominations = Object.fromEntries(Object.entries(next.catalog.denominations).map(([o, d]) => [o, d.filter(keep)]));
    next.catalog.groups = Object.fromEntries(Object.entries(next.catalog.groups).map(([n, g]) => [n, { ...g, denominations: g.denominations.filter(keep) }]));
  }
  if (fixes.length) next.officeFixes = [...(state.officeFixes || []), ...fixes.map(f => f.id)];
  const dropped = Object.keys(state.overrides || {}).length - Object.keys(overrides).length;
  if (fixes.length) state.audit = [...state.audit, { id: crypto.randomUUID(), actor: "system", at: new Date().toISOString(), action: "restoreReference", detail: { fixes: fixes.map(f => f.id), restored: fixes.flatMap(f => f.restore || []) } }];
  next.audit = [...state.audit, { id: crypto.randomUUID(), actor: "system", at: new Date().toISOString(), action: "rollSync", detail: { version, corrections: dropped, sourceCleanup: aligned.summary, denominations: Object.values(next.catalog.denominations).reduce((n, d) => n + d.length, 0) } }];
  return next;
}
export const catalogOf = (state) => {
  if (!state?.catalog?.organizations?.length) return { organizations: ORGANIZATIONS, denominations: DENOMINATIONS, groups: GROUPS, logos: LOGOS };
  // The office's saved groups are the truth; nothing is added or repaired behind their back.
  return { ...state.catalog, groups: state.catalog.groups || GROUPS, logos: state.catalog.logos || LOGOS };
};
const denominationKey = (value) => normalName(value).replace(/^the /, "");
// Does the person's denomination still exist in the office's lists for their
// organization? People whose denomination was removed read as "No denomination".
export function denominationListed(catalog, person) {
  const lists = catalog?.denominations || {};
  const org = person?.organization || "";
  // An organization without a denomination list (FLOW, HJC) has nothing to check.
  if (org && lists[org] && lists[org].length === 0) return true;
  const want = denominationKey(person?.denomination || "");
  if (!want) return false;
  const groups = Object.entries(catalog?.groups || {}).filter(([, g]) => !org || !g.organization || g.organization === org);
  const pool = [
    ...(org && lists[org] ? lists[org] : Object.values(lists).flat()),
    ...groups.flatMap(([name, g]) => [name, ...(g.denominations || [])]), // group entries and group names (Eschatos) count
  ];
  return pool.some((d) => { const k = denominationKey(d); return k && (k === want || want.startsWith(k) || k.startsWith(want)); });
}
export const NO_DENOMINATION = "__none__";
// The logo for a denomination: the office's saved one, else the one carried by the old records.
export function logoFor(catalog, denomination) {
  const want = denominationKey(denomination || "");
  if (!want) return "";
  for (const [name, path] of Object.entries(catalog?.logos || {})) if (path && denominationKey(name) === want) return path;
  return "";
}
export function groupOf(catalog, person) {
  if (person?.group) return person.group;
  const want = denominationKey(person?.denomination || "");
  if (!want) return "";
  const groups = Object.entries(catalog?.groups || {}).filter(([, g]) => !(g.organization && person.organization && g.organization !== person.organization));
  // An exact name anywhere wins before any prefix match: "The Mega Church – Grace Chapel" is its own denomination, not The Mega Church.
  for (const [name, g] of groups) if (denominationKey(name) === want || (g.denominations || []).some((d) => denominationKey(d) === want)) return name;
  for (const [name, g] of groups) if ((g.denominations || []).some((d) => { const k = denominationKey(d); return k && (want.startsWith(k + " ") || k.startsWith(want + " ")); })) return name;
  return "";
}
// The office's structure (organizations → groups → denominations, kept in the Denominations
// tab) is the authority. Records that contradict it are listed for the office in red:
//  - a pastor whose denomination sits in a different group from their bishop's;
//  - a bishop whose record carries a group other than the one the structure gives their denomination;
//  - a denomination that is not in the structure at all.
// Office, 2 Dec: the same checks, for the member themselves while they sign up and on their
// account, so they can put it right: a church that is not on the list, a church in a
// different group from their bishop's, or a country different from their bishop's.
// bishop: the record of the bishop they chose (name, denomination, organization, group, country).
export function memberWarnings(catalog, d, bishop = null) {
  const out = [];
  if (!d) return out;
  if (d.denomination && d.organization && !denominationListed(catalog, d))
    out.push(`Your church, “${d.denomination}”, is not on our list. Please choose it from the list; if it is missing, contact the office.`);
  if (d.role === "pastor" && bishop?.name) {
    const mine = groupOf(catalog, { ...d, group: "" }), theirs = groupOf(catalog, { ...bishop, group: "" }) || bishop.group;
    if (d.denomination && mine && theirs && mine !== theirs)
      out.push(`Your church, ${d.denomination}, is in ${mine}, but ${bishop.name} is in ${theirs}. Please check that you chose the right church and the right bishop.`);
    if (d.country && bishop.country && normalName(d.country) !== normalName(bishop.country))
      out.push(`You are in ${d.country}, but ${bishop.name} is in ${bishop.country}. If that is right, you can carry on; if not, please check your country or your bishop.`);
  }
  return out;
}
export function structureConflicts(catalog, people) {
  const bishops = new Map(people.filter((p) => p.role === "bishop").map((b) => [normalName(b.name), b]));
  const out = [];
  for (const p of people) {
    const group = groupOf(catalog, { ...p, group: "" }); // what the structure says, ignoring the record's own group
    if (p.denomination && !denominationListed(catalog, p))
      out.push({ id: p.id, name: p.name, role: p.role, kind: "unknown-denomination", structure: "not in the structure", record: `${p.denomination}${p.organization ? ` (${p.organization})` : ""}`, message: `The denomination “${p.denomination}” is not in the structure.` });
    else if (p.role === "bishop" && p.group && group && p.group !== group)
      out.push({ id: p.id, name: p.name, role: p.role, kind: "bishop-group", structure: `${p.denomination} is under ${group}`, record: `group ${p.group}`, message: `The record places this bishop in ${p.group}, but the structure puts ${p.denomination} under ${group}.` });
    if (p.role === "pastor" && p.bishop) {
      const b = bishops.get(normalName(p.bishop));
      if (!b) continue;
      const pastorGroup = group || p.group, bishopGroup = groupOf(catalog, { ...b, group: "" }) || b.group;
      if (pastorGroup && bishopGroup && pastorGroup !== bishopGroup)
        out.push({ id: p.id, name: p.name, role: p.role, kind: "pastor-bishop-group", structure: `${p.denomination || "their denomination"} is under ${pastorGroup}`, record: `under Bishop ${b.name} (${bishopGroup})`, message: `This pastor's denomination belongs to ${pastorGroup}, but they are placed under Bishop ${b.name}, who is in ${bishopGroup}.` });
    }
  }
  return out;
}
// Office, 16 Nov 2026: pastors pay $20. A fee saved in the office's Settings
// before then at the old amounts ($100 / $25) gives way to the new default; any
// other amount the office saves is used as it stands.
const SUPERSEDED_FEES = [{ bishop: 100, pastor: 25 }];
export const feesOf = (state) => state?.fees?.bishop && !SUPERSEDED_FEES.some(f => f.bishop === state.fees.bishop && f.pastor === state.fees.pastor) ? state.fees : AMOUNTS;
// Fields of an old roster record the office may correct.
export const ORGANIZATION_DENOMINATION = { FLOW: 'FLOW', HJC: 'Healing Jesus Campaign' };
export const REFERENCE_FIELDS = ["name", "role", "title", "gender", "dob", "organization", "denomination", "group", "city", "country", "bishop", "branch", "yearAppointed", "yearOrdained", "yearConsecrated", "photo", "phone", "email"];
// Contact details and birth dates stay in the office: public and member views
// receive corrections without these private fields.
const CONTACT_FIELDS = ["phone", "email", "dob", "dobKeys"];
const scrubContacts = (o) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => !CONTACT_FIELDS.includes(k) && k !== '_officeFields'));
// The pastors under a bishop: those whose record names this bishop exactly, plus those whose
// bishop text is an alike spelling that matches no bishop on the list (so two bishops with
// similar names never share one pastor).
export function pastorsOf(bishop, people) {
  const listed = new Set(people.filter((p) => p.role === "bishop").map((b) => normalName(b.name)));
  const want = normalName(bishop.name);
  return people.filter((q) => q.role === "pastor" && q.bishop && (normalName(q.bishop) === want || (!listed.has(normalName(q.bishop)) && namesAlike(q.bishop, bishop.name))));
}
// The same matching for every bishop at once: one pass over the pastors instead of
// one scan of everyone per bishop (281 × 5,000 fuzzy comparisons on every click).
export function pastorsByBishop(people) {
  const bishops = people.filter((p) => p.role === "bishop");
  const byName = new Map();
  for (const b of bishops) byName.set(normalName(b.name), [...(byName.get(normalName(b.name)) || []), b]);
  const out = new Map(bishops.map((b) => [b.id, []]));
  for (const q of people) {
    if (q.role !== "pastor" || !q.bishop) continue;
    const exact = byName.get(normalName(q.bishop));
    if (exact) { for (const b of exact) out.get(b.id).push(q); continue; }
    for (const b of bishops) if (namesAlike(q.bishop, b.name)) out.get(b.id).push(q);
  }
  return out;
}
// Denominations are always written in capitals on the site.
export const caps = (s) => String(s || "").toUpperCase();
// Surname first for ordering: the last word of the name (hyphenated names stay whole).
export const placeOf = p => {
  const city = String(p?.city || '').trim(), country = String(p?.country || '').trim();
  const supplied = [city, country].filter(Boolean).join(', ');
  return supplied || (p?.branch ? `Branch · ${p.branch}` : p?.oversightArea ? `Oversight · ${p.oversightArea}` : '');
};
// The public directory lists everyone from the original data, but a photograph
// appears only once the person is on this year's roll (registered, paid and
// confirmed). Everyone else is shown as a dark silhouette. People on the roll
// who were not in the original data are added with their photo.
export function withStanding(references, roll) {
  const ids = new Set(references.map(p => p.id));
  roll = (roll || []).filter(r => !r.referenceId || ids.has(r.referenceId));
  const onRoll = new Map((roll || []).filter((r) => r.referenceId).map((r) => [r.referenceId, r]));
  const seen = new Set();
  const out = references.map((p) => {
    const r = onRoll.get(p.id);
    if (r) seen.add(r.id);
    return r ? { ...p, standing: true, photo: r.photo || "", image: r.photo ? "" : r.image || p.image || "", ...(r.pastors ? { pastors: r.pastors } : {}) } : { ...p, standing: false, photo: "", image: "" };
  });
  for (const r of roll) if (!seen.has(r.id) && !(r.referenceId && onRoll.has(r.referenceId))) out.push({ ...r, standing: true });
  return out;
}
// Office, 19 Nov: everyone in good standing for the year (record ids and account ids).
export const goodStandingIds = (state, people) => new Set(publicRoll(state, people).flatMap((r) => [r.id, r.referenceId]).filter(Boolean));
export const deadlineOf = (state) => ({ applied: Boolean(state?.deadline?.applied), at: String(state?.deadline?.at || ""), by: String(state?.deadline?.by || ""), date: String(state?.deadline?.date || ""),
  // The registration year the deadline was applied for; after "Put back", only those in good
  // standing in that year (or this year) are on the public pages (office, 11 Dec).
  year: Number(state?.deadline?.year) || 0, keep: Number(state?.deadline?.keep) || 0,
  // Office, 11 Dec: a deadline for one group (UD Ghana Central) or one denomination at a time.
  ...groupDeadlines(state) });
// Office, 12 Dec: a group's deadline can be given a date. It applies by itself at the end of
// that day (midnight GMT); until then Admin shows it as a reminder.
export const deadlineDue = (date, now = Date.now()) => /^\d{4}-\d{2}-\d{2}$/.test(date || "") && now >= Date.parse(`${date}T00:00:00Z`) + 86400000;
function groupDeadlines(state) {
  const valid = (g) => g && ["group", "denomination"].includes(g.kind) && g.name;
  const same = (a, b) => a.kind === b.kind && normalName(a.name) === normalName(b.name);
  const groups = (Array.isArray(state?.deadline?.groups) ? state.deadline.groups : []).filter(valid);
  const planned = (Array.isArray(state?.deadline?.scheduled) ? state.deadline.scheduled : []).filter((g) => valid(g) && g.date);
  const due = planned.filter((g) => deadlineDue(g.date) && !groups.some((x) => same(x, g)));
  return {
    groups: [...groups, ...due.map((g) => ({ kind: g.kind, name: g.name, date: g.date, at: new Date(Date.parse(`${g.date}T00:00:00Z`) + 86400000).toISOString(), by: g.by || "" }))],
    scheduled: planned.filter((g) => !deadlineDue(g.date) && !groups.some((x) => same(x, g))),
  };
}
// Who is in a group (as Admin's group filter has it: a bishop by his Order groups, a pastor
// by his bishop's) or in a denomination.
export function deadlineMembers(state, people, target) {
  // Office, 12 Dec: the same people Admin's Directory shows for the group (their latest
  // registration decides their bishop and group), so the counts match.
  const all = withOrderGroups(directoryPeople(state, people), state.pageStructure || ORDER_STRUCTURE, state.orderChoices || orderChoicesOf(state));
  const key = (v) => normalName(v).replace(/^the /, "");
  const name = key(target.name);
  return new Set(all.filter((p) => target.kind === "denomination" ? key(p.denomination) === name : key(p.group) === name || (p.orderGroups || []).some((g) => key(g) === name)).map((p) => p.id));
}
// Office, 19 Dec: groups made by bishops who ticked "my church in a new country", so the
// office can give them a deadline like any other group.
export function newBranchNames(state, people) {
  const choices = state.orderChoices || orderChoicesOf(state);
  if (!Object.values(choices).some((c) => c?.some((x) => x.slug === NEW_BRANCH))) return [];
  const structure = state.pageStructure || ORDER_STRUCTURE;
  const ids = new Set(Object.entries(choices).filter(([, c]) => c?.some((x) => x.slug === NEW_BRANCH)).map(([id]) => id));
  const listed = new Set(firstLoveGroups(structure).map((x) => x.name));
  const out = new Set();
  for (const p of directoryPeople(state, people)) if (ids.has(p.referenceId || p.id) || ids.has(p.id)) { const n = branchOf(structure, p); if (n && !listed.has(n)) out.add(n); }
  return [...out].sort();
}
// Office, 12 Dec: how many in a group stay and how many come off, as Admin counts them.
// Office, 12 Dec: who counts as in good standing for a deadline: confirmed and paid. Someone whose
// change is waiting its 30 minutes, or whose bishop has no account yet, is not taken off.
const sid = (id) => id.startsWith('new:') ? `u:${id.slice(4)}` : id;
export function deadlineGoodIds(state, people) {
  const ok = goodStandingIds(state, people);
  for (const p of directoryPeople(state, people)) if (p.registration && inGoodStanding(p.registration) && !p.registration.hidden) ok.add(sid(p.id));
  return ok;
}
const notYet = (r) => !r ? 'not registered' : r.status === 'draft' ? 'started, not finished'
  : r.blocked || r.blockHold ? 'held for a check' : r.status !== 'confirmed' ? (r.data?.role === 'pastor' ? 'waiting for their bishop' : 'waiting for approval')
  : !paymentConfirmed(r) ? 'payment not confirmed' : 'not in good standing';
export function deadlineCounts(state, people, target) {
  const ok = deadlineGoodIds(state, people);
  const byId = new Map(withOrderGroups(directoryPeople(state, people), state.pageStructure || ORDER_STRUCTURE, state.orderChoices || orderChoicesOf(state)).map((p) => [p.id, p]));
  const m = [...deadlineMembers(state, people, target)];
  const off = m.filter((id) => !ok.has(sid(id))).map((id) => byId.get(id)).filter(Boolean)
    .map((p) => ({ id: p.id, name: p.name, role: p.role, why: notYet(p.registration) }));
  return { kept: m.length - off.length, removed: off.length, off };
}
// Who the deadline takes off the public pages: everyone on our lists not in good standing
// (only those in the groups or denominations whose deadline has been applied).
export function deadlineHidden(state, people) {
  const d = deadlineOf(state);
  if (!people || (!d.applied && !d.keep && !d.groups.length)) return [];
  const ok = deadlineGoodIds(state, people);
  const ids = [...people, ...(state.extraReferences || [])].map((p) => p.id).filter((id) => id && !ok.has(id));
  if (d.applied) return ids;
  if (d.keep) {
    // Put back: only those in good standing in the deadline's year come back. Everyone
    // else stays in the office records, off the public pages, until they register again.
    const kept = d.keep === state.year ? ok : new Set(publicRoll(state, people, d.keep).flatMap((r) => [r.id, r.referenceId]).filter(Boolean));
    return ids.filter((id) => !kept.has(id));
  }
  const inside = new Set(d.groups.flatMap((g) => [...deadlineMembers(state, people, g)]));
  return ids.filter((id) => inside.has(id));
}
// Office, 29 Nov: people the office deleted or hid are for the office alone. Public
// data carries only their id (so a page built earlier still drops them), never
// their name or details; the published list of records leaves them out.
export const officeRemoved = (state) => new Set([...(state?.hidden || []),
  ...Object.entries(state?.overrides || {}).filter(([, v]) => v?.deleted).map(([k]) => k)]);
export const publicOverlay = (state, people) => {
  const removed = officeRemoved(state);
  return {
  year: state.year,
  signup: signupOf(state),
  catalog: catalogOf(state),
  hidden: [...new Set([...(state.hidden || []), ...deadlineHidden(state, people)])],
  deadline: deadlineOf(state),
  overrides: Object.fromEntries(Object.entries(state.overrides || {}).map(([k, v]) => [k, removed.has(k) ? { deleted: true } : scrubContacts(v)])),
  extraReferences: (state.extraReferences || []).filter((p) => !removed.has(p.id)).map(scrubContacts),
  // The office's edits to the Order of Bishops / Councils structure and the
  // pastors' boxes (admin › Bishops and pastors pages); null keeps the published ones.
  pageStructure: state.pageStructure || null,
  pastorBoxes: state.pastorBoxes || null,
  // Bishops' own choice of groups (19 Nov), once their change is public.
  orderChoices: orderChoicesOf(state),
  };
};
export function orderChoicesOf(state) {
  const approved = new Set((state.profiles || []).filter((p) => p.role === "bishop" && p.bishopApproved).map((p) => p.id));
  const refOf = new Map((state.profiles || []).map((p) => [p.id, p.referenceId]));
  const out = {};
  // Their latest year's choice: a choice carries into the next year until they register again (22 Nov).
  for (const r of [...(state.registrations || [])].sort((a, b) => a.year - b.year)) {
    if (r.year > state.year || r.status === "draft" || !approved.has(r.userId)) continue;
    const d = publicData(r);
    if (d?.role !== "bishop" || !Array.isArray(d.orderGroups)) continue;
    out[d.referenceId || refOf.get(r.userId) || `u:${r.userId}`] = d.orderGroups;
  }
  return out;
}
// A member's own details flow back onto their original-data record, so the
// office always sees the current number, city and denomination.
const referenceField = k => ['firstName', 'lastName'].includes(k) ? 'name' : k === 'church' ? 'branch' : k;
function registrationDetails(state, data, id = data?.referenceId) {
  const corrections = state.overrides?.[id] || {};
  const details = { ...data, ...Object.fromEntries(REFERENCE_FIELDS.filter(k => k !== 'photo' && corrections[k] !== undefined).map(k => [k, corrections[k]])) };
  if (details.name !== undefined) details.name = canonicalPersonName(id, details.name);
  if (details.bishop !== undefined) details.bishop = canonicalBishopName(details.bishop);
  return details;
}
function officeFields(state, id) {
  const fields = new Set(state.overrides?.[id]?._officeFields || []);
  // Existing corrections made before field ownership was stored remain authoritative.
  for (const a of state.audit || []) {
    if (a.action === 'editReference' && a.target === id)
      for (const k of Object.keys(a.detail || {})) if (REFERENCE_FIELDS.includes(k)) fields.add(k);
    if (a.action === 'officeEdit' && state.profiles.some(p => p.id === a.target && p.referenceId === id))
      for (const k of Object.keys(a.detail || {})) if (REFERENCE_FIELDS.includes(referenceField(k))) fields.add(referenceField(k));
  }
  return fields;
}
// A previous reference ID is not a second person. Reconnect only an exact,
// unique name/role/country match in the current submitted roster. Never fuzzy
// match namesakes or turn an unlisted legacy record into a new registration.
export function reconcileSubmittedState(source, people) {
  const state = structuredClone(source);
  const summary = { relinked: [], removedProfiles: 0, removedRegistrations: 0, removedRosterRows: 0, removedOverrides: 0, removedOverrideFields: 0 };
  const byId = new Map([...people, ...(state.extraReferences || [])].map(p => [p.id, p]));
  const exact = p => {
    const matches = people.filter(q => q.role === p.role && normalName(q.name) === normalName(p.name) &&
      (!q.country || !p.country || normalName(q.country) === normalName(p.country)) &&
      (!p.dob || !q.dobKeys?.length || q.dobKeys.includes(`${Number(String(p.dob).slice(8, 10))}-${Number(String(p.dob).slice(5, 7))}-${String(p.dob).slice(2, 4)}`)));
    return matches.length === 1 ? matches[0] : null;
  };
  const links = new Map();
  for (const r of state.registrations) if (r.data.referenceId && !byId.has(r.data.referenceId)) {
    const match = exact(r.data);
    if (match) links.set(r.data.referenceId, match.id);
  }
  for (const p of state.profiles) if (p.referenceId && !byId.has(p.referenceId) && !links.has(p.referenceId)) {
    const registration = state.registrations.find(r => r.userId === p.id && r.data.referenceId === p.referenceId);
    const match = exact(registration?.data || p);
    if (match) links.set(p.referenceId, match.id);
  }
  for (const [from, to] of links) {
    summary.relinked.push({ from, to });
    // Move the ownership evidence with the account, then discard old keys.
    const old = state.overrides?.[from];
    if (old) {
      const owned = officeFields(state, from);
      const kept = Object.fromEntries(Object.entries(old).filter(([k]) => owned.has(k) || ['photo', 'deleted'].includes(k)));
      state.overrides[to] = { ...kept, ...state.overrides[to], _officeFields: [...new Set([...owned, ...(state.overrides[to]?._officeFields || [])])] };
      delete state.overrides[from];
    }
  }
  for (const p of state.profiles) if (links.has(p.referenceId)) p.referenceId = links.get(p.referenceId);
  for (const r of state.registrations) if (links.has(r.data.referenceId)) r.data.referenceId = links.get(r.data.referenceId);
  const orphanAccounts = new Set(state.profiles.filter(p => p.referenceId && !byId.has(p.referenceId)).map(p => p.id));
  for (const r of state.registrations) if (r.data.referenceId && !byId.has(r.data.referenceId)) orphanAccounts.add(r.userId);
  const beforeProfiles = state.profiles.length, beforeRegistrations = state.registrations.length;
  state.profiles = state.profiles.filter(p => !orphanAccounts.has(p.id));
  state.registrations = state.registrations.filter(r => !orphanAccounts.has(r.userId));
  summary.removedProfiles = beforeProfiles - state.profiles.length;
  summary.removedRegistrations = beforeRegistrations - state.registrations.length;
  const preserved = id => {
    const fields = officeFields(state, id);
    // Actual member edits are also evidence; automatically copied fields have
    // neither this history nor office ownership.
    const accounts = new Set(state.profiles.filter(p => p.referenceId === id).map(p => p.id));
    for (const r of state.registrations) if (r.data.referenceId === id) accounts.add(r.userId);
    for (const a of state.audit || []) if (a.action === 'update' && accounts.has(a.target))
      for (const k of Object.keys(a.detail || {})) if (REFERENCE_FIELDS.includes(referenceField(k))) fields.add(referenceField(k));
    return fields;
  };
  const overrides = {};
  for (const [id, fields] of Object.entries(state.overrides || {})) {
    if (!byId.has(id)) { summary.removedOverrides++; continue; }
    const owned = preserved(id);
    const kept = Object.fromEntries(Object.entries(fields).filter(([k]) => owned.has(k) || ['photo', 'deleted', '_officeFields'].includes(k)));
    summary.removedOverrideFields += Object.keys(fields).length - Object.keys(kept).length;
    if (Object.keys(kept).length) overrides[id] = kept;
  }
  state.overrides = overrides;
  const effective = new Map(overlayReferences([...byId.values()], { ...state, hidden: [] }).map(p => [p.id, p]));
  for (const r of state.registrations) {
    const p = effective.get(r.data.referenceId);
    if (!p) continue;
    const owned = preserved(p.id);
    for (const k of REFERENCE_FIELDS) if (k !== 'photo' && k !== 'dob' && p[k] !== undefined && (!owned.has(k) || state.overrides[p.id]?.[k] !== undefined))
      r.data[k === 'branch' ? 'church' : k] = p[k];
    if (r.data.name && [r.data.firstName, r.data.lastName].filter(Boolean).join(' ') !== r.data.name) {
      const words = r.data.name.split(/\s+/);
      r.data.firstName = words.slice(0, -1).join(' '); r.data.lastName = words.at(-1);
    }
    if (p.role === 'pastor' && !owned.has('bishop')) {
      const bishop = [...effective.values()].find(b => b.role === 'bishop' && normalName(b.name) === normalName(p.bishop));
      if (bishop) {
        r.data.bishopId = bishop.id; r.data.bishopName = bishop.name;
        const words = bishop.name.split(/\s+/);
        r.data.bishopFirstName = words.slice(0, -1).join(' '); r.data.bishopLastName = words.at(-1);
      }
    }
  }
  for (const p of state.profiles) {
    const ref = effective.get(p.referenceId);
    if (ref) for (const k of ['name', 'role', 'organization']) p[k] = ref[k];
  }
  const beforeRows = state.rosters.length;
  state.rosters = state.rosters.filter(row => {
    if (orphanAccounts.has(row.bishopId) || orphanAccounts.has(row.pastorId)) return false;
    if (links.has(row.referenceId)) row.referenceId = links.get(row.referenceId);
    const bishop = state.profiles.find(p => p.id === row.bishopId);
    const listedBishop = effective.get(bishop?.referenceId);
    const candidates = [...effective.values()].filter(p => p.role === 'pastor' &&
      (!listedBishop || normalName(p.bishop) === normalName(listedBishop.name)) && normalName(p.name) === normalName(row.name));
    const ref = effective.get(row.referenceId) || (candidates.length === 1 ? candidates[0] : null);
    if (row.referenceId && !ref) return false;
    if (listedBishop && (!ref || ref.role !== 'pastor' || normalName(ref.bishop) !== normalName(listedBishop.name))) return false;
    if (ref) { row.referenceId = ref.id; row.name = ref.name; }
    return true;
  });
  summary.removedRosterRows = beforeRows - state.rosters.length;
  state.photoReviews = Object.fromEntries(Object.entries(state.photoReviews || {}).filter(([id]) => byId.has(id)));
  return { state, summary };
}
// Office, 19 Nov: what a member saved went public 30 minutes later. Office, 22 Nov:
// a new registration goes live the moment it is confirmed; a confirmed member's
// later updates go live 5 minutes after they save (checked every minute). Nothing
// a member sends reaches the public pages before they are confirmed.
export const CHANGE_DELAY_MS = 5 * 60 * 1000;
let changeDelay = CHANGE_DELAY_MS;
export const setChangeDelay = (ms) => { changeDelay = ms; }; // tests of older behaviour use 0
export const changePending = (r, now = Date.now()) => Boolean(r?.publicAt) && Date.parse(r.publicAt) > now;
export const publicData = (r, now = Date.now()) => changePending(r, now) ? r.shownData : r.data;
// Office, 19 Dec: a bishop who changed his name: his pastors' records name him afresh.
function followRename(state, r, references) {
  if (!r.renameFrom) return;
  renameOverseer(state, references, r.renameFrom, r.data.name);
  delete r.renameFrom;
}
function holdForPublic(state, r, previous, changed, now, references = []) {
  if (!changeDelay && r.status === "confirmed") { syncReference(state, r, { changed }); addOwnDenomination(state, r); followRename(state, r, references); return; }
  if (!r.publicAt) r.shownData = previous ? structuredClone(previous) : null;
  r.publicAt = new Date(Date.parse(now) + changeDelay).toISOString();
  r.pendingSync = changed === null || r.pendingSync === 'all' ? 'all' : [...new Set([...(r.pendingSync || []), ...changed])];
}
// Changes whose 30 minutes are up go onto the record (and a new denomination
// onto the list). Returns how many registrations were brought up to date.
export function applyDueChanges(state, now = Date.now(), references = []) {
  let n = 0;
  for (const r of state.registrations || []) {
    if (!r.publicAt || Date.parse(r.publicAt) > now) continue;
    // Office, 22 Nov: nothing a member sends reaches the public pages until they are
    // confirmed (by their bishop, or the office for a bishop); it waits until then.
    if (r.status !== "confirmed") continue;
    syncReference(state, r, { changed: r.pendingSync === 'all' || !r.pendingSync ? null : r.pendingSync });
    addOwnDenomination(state, r);
    followRename(state, r, references);
    delete r.publicAt; delete r.shownData; delete r.pendingSync;
    n++;
  }
  return n;
}
// Office, 21 Nov: a new sign-up goes live the moment they are confirmed (by their
// bishop, or by the office for a bishop), on the website and for the dashboards,
// without waiting out the 30 minutes. Only a first registration that was never
// public is released; later edits by members keep their 30 minutes.
function releaseConfirmedSignups(state) {
  for (const r of state.registrations || []) {
    if (r.status !== "confirmed" || !r.publicAt || (r.shownData && Date.parse(r.publicAt) > Date.now())) continue;
    syncReference(state, r, { changed: r.pendingSync === 'all' || !r.pendingSync ? null : r.pendingSync });
    addOwnDenomination(state, r);
    delete r.publicAt; delete r.shownData; delete r.pendingSync;
  }
}
// A bishop's new denomination (19 Nov) joins the list, its group and its logo once it is live.
function addOwnDenomination(state, r) {
  const d = r.data || {};
  const name = String(d.newDenomination || '').trim();
  if (d.role !== 'bishop' || !name || d.denomination !== name || !d.organization) return;
  const cat = structuredClone(catalogOf(state));
  cat.denominations[d.organization] = [...new Set([...(cat.denominations[d.organization] || []), name])].sort((a, b) => a.localeCompare(b));
  if (d.newDenominationGroup && cat.groups?.[d.newDenominationGroup]) cat.groups[d.newDenominationGroup].denominations = [...new Set([...cat.groups[d.newDenominationGroup].denominations, name])].sort((a, b) => a.localeCompare(b));
  if (d.newDenominationLogo) cat.logos = { ...(cat.logos || {}), [name]: d.newDenominationLogo };
  cat.added = { ...(cat.added || {}), [name]: { organization: d.organization, group: d.newDenominationGroup || '', logo: d.newDenominationLogo || '', by: r.userId, at: new Date().toISOString() } };
  state.catalog = cat;
}
// The record follows what the person gives (office, 22 Nov): once confirmed, their
// sign-up and later updates replace the record's details, even ones the office
// corrected before (the office can correct them again). Only the fields they
// changed are written on an update. Our portrait stays while their role and
// church match the record we hold; otherwise their own photo is used.
export const recordMoved = (r) => Boolean(r?.recordFor && r.recordFor === r.data?.referenceId &&
  (r.recordRole !== r.data.role || normalName(r.recordDenomination || '') !== normalName(r.data.denomination || '')));
function syncReference(state, r, { byOffice = false, changed = null } = {}) {
  const id = r?.data?.referenceId;
  if (!id) return;
  const d = r.data;
  const owned = officeFields(state, id), wanted = changed && new Set(changed.map(referenceField));
  if (wanted?.has('denomination') || wanted?.has('organization')) wanted.add('group');
  // Office, 3 Dec: someone who moves church or role keeps the portrait we hold; the photo
  // service puts it in the right uniform. Their own upload never replaces it.
  const moved = false;
  const group = d.denomination ? groupOf(catalogOf(state), { ...d, group: '' }) : '';
  const blank = v => v === undefined || v === null || String(v).trim() === '';
  const values = { name: d.name, role: byOffice ? d.role : undefined, gender: d.gender, dob: d.dob, title: d.title || undefined, branch: d.church,
    yearAppointed: d.yearAppointed, yearOrdained: d.yearOrdained, yearConsecrated: d.yearConsecrated,
    city: d.city, country: d.country, denomination: d.denomination || undefined, organization: d.organization, group: group || undefined,
    phone: d.phone, email: d.email, photo: byOffice || moved ? d.photo : undefined }; // a blank never wipes what the record holds
  const fields = Object.fromEntries(Object.entries(values).filter(([k, v]) => !blank(v) && (!wanted || wanted.has(k) || (k === 'photo' && moved))));
  if (byOffice) for (const k of Object.keys(fields)) if (k !== 'photo') owned.add(k);
  const o = { ...(state.overrides?.[id] || {}), ...fields, _officeFields: [...owned] };
  if (!byOffice && o.memberPhoto) { delete o.memberPhoto; if (o.photo === d.photo) delete o.photo; }
  state.overrides = { ...(state.overrides || {}), [id]: o };
}
// Which record a linked person is, as it stood when they linked to it: so a later
// move of role or church can be told from the record's own (office, 22 Nov).
// Office, 29 Nov (Rev. Noah Fomadedzi's photo was edited into a pastor's suit): a
// sign-up that gives no title keeps the one on the record it is linked to.
export function recordTitle(rec, data) {
  if (!rec || !data || data.title || data.role !== 'pastor' || rec.role !== 'pastor') return '';
  return rec.title === 'Rev.' || (rec.title === 'Lady Rev.' && data.gender === 'female') ? rec.title : '';
}
// Office, 3 Dec: a church or role the office changes is not the member moving: the
// portrait we hold stays (Bishop Sompa Osei kept losing his edited photo when moved).
export function officeMovedRecord(r) {
  if (!r?.recordFor || r.recordFor !== r.data?.referenceId) return r;
  r.recordRole = r.data.role;
  r.recordDenomination = r.data.denomination || "";
  return r;
}
function noteRecord(state, r, references) {
  const id = r?.data?.referenceId;
  if (!id || r.recordFor === id || !references?.length) return;
  const rec = overlayReferences(references, state).find((p) => p.id === id);
  if (!rec) return;
  Object.assign(r, { recordFor: id, recordRole: rec.role, recordDenomination: rec.denomination || '' });
}
function renameOverseer(state, references, before, after) {
  if (!before || before === after) return;
  for (const p of overlayReferences(references, state).filter(p => p.bishop === before))
    state.overrides[p.id] = { ...(state.overrides[p.id] || {}), bishop: after };
  for (const p of state.extraReferences || []) if (p.bishop === before) p.bishop = after;
}
// A member may link only to a record of their own role that carries their name.
// Office, 14 Dec (Kevin Ataa Nii Sowah Mensah was put on Kevin Mensah's record; Rev. Eddie
// Adiamah and Edward Adama Armah both sat on Edward's): a sign-up takes a record by itself only
// when the name is clearly the same and nobody else has it. Otherwise the office is asked.
// Office, 19 Dec: a pastor on our records who is now a bishop.
const promoted = (ref, data) => ref?.role === "pastor" && data?.role === "bishop";
function ownRecord(references, state, data, actorId = "") {
  if (!data.referenceId) return "";
  const id = data.referenceId;
  // Already theirs: kept, whatever they type now.
  if (state.profiles.some((p) => p.id === actorId && p.referenceId === id)) return id;
  const ref = overlayReferences(references, state).find((x) => x.id === id);
  if (!ref || !(ref.role === data.role || promoted(ref, data)) || !namesSame(ref.name, data.name)) return "";
  return recordTaken(state, id, actorId) ? "" : id;
}
// Someone else's account is already on this record.
export const recordTaken = (state, id, userId = "") => Boolean(id) && (
  state.profiles.some((p) => p.id !== userId && p.referenceId === id) ||
  state.registrations.some((r) => r.userId !== userId && r.status !== "draft" && r.data?.referenceId === id));
// Who a broadcast reaches: everyone with an account email, all bishops, all
// pastors, or the people picked by hand. Office-created placeholders are skipped.
// Audiences: registered members (all / bishops / pastors), the original data's
// emails (original-all / original-bishops / original-pastors), or people picked
// by hand from either. One email per address.
export const BROADCAST_AUDIENCES = ["all", "bishops", "pastors", "original-all", "original-bishops", "original-pastors", "selected"];
export function broadcastRecipients(state, audience = "all", ids = [], references = []) {
  const chosen = new Set(ids || []);
  const seen = new Set();
  const take = (p) => { const key = normalEmail(p.email); if (!key || seen.has(key)) return false; seen.add(key); return true; };
  const members = state.profiles.filter((p) => p.email && !/@manual\.invalid$/.test(p.email) && (
    audience === "all" || (audience === "bishops" && p.role === "bishop") || (audience === "pastors" && p.role === "pastor") || (audience === "selected" && chosen.has(p.id))));
  const original = overlayReferences(references, state).filter((p) => p.email && (
    audience === "original-all" || (audience === "original-bishops" && p.role === "bishop") || (audience === "original-pastors" && p.role === "pastor") || (audience === "selected" && chosen.has(p.id))));
  return [...members, ...original.map((p) => ({ id: p.id, name: p.name, email: p.email, role: p.role, original: true }))].filter(take);
}
// The submitted roster as the office has corrected it: hidden and deleted records out,
// corrected fields in, hand-added people appended.
export function overlayReferences(references, state) {
  const hidden = new Set(state?.hidden || []), overrides = state?.overrides || {};
  const out = [];
  for (const p of references) {
    const o = overrides[p.id];
    if (o?.deleted || hidden.has(p.id)) continue;
    // Office, 19 Nov: a portrait of ours the office chose (e.g. a new bishop's red jacket).
    const image = typeof o?.image === 'string' && o.image.startsWith('assets/') ? { image: o.image } : {};
    out.push(canonicalPerson(o ? { ...p, ...Object.fromEntries(REFERENCE_FIELDS.filter((f) => o[f] !== undefined).map((f) => [f, o[f]])), ...image } : p));
  }
  for (const p of state?.extraReferences || []) if (!hidden.has(p.id) && !overrides[p.id]?.deleted) out.push(canonicalPerson(p));
  // A corrected bishop name keeps the same identity and pastors. Derive the
  // supervising label from that ID instead of needing old copied overrides.
  const byId = new Map(out.map(p => [p.id, p]));
  const names = new Map(references.filter(p => p.role === 'bishop' && byId.has(p.id)).map(p => [normalName(p.name), byId.get(p.id).name]));
  for (const p of out) if (p.role === 'pastor' && names.has(normalName(p.bishop))) p.bishop = names.get(normalName(p.bishop));
  return out;
}
export function validateProfile(p, email, { draft = false, catalog = { organizations: ORGANIZATIONS, denominations: DENOMINATIONS } } = {}) {
  const q = {
    role: p.role,
    firstName: String(p.firstName || "").trim(),
    lastName: String(p.lastName || "").trim(),
    name: [p.firstName, p.lastName]
      .map((v) => String(v || "").trim())
      .filter(Boolean)
      .join(" "),
    denomination: p.denomination || "",
    country: String(p.country || "").trim(),
    city: String(p.city || "").trim(),
    photoConfirmed: p.photoConfirmed === true,
    // The on-device attire check's verdict for the current photo (first filter; the office still looks).
    photoCheck: p.photoCheck && typeof p.photoCheck === "object" && ["ok", "no-face", "many-faces", "colour", "skipped"].includes(p.photoCheck.verdict)
      ? { verdict: p.photoCheck.verdict, note: String(p.photoCheck.note || "").slice(0, 200) }
      : null,
    phone: String(p.phone || "").trim(),
    email: registrationEmail(email, p.email),
    dob: p.dob || "",
    church: String(p.church || "").replace(/\s+/g, " ").trim().slice(0, 120),
    // Office, 22 Nov: the years everyone gives at sign-up (ordained: bishops and Reverends; consecrated: bishops).
    yearAppointed: String(p.yearAppointed || "").trim(),
    yearOrdained: p.role === "bishop" || /rev/i.test(p.title || "") ? String(p.yearOrdained || "").trim() : "",
    yearConsecrated: p.role === "bishop" ? String(p.yearConsecrated || "").trim() : "",
    organization: p.organization || "",
    photo: p.photo || "",
    gender: ["male", "female"].includes(p.gender) ? p.gender : "",
    // A pastor chooses how they are addressed; a bishop's title follows from gender and organization.
    title: PASTOR_TITLES.includes(p.title) ? p.title : "",
    bishopId: p.bishopId || "",
    referenceId: /^[A-Za-z]{1,2}[A-Za-z0-9]{1,14}$/.test(String(p.referenceId || "")) ? p.referenceId : "",
    bishopFirstName: String(p.bishopFirstName || "").trim(),
    bishopLastName: String(p.bishopLastName || "").trim(),
    // A bishop's new denomination (19 Nov): its name, group and logo.
    newDenomination: p.role === "bishop" ? String(p.newDenomination || "").replace(/\s+/g, " ").trim().slice(0, 80) : "",
    newDenominationGroup: p.role === "bishop" ? String(p.newDenominationGroup || "").trim().slice(0, 80) : "",
    newDenominationLogo: p.role === "bishop" && /^[A-Za-z0-9_./:-]{1,512}$/.test(String(p.newDenominationLogo || "")) ? String(p.newDenominationLogo) : "",
    // A bishop's own groups on the Order of Bishops pages, each with an optional role (19 Nov).
    orderGroups: p.role === "bishop" ? cleanOrderGroups(p.orderGroups) : undefined,
    // When the person agreed to the public listing (ISO time); kept as a record.
    consentedAt: Number.isFinite(Date.parse(p.consentedAt)) ? new Date(p.consentedAt).toISOString() : "",
  };
  q.bishopName = [q.bishopFirstName, q.bishopLastName].filter(Boolean).join(" ");
  if (!["bishop", "pastor"].includes(q.role))
    throw Error("Choose Bishop or Pastor.");
  // WhatsApp numbers are always kept in international form; a number that
  // cannot be placed is refused once the registration is submitted.
  if (q.phone) q.phone = whatsappNumber(q.phone, q.country) || (draft ? q.phone : "");
  if (!draft) {
    if (!q.firstName || !q.lastName || q.name.length > 160)
      throw Error("Enter your first and last names.");
    if (!/^\S+@\S+\.\S+$/.test(q.email))
      throw Error("Enter a valid email address.");
    if (!q.phone)
      throw Error("Enter your WhatsApp number with its country code, e.g. +233 24 123 4567 (no leading 0).");
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(q.dob) ||
      !Number.isFinite(Date.parse(q.dob)) ||
      new Date(q.dob).toISOString().slice(0, 10) !== q.dob ||
      q.dob < "1900-01-01" ||
      q.dob >= new Date().toISOString().slice(0, 10)
    )
      throw Error("Enter a valid date of birth in the past.");
    // Ministers are adults: a date of birth under sixteen years ago is almost certainly a typo.
    if (q.dob > new Date(Date.now() - 16 * 365.25 * 86400000).toISOString().slice(0, 10))
      throw Error("Check the date of birth: it gives an age under 16.");
    if (q.organization === "FLOW") { q.city = FLOW_CITY; q.country = FLOW_COUNTRY; } // FLOW is in Accra, Ghana (office, 19 Nov)
    if (!q.country || !q.city) throw Error("Enter your country and city.");
    if (!q.gender) throw Error("Select male or female.");
    if (!q.church) throw Error("Enter your branch.");
    const year = (k, label, need) => {
      if (!need) return;
      if (!/^(19|20)\d{2}$/.test(q[k]) || +q[k] < 1940 || +q[k] > new Date().getUTCFullYear()) throw Error(`Enter the year you were ${label} (four digits, e.g. 2015).`);
    };
    year("yearAppointed", "appointed", true);
    // Office, 22 Dec: a bishop who went from pastor to bishop was never ordained a Reverend, so for
    // bishops it is optional (checked only when given); Reverends still give it.
    year("yearOrdained", "ordained", (q.role !== "bishop" && /rev/i.test(p.title || "")) || (q.role === "bishop" && Boolean(String(q.yearOrdained || "").trim())));
    year("yearConsecrated", "consecrated", q.role === "bishop");
    const denominations = catalog.denominations[q.organization] || [];
    // A bishop may bring a denomination that is not on the list yet (19 Nov); one
    // already listed (whatever the capitals or spacing) is used as it is.
    if (q.newDenomination && q.denomination === q.newDenomination) {
      const same = denominations.find((d) => normalName(d) === normalName(q.newDenomination));
      if (same) { q.denomination = same; q.newDenomination = ""; q.newDenominationGroup = ""; q.newDenominationLogo = ""; }
      else if (q.newDenomination.length < 3) throw Error("Enter the full name of your denomination.");
      const orgGroups = Object.entries(catalog.groups || {}).filter(([, g]) => g.organization === q.organization).map(([n]) => n);
      if (q.newDenominationGroup && !orgGroups.includes(q.newDenominationGroup)) q.newDenominationGroup = "";
      if (q.newDenomination && orgGroups.length && !q.newDenominationGroup) throw Error("Choose which group your denomination is under.");
    } else { q.newDenomination = ""; q.newDenominationGroup = ""; q.newDenominationLogo = ""; }
    if (denominations.length && !denominations.includes(q.denomination) && !q.newDenomination)
      throw Error("Select a denomination listed under your organization.");
    if (!catalog.organizations.includes(q.organization))
      throw Error("Choose your organization.");
    if (!q.photo) throw Error("Upload your official-attire photo.");
    if (q.role === "pastor" && !q.bishopId)
      throw Error("Choose your bishop from the registered bishops.");
  }
  if (q.bishopId === "missing") q.bishopId = "";
  // Organisations with no list of denominations still have one (17 Nov): FLOW's
  // pastors and bishops are FLOW, Healing Jesus Campaign's are Healing Jesus Campaign.
  if (!(catalog.denominations[q.organization] || []).length) q.denomination = ORGANIZATION_DENOMINATION[q.organization] || "";
  if (q.role === "bishop") {
    q.bishopId = "";
    q.bishopName = "";
    q.bishopFirstName = "";
    q.bishopLastName = "";
  }
  return q;
}
export function bishopFor(state, key) {
  return state.profiles.find(
    (p) =>
      p.role === "bishop" &&
      p.bishopApproved &&
      (p.referenceId || p.id) === key,
  );
}
// A bishop who has submitted this year's registration and is not denied.
export const submittedBishop = (state, p) =>
  Boolean(
    p &&
      p.role === "bishop" &&
      p.bishopDecision !== "denied" &&
      state.registrations.some(
        (r) => r.userId === p.id && r.year === state.year && r.status !== "draft",
      ),
  );
// A new pastor's bishop by the name on the bishop's record, as for a listed pastor (22 Nov).
function overseerName(state, byId, d) {
  const b = bishopKeyed(state, d.bishopId);
  return canonicalBishopName((b?.referenceId && byId.get(b.referenceId)?.name) || byId.get(d.bishopId)?.name || b?.name || d.bishopName || "");
}
export function bishopKeyed(state, key) {
  // Office, 12 Dec: a bishop is found by his record on our list or by his account, so a
  // pastor confirmed before the bishop's record was linked still points at him.
  if (!key) return undefined;
  return state.profiles.find((p) => (p.referenceId || p.id) === key && submittedBishop(state, p))
    || state.profiles.find((p) => (p.id === key || p.referenceId === key) && submittedBishop(state, p));
}
// Whether two bishop keys mean the same bishop (his record or his account).
export function sameBishop(state, a, b) {
  if (!a || !b) return a === b;
  if (a === b) return true;
  const of = (k) => state.profiles.find((p) => p.id === k || p.referenceId === k);
  const pa = of(a), pb = of(b);
  return Boolean(pa && pb && pa.id === pb.id);
}
// What is waiting for someone (17 Nov). A bishop: pastors who named them and
// wait to be confirmed. The office: pastors no bishop has confirmed yet, bishops
// waiting for approval, and receipts from money transfer apps to check (Paystack
// payments confirm themselves). Works on the state the person can see.
// The bishop's deadline (office, 19 Nov): a pastor waiting for their bishop has
// one week from submitting (office, 26 Nov; two weeks for a while from 2 Dec while emails
// were delayed, one week again later on 2 Dec now they arrive). After four days they are
// reminded by email to speak to their bishop; when the week passes, the registration and
// account are removed.
export const CLAIM_DAYS = 7, CLAIM_REMINDER_DAYS = 4;
const DAY_MS = 86400000;
// Office, 4 Dec: moving pastors from one bishop to another. When a bishop is brought down
// to Reverend or Pastor, or removed, the office moves his pastors first. A bishop may also
// ask for pastors who are under another bishop; that bishop agrees or declines, and after
// TRANSFER_DAYS without an answer the request goes to the office (who may decide at any time).
export const TRANSFER_DAYS = 7;
// A bishop the pastors can be moved to: a bishop on our list, or an approved bishop who
// signed up new. key is what a pastor's registration stores (record id, else account id).
export function bishopTarget(state, references, key) {
  key = String(key || "");
  if (!key) return null;
  const record = overlayReferences(references, state).find((p) => p.id === key && p.role === "bishop");
  const account = bishopKeyed(state, key) || state.profiles.find((p) => p.id === key && !p.referenceId && p.role === "bishop" && p.bishopApproved);
  if (!record && !account) return null;
  return { key, name: record?.name || account.name, accountId: account?.id || null };
}
// Every bishop a pastor can be moved to, by name.
export function bishopChoices(state, references) {
  const out = overlayReferences(references, state).filter((p) => p.role === "bishop").map((p) => bishopTarget(state, references, p.id)).filter(Boolean);
  for (const p of state.profiles.filter((p) => !p.referenceId && p.role === "bishop" && p.bishopApproved)) out.push(bishopTarget(state, references, p.id));
  return out.filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
}
// The bishop a pastor is under now (by the name on their record), or null.
export function bishopOfPastor(state, references, person) {
  const name = person?.bishop;
  if (!name) return null;
  const choices = bishopChoices(state, references);
  return choices.find((b) => normalName(b.name) === normalName(name)) || choices.find((b) => namesAlike(b.name, name)) || null;
}
// The pastors under a bishop: on the roll, and pastors still waiting for him to confirm them.
export function pastorsUnderBishop(state, references, key) {
  const b = bishopTarget(state, references, key);
  if (!b) return [];
  const people = directoryPeople(state, references);
  const list = pastorsOf({ name: b.name }, people).map((p) => ({ id: p.id, name: p.name, title: p.title || "Pastor", userId: p.registration?.userId || "" }));
  const seen = new Set(list.map((p) => p.userId).filter(Boolean));
  if (b.accountId)
    for (const r of state.registrations)
      if (r.year === state.year && r.data?.role === "pastor" && r.status === "unclaimed" && !seen.has(r.userId) && bishopKeyed(state, r.data.bishopId)?.id === b.accountId)
        list.push({ id: r.data.referenceId || `new:${r.userId}`, name: r.data.name, title: titleFor(r.data), userId: r.userId, waiting: true });
  return list.sort((a, b) => a.name.localeCompare(b.name));
}
// Every pastor, with the bishop they are under now (for a bishop asking for pastors).
export function pastorsWithBishops(state, references) {
  const choices = bishopChoices(state, references);
  const byName = new Map(choices.map((b) => [normalName(b.name), b]));
  return directoryPeople(state, references).filter((p) => p.role === "pastor").map((p) => {
    const b = p.bishop ? byName.get(normalName(p.bishop)) || choices.find((c) => namesAlike(c.name, p.bishop)) : null;
    return { id: p.id, name: p.name, title: p.title || "Pastor", photo: p.photo || "", image: p.image || "", city: p.city || "", country: p.country || "", denomination: p.denomination || "", bishopKey: b?.key || "", bishopName: b?.name || p.bishop || "" };
  });
}
// Moves one pastor: their record, their registration this year and their bishop's list.
function movePastor(state, references, id, target, actor, now) {
  const userIds = new Set();
  if (id.startsWith("new:")) userIds.add(id.slice(4));
  else {
    const extra = (state.extraReferences || []).find((x) => x.id === id);
    if (extra) extra.bishop = target.name;
    const owned = officeFields(state, id);
    owned.add("bishop");
    state.overrides = { ...(state.overrides || {}), [id]: { ...((state.overrides || {})[id] || {}), bishop: target.name, _officeFields: [...owned] } };
    for (const p of state.profiles) if (p.referenceId === id) userIds.add(p.id);
    for (const r of state.registrations) if (r.year === state.year && r.data?.referenceId === id) userIds.add(r.userId);
  }
  for (const r of state.registrations.filter((r) => r.year === state.year && userIds.has(r.userId) && r.data?.role === "pastor")) {
    r.data.bishopId = target.key;
    r.data.bishopName = target.name;
    r.updatedAt = now;
  }
  // A confirmed pastor stays confirmed. A bishop with no account yet has no list: the line
  // stays with the office until he signs up.
  for (const row of state.rosters.filter((x) => x.year === state.year && x.status === "active" && ((!id.startsWith("new:") && x.referenceId === id) || userIds.has(x.pastorId)))) {
    row.bishopId = target.accountId || "";
    row.bishopName = target.name;
    row.movedAt = now;
    row.movedBy = actor.id;
  }
}
// A request no one has answered for TRANSFER_DAYS (or whose bishop has no account) is the office's.
export const transferDue = (t, now = new Date()) =>
  t?.status === "waiting" && (!t.fromAccount || new Date(now) - new Date(t.at) >= TRANSFER_DAYS * DAY_MS);
// TEST (office, 21 Nov): a test account's bishop has 30 minutes, with a reminder after 15.
export const TEST_CLAIM_MS = 30 * 60000, TEST_REMINDER_MS = 15 * 60000;
const claimMs = (r) => (r?.testAccount ? TEST_CLAIM_MS : CLAIM_DAYS * DAY_MS);
const reminderMs = (r) => (r?.testAccount ? TEST_REMINDER_MS : CLAIM_REMINDER_DAYS * DAY_MS);
// From submitting, or from the day the deadline started for those already waiting then; changing bishop does not restart it.
const waitingFrom = (r) => Math.max(Date.parse(r?.submittedAt || r?.createdAt || "") || 0, Date.parse(r?.claimWaitFrom || "") || 0) || NaN;
export const claimDeadline = (r) => { const t = waitingFrom(r); return Number.isFinite(t) ? new Date(t + claimMs(r)).toISOString() : ""; };
// Office, 12 Dec: when a deadline for everyone (the date registration closes) or for their
// group or denomination comes before a waiting pastor's week is up, that earlier date is
// the one they and their bishop are given. Removal still follows the week.
// userId → { at (end of that day, GMT), name (the group or denomination; '' for everyone) }.
export function earlierConfirmDates(state, people, now = Date.now()) {
  const out = new Map();
  const waiting = (state.registrations || []).filter((r) => r.year === state.year && r.data?.role === "pastor" && r.status === "unclaimed" && claimDeadline(r));
  if (!waiting.length) return out;
  const d = deadlineOf(state), end = (date) => new Date(Date.parse(`${date}T23:59:59Z`)).toISOString();
  const offer = (r, at, name) => { if (at < claimDeadline(r) && Date.parse(at) > now && (!out.has(r.userId) || at < out.get(r.userId).at)) out.set(r.userId, { at, name }); };
  if (d.date && !d.applied) for (const r of waiting) offer(r, end(d.date), "");
  if (!d.scheduled.length) return out;
  const everyone = directoryPeople({ ...state, hidden: [] }, people);
  const byId = new Map(everyone.map((p) => [p.id, p]));
  const key = (v) => normalName(v).replace(/^the /, "");
  for (const g of d.scheduled) {
    const members = deadlineMembers(state, people, g), at = end(g.date);
    const inside = new Set([...members].map((id) => byId.get(id)?.registration?.userId).filter(Boolean));
    for (const r of waiting) {
      // A pastor still waiting is not in the directory yet: by their bishop (a group), or their own church (a denomination).
      const b = bishopKeyed(state, r.data.bishopId);
      const yes = inside.has(r.userId) || (g.kind === "denomination" ? key(r.data.denomination || r.data.church) === key(g.name)
        : [r.data.bishopId, b?.referenceId, b && `new:${b.id}`].some((id) => id && members.has(id)));
      if (yes) offer(r, at, g.name);
    }
  }
  return out;
}
// The date a waiting pastor must be confirmed by: the earlier one the server attached, else their week.
export const confirmByOf = (r, now = Date.now()) => r?.confirmBy?.at && r.confirmBy.at < claimDeadline(r) && Date.parse(r.confirmBy.at) > now ? r.confirmBy.at : claimDeadline(r);
export const confirmEarly = (r, now = Date.now()) => confirmByOf(r, now) !== claimDeadline(r);
export const claimDaysLeft = (r, now = Date.now()) => { const d = Date.parse(claimDeadline(r)); return Number.isFinite(d) ? Math.max(0, Math.ceil((d - now) / DAY_MS)) : null; };
// Office, 4 Dec: the pastors waiting for their bishop, counted by the day they are removed
// if not confirmed, earliest first (GMT days). Those with no deadline come last.
export function deadlineGroups(list = []) {
  const byDay = new Map();
  for (const r of list) { const day = claimDeadline(r).slice(0, 10) || ''; byDay.set(day, (byDay.get(day) || 0) + 1); }
  return [...byDay].map(([day, count]) => ({ day, count })).sort((a, b) => (!a.day) - (!b.day) || a.day.localeCompare(b.day));
}
export function claimDeadlines(state, now = Date.now()) {
  const waiting = (state.registrations || []).filter((r) => r.year === state.year && r.data?.role === "pastor" && r.status === "unclaimed" && !r.manual && Number.isFinite(waitingFrom(r)));
  const due = (r, ms) => now >= waitingFrom(r) + ms;
  return {
    remind: waiting.filter((r) => !r.claimReminderAt && !r.claimReminderQueuedAt && due(r, reminderMs(r)) && !due(r, claimMs(r))),
    // Office, 29 Nov: a reminder kept back by the email limit holds the removal until it
    // has gone out, and the pastor then still has a day (test accounts: the usual gap).
    expire: waiting.filter((r) => due(r, claimMs(r)) && !(r.claimReminderQueuedAt && !r.claimReminderAt)
      && !(r.claimReminderQueuedAt && now < Date.parse(r.claimReminderAt) + Math.min(DAY_MS, claimMs(r) - reminderMs(r)))),
  };
}
// Someone who registered as new may be on our list under a fuller or slightly
// different name (Joshua Gbafa / Joshua Korsi Gbafa, 19 Nov). A listed record is a
// likely match when the role and organization agree, the first name and surname
// agree (middle names ignored) or the names are alike, the bishop agrees when both
// are known, and nobody else has registered on that record.
const nameWords = (n) => normalName(n).split(" ").filter(Boolean);
export function likelyRecords(state, references, r) {
  if (!r?.data || r.data.referenceId || r.status === "draft") return [];
  const words = nameWords(r.data.name), first = words[0], last = words.at(-1);
  if (!first || !last || words.length < 2) return [];
  const taken = new Set([...(state.registrations || []).filter((x) => x.userId !== r.userId).map((x) => x.data?.referenceId), ...(state.profiles || []).filter((p) => p.id !== r.userId).map((p) => p.referenceId)].filter(Boolean));
  const bishop = r.data.bishopName || "";
  return references.filter((p) => {
    if (taken.has(p.id) || p.role !== r.data.role || normalName(p.organization) !== normalName(r.data.organization)) return false;
    const w = nameWords(p.name);
    // Office, 2 Dec: someone whose name changed (marriage, a new surname) is still found by
    // the same phone number or email, or by the same date of birth with one name the same.
    if (sameContact(p, r.data)) return true;
    if (sameBirthday(p, r.data) && (w[0] === first || w.at(-1) === last)) return true;
    if (!((w[0] === first && w.at(-1) === last) || namesAlike(p.name, r.data.name))) return false;
    if (r.data.role === "pastor" && bishop && p.bishop && !namesAlike(p.bishop, bishop)) return false;
    return true;
  });
}
const sameContact = (p, d) => Boolean((normalEmail(d.email) && normalEmail(p.email) === normalEmail(d.email)) || (d.phone && p.phone && samePhone(p.phone, d.phone)));
const sameBirthday = (p, d) => Boolean(d.dob && p.dobKeys?.length && p.dobKeys.includes(`${Number(String(d.dob).slice(8, 10))}-${Number(String(d.dob).slice(5, 7))}-${String(d.dob).slice(2, 4)}`));
// Office, 2 Dec: people who changed their name and signed up as new. Records with the
// same first name or the same surname, under the same bishop (or in the same church), and
// the same gender, are only compared by face; one is linked only if the faces match.
// Office, 2 Dec: people who changed both first name and surname. Every record of the
// same role and gender under the same bishop is searched by face; a match goes to the
// office to confirm, since nothing in the names agrees.
export function sameBishopRecords(state, references, r) {
  if (!r?.data || r.data.referenceId || r.status === "draft" || !r.data.bishopName) return [];
  const taken = new Set([...(state.registrations || []).filter((x) => x.userId !== r.userId).map((x) => x.data?.referenceId), ...(state.profiles || []).filter((p) => p.id !== r.userId).map((p) => p.referenceId)].filter(Boolean));
  return references.filter((p) => !taken.has(p.id) && p.role === r.data.role && (p.image || p.photo) && p.bishop && namesAlike(p.bishop, r.data.bishopName)
    && !(r.data.gender && p.gender && r.data.gender !== p.gender));
}
export function faceCandidates(state, references, r, limit = 8) {
  if (!r?.data || r.data.referenceId || r.status === "draft") return [];
  const words = nameWords(r.data.name), first = words[0], last = words.at(-1);
  if (!first || !last) return [];
  const taken = new Set([...(state.registrations || []).filter((x) => x.userId !== r.userId).map((x) => x.data?.referenceId), ...(state.profiles || []).filter((p) => p.id !== r.userId).map((p) => p.referenceId)].filter(Boolean));
  const bishop = r.data.bishopName || "", church = normalName(r.data.denomination || "");
  return references.filter((p) => {
    if (taken.has(p.id) || p.role !== r.data.role || !(p.image || p.photo)) return false;
    if (r.data.gender && p.gender && r.data.gender !== p.gender) return false;
    const w = nameWords(p.name);
    if (w[0] !== first && w.at(-1) !== last && !w.includes(first) && !w.includes(last)) return false;
    return (bishop && p.bishop && namesAlike(p.bishop, bishop)) || (church && normalName(p.denomination || "") === church);
  }).slice(0, limit);
}
// Office, 22 Nov: a bishop on our records is confirmed on signing up (and paying); a
// new bishop (not on our records) is confirmed by the office or by one of the four
// Archbishops, once that Archbishop has registered and is in good standing.
export function isArchbishop(state, actorId) {
  const p = (state.profiles || []).find((x) => x.id === actorId && x.role === "bishop" && x.bishopApproved && x.referenceId);
  if (!p) return false;
  const title = state.overrides?.[p.referenceId]?.title ?? (state.extraReferences || []).find((x) => x.id === p.referenceId)?.title;
  if (title !== "Archbishop") return false;
  return inGoodStanding((state.registrations || []).find((x) => x.userId === actorId && x.year === state.year));
}
// A new bishop waiting for confirmation.
export const newBishopWaiting = (state, r) => r?.year === state.year && r.data?.role === "bishop" && r.status === "pending" && !r.data?.referenceId
  && !(state.profiles || []).find((p) => p.id === r.userId)?.bishopDecision;
const PRIVATE_DATA = ["dob", "phone", "email"];
export function todoFor(state, actor) {
  const year = state.year, mine = (state.registrations || []).filter(r => r.year === year);
  const pastorsToConfirm = mine.filter(r => r.data?.role === 'pastor' && r.status === 'unclaimed' && r.userId !== actor?.id);
  if (!actor?.office) {
    // An Archbishop sees the new bishops waiting (only they are given them).
    const bishopsToApprove = mine.filter(r => r.data?.role === 'bishop' && r.status === 'pending' && r.userId !== actor?.id);
    // Office, 4 Dec: another bishop asks for pastors who are under this one.
    const transfersToAnswer = (state.transfers || []).filter(t => t.status === 'waiting' && t.fromAccount === actor?.id);
    return { pastorsToConfirm, bishopsToApprove, transfersToAnswer, transfersDue: [], receiptsToCheck: [], possibleDuplicates: [], heldPeople: [], total: pastorsToConfirm.length + bishopsToApprove.length + transfersToAnswer.length };
  }
  const bishopsToApprove = mine.filter(r => r.data?.role === 'bishop' && r.status === 'pending');
  const receiptsToCheck = mine.filter(r => r.payment === 'pending' && r.proof && r.status !== 'denied');
  const possibleDuplicates = mine.filter(r => r.possibleRecord && !r.data?.referenceId);
  const heldPeople = mine.filter(r => r.blockHold && r.status !== 'draft');
  const transfersDue = (state.transfers || []).filter(t => transferDue(t));
  return { pastorsToConfirm, bishopsToApprove, transfersToAnswer: [], transfersDue, receiptsToCheck, possibleDuplicates, heldPeople, total: pastorsToConfirm.length + bishopsToApprove.length + transfersDue.length + receiptsToCheck.length + possibleDuplicates.length + heldPeople.length };
}
export const registeredBishops = (state) =>
  state.profiles
    .filter((p) => submittedBishop(state, p))
    .map((p) => {
      const r = state.registrations.find((x) => x.userId === p.id && x.year === state.year);
      return { id: bishopKey(p), accountId: p.id, name: p.referenceId === 'B39' ? canonicalBishopName(p.name) : p.name, approved: Boolean(p.bishopApproved), photo: r?.data.photo || "", organization: p.organization || "", denomination: r?.data.denomination || "" };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
export const approvedBishop = (state, id) =>
  state.profiles.some(
    (p) => p.id === id && p.role === "bishop" && p.bishopApproved,
  );
export const bishopKey = (bishop) => bishop.referenceId || bishop.id;
const editDistance = (a, b) => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
  return d[a.length][b.length];
};
// An initial only stands in for a word when it is in the name being checked
// (the shorter one); initials in the longer name must not act as wildcards,
// or "Kent Njeru" would be alike to "Farrell N.K.A Bruce".
const wordsAlike = (a, b) =>
  a === b ||
  (Math.min(a.length, b.length) >= 3 &&
    editDistance(a, b) <= (Math.max(a.length, b.length) > 6 ? 2 : 1)) ||
  (a.length === 1 && b.startsWith(a));
// Two names are alike when every word of the shorter one has a close match in
// the longer, in any order: "Nina Masuko" ~ "Nely Nina Masuku", "Masuku Nina".
// Blocked people (office, 24 Nov): people who are not part of the fellowship, or who
// left, and may try to sign up. The same name (in any order), email or WhatsApp number
// is refused, and that browser is shut out of the site with no explanation; a name that
// is only close is held for the office to allow or block. The list is the office's alone.
export const blockedOf = (state) => (Array.isArray(state?.blocked) ? state.blocked : []);
const phoneKey = (v) => String(v || "").replace(/\D/g, "").slice(-9);
const sameWords = (a, b) => { const x = normalName(a).split(" ").filter(Boolean).sort().join(" "); return Boolean(x) && x === normalName(b).split(" ").filter(Boolean).sort().join(" "); };
export function blockMatch(state, who = {}) {
  let hold = null;
  for (const b of blockedOf(state)) {
    if (b.email && who.email && String(b.email).trim().toLowerCase() === String(who.email).trim().toLowerCase()) return { block: b };
    if (b.phone && who.phone && phoneKey(b.phone).length >= 7 && phoneKey(b.phone) === phoneKey(who.phone)) return { block: b };
    if (b.name && who.name && sameWords(b.name, who.name)) return { block: b };
    if (!hold && b.name && who.name && namesAlike(b.name, who.name)) hold = b;
  }
  return hold ? { hold } : {};
}
export const BLOCKED = "BLOCKED";
const blockedError = () => Object.assign(new Error(BLOCKED), { code: BLOCKED });
// What a registration's details say: refused, held for the office, or clear.
function checkBlocked(state, r, profile, data) {
  const m = blockMatch(state, data);
  if (m.block) { if (profile) profile.blocked = true; throw blockedError(); }
  if (m.hold && r && (r.blockCleared || []).indexOf(m.hold.id) < 0) r.blockHold = m.hold.id;
  else if (r && !m.hold) r.blockHold = "";
}
// Clearly the same name (14 Dec): the same words, in any order, allowing a small spelling slip.
// "Kevin Mensah" and "Kevin Ataa Nii Sowah Mensah" are alike, but not the same.
export function namesSame(a, b) {
  const words = (n) => normalName(n).split(" ").filter((w) => w.length > 1); // a middle initial does not count
  const x = words(a), y = words(b);
  return x.length >= 2 && x.length === y.length && namesAlike(x.join(" "), y.join(" "));
}
export function namesAlike(a, b) {
  const x = normalName(a).split(" ").filter(Boolean),
    y = normalName(b).split(" ").filter(Boolean);
  if (x.length < 2 || y.length < 2) return false;
  const [shorter, longer] = x.length <= y.length ? [x, y] : [y, x];
  const pool = [...longer];
  return shorter.every((w) => {
    const i = pool.findIndex((v) => wordsAlike(w, v));
    if (i < 0) return false;
    pool.splice(i, 1);
    return true;
  });
}
// The bishop the pastor named, when exactly one approved bishop's name is alike.
// Anything ambiguous is left for the office.
export function bishopNamed(state, name) {
  if (!normalName(name)) return null;
  const found = state.profiles.filter(
    (p) => p.role === "bishop" && p.bishopApproved && namesAlike(p.name, name),
  );
  return found.length === 1 ? found[0] : null;
}
// A pastor matches an entry on the list of the bishop they claimed when the
// name is alike and the birthday is the same or nearly so. Exactly one match.
export function matchFor(state, registration) {
  const p = registration.data,
    bishop = bishopKeyed(state, p.bishopId);
  if (!bishop) return null;
  const candidates = state.rosters.filter(
    (r) =>
      r.year === registration.year &&
      r.bishopId === bishop.id &&
      r.status === "active" &&
      (!r.pastorId || r.pastorId === registration.userId) &&
      // Office, 17 Nov: a name on a list made before the pastor registered (e.g. an
      // uploaded sheet) never confirms them: their bishop confirms under To do. A
      // bishop who lists a pastor who has already registered is confirming them.
      (r.pastorId === registration.userId || (!r.claimRequired && Boolean(r.createdAt && registration.submittedAt) && r.createdAt >= registration.submittedAt)) &&
      namesAlike(r.name, p.name) &&
      dobClose(r.dob, p.dob),
  );
  return candidates.length === 1 ? candidates[0] : null;
}
// Why an unclaimed pastor did not match, with the list rows that nearly did:
// "name" = same name, different birthday (someone typed the date wrong);
// "first" = same birthday and first name, different surname (marriage, spelling);
// "several" = more than one row fits exactly. None of these → nothing on the list.
export function nearMatches(state, registration) {
  const p = registration.data,
    bishop = bishopKeyed(state, p.bishopId);
  if (!bishop) return [];
  const first = (name) => normalName(name).split(" ")[0] || "";
  const rows = state.rosters.filter(
    (r) => r.year === registration.year && r.bishopId === bishop.id && r.status === "active" && !r.pastorId,
  );
  const exact = rows.filter((r) => namesAlike(r.name, p.name) && dobClose(r.dob, p.dob));
  if (exact.length > 1) return exact.map((row) => ({ row, reason: "several" }));
  return rows
    .map((r) =>
      namesAlike(r.name, p.name) && !dobClose(r.dob, p.dob)
        ? { row: r, reason: "name" }
        : dobClose(r.dob, p.dob) && first(r.name) === first(p.name) && !namesAlike(r.name, p.name)
          ? { row: r, reason: "first" }
          : null,
    )
    .filter(Boolean);
}
function reconcile(state) {
  for (const r of state.registrations.filter(
    (r) => r.status !== "draft" && r.year === state.year,
  )) {
    const profile = state.profiles.find((p) => p.id === r.userId);
    if (r.manual) { r.status = "confirmed"; continue; }
    if (r.data.role === "bishop") {
      r.status = profile?.bishopApproved
        ? "confirmed"
        : profile?.bishopDecision === "denied"
          ? "denied"
          : "pending";
      continue;
    }
    // An active list row already linked to this pastor settles it. The key the
    // pastor stored may predate the bishop's confirmation, so re-key from the
    // row's owner every time. Removed rows do not pin the pastor: a re-added
    // name can match again below.
    const assigned = state.rosters.find(
      (x) => x.year === r.year && x.pastorId === r.userId && x.status === "active",
    );
    if (assigned) {
      r.status = "confirmed";
      const owner = state.profiles.find((p) => p.id === assigned.bishopId);
      if (owner) r.data.bishopId = bishopKey(owner);
      continue;
    }
    if (!bishopKeyed(state, r.data.bishopId)) {
      const named = bishopNamed(state, r.data.bishopName);
      if (named) r.data.bishopId = bishopKey(named);
    }
    const match = r.holdMatch ? null : matchFor(state, r);
    if (match) {
      match.pastorId = r.userId;
      r.status = "confirmed";
      const owner = state.profiles.find((p) => p.id === match.bishopId);
      if (owner) r.data.bishopId = bishopKey(owner);
    } else if (state.rosters.some((x) => x.year === r.year && x.pastorId === r.userId)) r.status = "removed";
    // A confirmed pastor stays confirmed until someone changes it on purpose (19 Nov):
    // an unrelated office click must never take them off the roll because their
    // line on the bishop's list is missing.
    else if (r.status === "confirmed" && !r.holdMatch && bishopKeyed(state, r.data.bishopId)) {
      // ... and their line on the bishop's list is put back, so My pastors and Pastor Lists count them.
      const owner = bishopKeyed(state, r.data.bishopId);
      state.rosters.push({ id: crypto.randomUUID(), bishopId: owner.id, year: r.year, name: r.data.name, dob: r.data.dob, email: r.data.email, phone: r.data.phone, status: "active", pastorId: r.userId, confirmedBy: "system", confirmedAt: new Date().toISOString(), createdAt: new Date().toISOString() });
    }
    else {
      // Office, 12 Dec: someone confirmed before gets a full week again, never removed at once.
      if (r.status === "confirmed") r.claimWaitFrom = new Date().toISOString();
      r.status = "unclaimed";
    }
  }
}
export function parseRoster(text) {
  const rows = [];
  let row = [],
    field = "",
    quoted = false;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] || "\n";
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === "," || c === "\t" || c === "\n")) {
      row.push(field.trim());
      field = "";
      if (c === "\n") {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else if (c !== "\r") field += c;
  }
  if (quoted) throw Error("The pasted list has an unclosed quote.");
  // A header row never contains a digit; every data row carries a date of birth.
  if (rows.length > 1 && !/\d/.test(rows[0].join(""))) rows.shift();
  return rows.map(([name, dob = "", email = "", phone = ""]) => ({
    name,
    dob: parseDob(dob) || dob,
    email,
    phone,
  }));
}
// Only the server sets this (a browser cannot send it): finish a paid sign-up with details missing.
const FINISH_ANYWAY = Symbol("finishAnyway");
export function applyAction(
  source,
  actor,
  action,
  payload = {},
  makeId = () => crypto.randomUUID(),
  references = [],
) {
  const state = { ...emptyState(), ...structuredClone(source) };
  if (!actor?.id) throw Error("Sign in first.");
  const now = new Date().toISOString();
  const catalog = catalogOf(state);
  let detail = null; // what an office edit changed, kept in the audit trail
  let profile = state.profiles.find((p) => p.id === actor.id);
  const office = () => {
    if (!actor.office) throw Error("Office access required.");
  };
  // An approved bishop keeps acting between years; a new one acts once submitted.
  const verifiedBishop = () => {
    if (!profile?.bishopApproved && !submittedBishop(state, profile))
      throw Error("Submit your bishop registration first.");
  };
  const registration = () =>
    state.registrations.find(
      (r) => r.userId === (payload.userId || actor.id) && r.year === state.year,
    );
  // A bishop brought down or removed: his pastors are moved to another bishop first (4 Dec).
  const mustHaveNoPastors = (key) => {
    const left = pastorsUnderBishop(state, references, key);
    if (left.length) throw Error(`Move his ${left.length === 1 ? "pastor" : `${left.length} pastors`} to another bishop first (Move his pastors, on his record).`);
  };
  // Finishes a paid, unfinished sign-up as the member's own Submit would (8 Dec).
  // Returns true, or the reason it could not be finished (also kept on the record).
  const finishFor = (r) => {
    const member = state.profiles.find((p) => p.id === r.userId);
    const by = { id: r.userId, email: member?.email || r.data.email || "" };
    try {
      const done = applyAction(state, by, "submit", { ...r.data, consentedAt: r.data.consentedAt || now, photoConfirmed: true, [FINISH_ANYWAY]: true }, makeId, references);
      Object.assign(state, done);
      const after = state.registrations.find((x) => x.userId === r.userId && x.year === state.year);
      if (after) { after.finishedFor = actor.id === r.userId ? "auto" : actor.id; delete after.finishProblem; delete after.finishTriedAt; }
      return true;
    } catch (error) {
      r.finishProblem = error.message; r.finishTriedAt = now;
      return error.message;
    }
  };
  if (action === "save" || action === "submit") {
    // While sign-up is paused, nobody new may start or finish a registration;
    // people who already submitted keep full use of their account.
    const pause = pauseFor(state, payload.entrance);
    if (pause.closed && !state.registrations.some((x) => x.userId === actor.id && x.year === state.year && x.status !== "draft"))
      throw Error(pause.notice || SIGNUP_PAUSED);
    // Paid but not finished (8 Dec): the sign-up is finished even with a detail missing;
    // what is missing is kept and they are emailed to fill it in.
    const anyway = payload[FINISH_ANYWAY] === true;
    let missing = "";
    if (anyway) try { validateProfile(payload, actor.email, { catalog }); } catch (error) { missing = error.message; }
    const data = validateProfile(payload, actor.email, {
      draft: action === "save" || anyway,
      catalog,
    });
    const picked = data.referenceId || "";
    data.referenceId = ownRecord(references, state, data, actor.id);
    // Consent is collected on the review screen, so it is checked at submit only.
    if (action === "submit" && !data.consentedAt)
      throw Error("Please consent to the public listing before submitting.");
    if (action === "submit" && !data.photoConfirmed)
      throw Error(
        "Confirm your photo and required official attire before submitting.",
      );
    if (profile && profile.role !== data.role)
      throw Error("Contact the office to change your account role.");
    if (!profile) {
      profile = {
        id: actor.id,
        role: data.role,
        name: data.name,
        email: data.email,
        bishopApproved: false,
        referenceId: null,
      };
      state.profiles.push(profile);
    }
    let r = state.registrations.find(
      (r) => r.userId === actor.id && r.year === state.year,
    );
    if (r && r.status !== "draft")
      throw Error(
        "This year’s registration has already been submitted. Contact the office for corrections.",
      );
    profile.name = data.name;
    profile.organization = data.organization;
    if (!r) {
      r = {
        userId: actor.id,
        year: state.year,
        status: "draft",
        payment: "unpaid",
        amount: feesOf(state)[data.role],
        entrance: entranceOf(payload.entrance),
        createdAt: now,
      };
      state.registrations.push(r);
    }
    // An unpaid draft follows the displayed fee if the office changed it since
    // the draft was created. A verified payment keeps its original amount.
    if (r.payment === "unpaid") r.amount = feesOf(state)[data.role];
    checkBlocked(state, r, profile, data);
    r.data = data;
    // The record they chose but could not take by themselves: the office confirms it (14 Dec).
    if (picked && !data.referenceId && !(r.notSameAs || []).includes(picked) && overlayReferences(references, state).some((x) => x.id === picked && (x.role === data.role || promoted(x, data)))) r.possibleRecord = picked;
    // The exchange rates of the day they registered (2 Dec), for checking a receipt later.
    if (!r.quoteRates && payload.quoteRates) r.quoteRates = keptRates(payload.quoteRates);
    noteRecord(state, r, references);
    const kept = recordTitle(data.referenceId && overlayReferences(references, state).find((p) => p.id === data.referenceId), data);
    if (kept) r.data = { ...data, title: kept };
    r.updatedAt = now;
    r.status =
      action === "save"
        ? "draft"
        : data.role === "bishop"
          ? "pending"
          : "unclaimed";
    if (action === "submit") r.submittedAt = now;
    if (action === "submit") { if (missing) r.missingAtFinish = missing; else delete r.missingAtFinish; }
    // TEST (office, 21 Nov): a test account skips payment and is marked as a test.
    if (action === "submit" && isTestEmail(state, actor.email)) {
      r.testAccount = true;
      if (r.payment === "unpaid") { r.payment = "waived"; r.paymentMethod = "test"; r.amount = 0; }
    }
    // A bishop already in the original data is approved on the spot: the linked
    // record must be a bishop, unclaimed by another account, and carry the same
    // name. Everyone else waits in Approvals for the Archbishop.
    if (action === "submit" && data.role === "bishop" && !profile.bishopApproved && data.referenceId) {
      const ref = overlayReferences(references, state).find((x) => x.id === data.referenceId && x.role === "bishop");
      const taken = state.profiles.some((p) => p.id !== actor.id && p.referenceId === data.referenceId);
      if (ref && !taken && namesAlike(ref.name, data.name)) {
        profile.bishopApproved = true;
        profile.bishopDecision = null;
        profile.referenceId = data.referenceId;
        profile.approvedAt = now;
        profile.autoApproved = true;
        detail = { autoApproved: ref.name, referenceId: ref.id };
      }
    }
    // Only after the name check: the member's details then flow onto their original record, 30 minutes later.
    if (action === "submit") holdForPublic(state, r, null, null, now);
  } else if (action === "update") {
    // A member keeps their own details current after submitting; status and
    // payment are untouched and the record stays linked.
    const r = state.registrations.find(
      (x) => x.userId === actor.id && x.year === state.year,
    );
    if (!r || r.status === "draft") throw Error("Submit your registration first.");
    // Name, date of birth and gender are fixed after submission (the office can correct them); a different bishop re-runs the match.
    // Office, 27 Nov: members may correct their gender and date of birth.
    // Office, 19 Dec: and their name (a new surname after marriage); their record keeps its link.
    const firstName = payload.firstName === undefined ? r.data.firstName : String(payload.firstName).trim();
    const lastName = payload.lastName === undefined ? r.data.lastName : String(payload.lastName).trim();
    if (!firstName || !lastName) throw Error("Enter your first name and last name.");
    const data = validateProfile({ ...r.data, ...payload, role: r.data.role, dob: payload.dob || r.data.dob, gender: payload.gender || r.data.gender, firstName, lastName }, actor.email, { catalog });
    // A bishop's pastors follow his new name once it is public.
    if (data.role === "bishop" && data.name !== r.data.name && !r.renameFrom) r.renameFrom = state.overrides?.[r.data.referenceId]?.name || references.find((p) => p.id === r.data.referenceId)?.name || r.data.name;
    if (!data.photoConfirmed) throw Error("Confirm your photo before saving.");
    // Office, 12 Dec: the same bishop saved again (by his record or his account) is not a new bishop.
    const newBishop = data.role === "pastor" && data.bishopId && !sameBishop(state, data.bishopId, r.data.bishopId);
    if (newBishop) {
      for (const row of state.rosters) if (row.pastorId === r.userId) row.pastorId = null;
      r.holdMatch = false;
      // A new bishop confirms them afresh, and has a full week to do it (12 Dec).
      if (r.status === "confirmed") { r.status = "unclaimed"; r.claimWaitFrom = now; }
    }
    if (payload.photo && payload.photo !== r.data.photo && r.status === "confirmed") r.photoChangedAt = now; // the office re-checks a new photo on an approved person
    checkBlocked(state, r, profile, data);
    const previous = r.data;
    r.data = { ...data, referenceId: r.data.referenceId, bishopId: newBishop ? data.bishopId : r.data.bishopId };
    if (profile) {
      profile.name = data.name;
      profile.organization = data.organization;
      profile.bishopDecision = null;
    }
    if (r.resubmit) { r.resubmit = false; r.resubmittedAt = now; }
    r.updatedAt = now;
    delete r.missingAtFinish; // their details now pass in full (8 Dec)
    const wasData = source.registrations.find((x) => x.userId === actor.id && x.year === state.year)?.data || {};
    detail = Object.fromEntries(Object.keys(payload).filter((k) => k in r.data && JSON.stringify(r.data[k]) !== JSON.stringify(wasData[k])).map((k) => [k, r.data[k]]));
    holdForPublic(state, r, previous, Object.keys(payload), now, references);
  } else if (action === "approveBishop") {
    if (!actor.office && !isArchbishop(state, actor.id)) office(); // the office, or an Archbishop in good standing (22 Nov)
    const p = state.profiles.find((p) => p.id === payload.userId);
    const r = registration();
    if (!actor.office && (!newBishopWaiting(state, r) || payload.referenceId || payload.userId === actor.id)) throw Error("An Archbishop confirms new bishops only.");
    if (p?.role !== "bishop" || !r || r.status === "draft")
      throw Error("Select a submitted bishop registration.");
    if (
      payload.referenceId &&
      state.profiles.some(
        (p) => p.id !== payload.userId && p.referenceId === payload.referenceId,
      )
    )
      throw Error(
        "That bishop reference is already linked to another account.",
      );
    if (p.bishopApproved) throw Error("This bishop is already approved.");
    p.bishopApproved = true;
    p.bishopDecision = null;
    r.resubmit = false;
    p.referenceId = payload.referenceId || r.data.referenceId || null;
    if (payload.referenceId) r.data.referenceId = payload.referenceId; // the office's link is authoritative
    // Office, 19 Dec: a pastor on our records approved as a bishop: his record becomes a bishop's.
    const rec = p.referenceId && overlayReferences(references, state).find((x) => x.id === p.referenceId);
    if (promoted(rec, r.data)) {
      const o = state.overrides?.[rec.id] || {};
      state.overrides = { ...(state.overrides || {}), [rec.id]: { ...o, role: "bishop", title: r.data.title || "Bishop", bishop: "", _officeFields: [...new Set([...(o._officeFields || []), "role", "title", "bishop"])] } };
    }
  } else if (action === "reviewBishop") {
    if (!actor.office && !isArchbishop(state, actor.id)) office(); // the office, or an Archbishop in good standing (22 Nov)
    const p = state.profiles.find((p) => p.id === payload.userId);
    const r = registration();
    if (!actor.office && (!newBishopWaiting(state, r) || payload.referenceId || payload.userId === actor.id)) throw Error("An Archbishop confirms new bishops only.");
    if (p?.role !== "bishop" || !r || r.status === "draft")
      throw Error("Select a submitted bishop registration.");
    if (!["denied", "resubmit"].includes(payload.decision))
      throw Error("Choose deny or needs resubmission.");
    if (!String(payload.note || "").trim())
      throw Error("Tell the bishop why, in a sentence.");
    p.bishopApproved = false;
    p.bishopDecision = payload.decision;
    r.bishopNote = String(payload.note).trim();
    r.resubmit = payload.decision === "resubmit";
    r.reviewedAt = now;
  } else if (action === "addRoster") {
    verifiedBishop();
    if (
      !Array.isArray(payload.rows) ||
      !payload.rows.length ||
      payload.rows.length > 500
    )
      throw Error("Add between 1 and 500 pastors at a time.");
    for (const input of payload.rows) {
      const r = {
        name: String(input.name || "").trim(),
        dob: parseDob(input.dob),
        email: normalEmail(input.email),
        phone: String(input.phone || "").trim(),
      };
      if (!r.name || r.name.split(/\s+/).length < 2)
        throw Error(`“${r.name || "(blank)"}”: each pastor needs their full name.`);
      if (!r.dob)
        throw Error(`${r.name}: enter the date of birth as day/month/year, e.g. 14/03/1985.`);
      if (
        state.rosters.some(
          (x) =>
            x.bishopId === actor.id &&
            x.year === state.year &&
            x.status === "active" &&
            namesAlike(x.name, r.name) &&
            dobClose(x.dob, r.dob),
        )
      )
        continue; // already on this year's list (e.g. re-uploading an updated spreadsheet)
      // Office, 17 Nov: a pastor who has registered and been confirmed by another
      // bishop cannot be added to this bishop's list. The office can move them.
      const taken = state.registrations.find((x) => x.year === state.year && x.data?.role === "pastor" && x.status === "confirmed" && x.userId !== actor.id &&
        namesAlike(x.data.name, r.name) && dobClose(x.data.dob, r.dob) && bishopKeyed(state, x.data.bishopId)?.id !== actor.id);
      if (taken) {
        const owner = bishopKeyed(state, taken.data.bishopId);
        throw Error(`${r.name} is already registered and confirmed under ${owner?.name ? `Bishop ${owner.name}` : "another bishop"}. Please contact the office if this pastor should move to you.`);
      }
      state.rosters.push({
        ...r,
        id: makeId(),
        bishopId: actor.id,
        year: state.year,
        status: "active",
        pastorId: null,
        createdAt: now,
      });
    }
  } else if (action === "claim") {
    const r = registration();
    if (!r || r.status !== "unclaimed" || r.data.role !== "pastor")
      throw Error(
        "This registration is no longer Unclaimed. Refresh the page.",
      );
    // The bishop the pastor named may confirm them even when the spelling did
    // not resolve automatically; anyone else needs the office.
    const bishop =
      bishopKeyed(state, r.data.bishopId) ||
      (!actor.office &&
      submittedBishop(state, profile) &&
      namesAlike(profile.name, r.data.bishopName)
        ? profile
        : null);
    if (!bishop) throw Error("Assign a registered bishop first.");
    if (!actor.office && !profile?.bishopApproved) throw Error("Your bishop registration must be approved before you can confirm pastors.");
    if (!actor.office && bishop.id !== actor.id)
      throw Error(
        "Only the selected bishop or office can confirm this pastor.",
      );
    r.data.bishopId = bishopKey(bishop);
    r.holdMatch = false;
    let row = state.rosters.find(
      (x) =>
        x.id === payload.rosterId &&
        x.year === state.year &&
        x.bishopId === bishop.id &&
        x.status === "active" &&
        !x.pastorId,
    );
    if (payload.rosterId && !row)
      throw Error("That roster entry is no longer available.");
    // The pastor's line on the bishop's earlier list, if there is one, is used rather than a second line.
    if (!row) row = state.rosters.find((x) => x.year === state.year && x.bishopId === bishop.id && x.status === "active" && !x.pastorId && namesAlike(x.name, r.data.name) && (!x.dob || !r.data.dob || dobClose(x.dob, r.data.dob))) || null;
    if (!row) {
      row = {
        id: makeId(),
        bishopId: bishop.id,
        year: state.year,
        name: r.data.name,
        dob: r.data.dob,
        email: r.data.email,
        phone: r.data.phone,
        church: r.data.church,
        status: "active",
      };
      state.rosters.push(row);
    }
    row.pastorId = r.userId;
    row.confirmedBy = actor.id;
    row.confirmedAt = now;
    // The bishop who confirms a pastor becomes their bishop everywhere (17 Nov),
    // even if our list had them under someone else.
    const pastorRef = r.data.referenceId || state.profiles.find((p) => p.id === r.userId)?.referenceId;
    const bishopName = (bishop.referenceId && overlayReferences(references, state).find((p) => p.id === bishop.referenceId)?.name) || bishop.name;
    if (pastorRef && bishopName) {
      const owned = new Set([...(state.overrides?.[pastorRef]?._officeFields || []), 'bishop']);
      state.overrides = { ...(state.overrides || {}), [pastorRef]: { ...(state.overrides?.[pastorRef] || {}), bishop: bishopName, _officeFields: [...owned] } };
      detail = { pastor: r.data.name, bishop: bishopName };
    }
  } else if (action === "declinePastor") {
    // The bishop a pastor named says they are not theirs (17 Nov): the pastor
    // goes back to the office, which can assign the right bishop.
    const r = registration();
    if (!r || r.data.role !== "pastor" || r.status !== "unclaimed") throw Error("This pastor is no longer waiting. Refresh the page.");
    const named = bishopKeyed(state, r.data.bishopId);
    if (!actor.office && named?.id !== actor.id && !(submittedBishop(state, profile) && namesAlike(profile?.name, r.data.bishopName))) throw Error("Only the bishop this pastor named can do this.");
    r.declinedBy = [...new Set([...(r.declinedBy || []), actor.id])];
    r.declinedBishop = r.data.bishopName || named?.name || "";
    r.data.bishopId = "";
    r.data.bishopName = "";
    detail = { pastor: r.data.name, declined: r.declinedBishop };
  } else if (action === "assignBishop") {
    office();
    const r = registration();
    if (!r || r.data.role !== "pastor" || r.status !== "unclaimed")
      throw Error("Select an Unclaimed pastor.");
    if (!bishopKeyed(state, payload.bishopId))
      throw Error("Select a registered bishop.");
    r.data.bishopId = payload.bishopId;
  } else if (action === "linkReference") {
    const row = state.rosters.find(
      (r) => r.id === payload.rosterId && r.year === state.year,
    );
    if (!row || row.status !== "active")
      throw Error("This annual list entry is not active.");
    if (!actor.office && row.bishopId !== actor.id)
      throw Error(
        "Only the supervising bishop or office can confirm this entry.",
      );
    const id = String(payload.referenceId || "");
    if (references.length) {
      const ref = overlayReferences(references, state).find((x) => x.id === id);
      if (!ref || ref.role !== "pastor" || !namesAlike(ref.name, row.name)) throw Error("That record does not carry this pastor’s name.");
    }
    if (!/^[A-Z][A-Za-z0-9-]+$/.test(id))
      throw Error("Choose the pastor to confirm.");
    if (
      state.rosters.some(
        (r) =>
          r.id !== row.id &&
          r.year === state.year &&
          r.status === "active" &&
          r.referenceId === id,
      )
    )
      throw Error(
        "That person is already confirmed for another pastor this year.",
      );
    row.referenceId = id;
    row.referenceConfirmedBy = actor.id;
    row.referenceConfirmedAt = now;
  } else if (action === "removeRoster") {
    const r = state.rosters.find(
      (r) => r.id === payload.id && r.year === state.year,
    );
    if (!r || r.status !== "active")
      throw Error("This roster entry is not active.");
    if (!actor.office && r.bishopId !== actor.id)
      throw Error(
        "Only the supervising bishop or office can update this entry.",
      );
    if (
      !["Transferred", "Resigned", "Dismissed", "Other"].includes(
        payload.reason,
      )
    )
      throw Error("Choose a reason.");
    if (payload.reason === "Other" && !String(payload.note || "").trim())
      throw Error("Explain the removal reason.");
    r.status = "removed";
    r.reason = payload.reason;
    r.note = String(payload.note || "").trim();
    r.removedAt = now;
  } else if (action === "carryRoster") {
    verifiedBishop();
    const rows = state.rosters.filter(
      (r) =>
        r.bishopId === actor.id &&
        r.year === state.year - 1 &&
        r.status === "active",
    );
    for (const r of rows) {
      if (
        !state.rosters.some(
          (x) =>
            x.bishopId === actor.id &&
            x.year === state.year &&
            normalName(x.name) === normalName(r.name) &&
            normalEmail(x.email) === normalEmail(r.email) &&
            normalPhone(x.phone) === normalPhone(r.phone),
        )
      )
        state.rosters.push({
          ...r,
          id: makeId(),
          year: state.year,
          pastorId: null,
          confirmedAt: null,
          confirmedBy: null,
          createdAt: now,
        });
    }
  } else if (action === "payment") {
    const r = state.registrations.find(
      (r) => r.userId === actor.id && r.year === state.year,
    );
    // Proof is sent during onboarding, before the office confirms anyone.
    if (!r || r.status === "denied")
      throw Error("Submit your registration before sending payment.");
    if (r.payment === "verified")
      throw Error("This payment has already been verified.");
    if (!payload.nonrefundable || !payload.proof)
      throw Error(
        "Upload payment proof and acknowledge that the commitment is non-refundable.",
      );
    // The mobile-money Transaction ID ties the screenshot to a line on the
    // office's MoMo statement; one ID can only ever pay for one person.
    const transactionId = String(payload.transactionId || "").trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9 ./_-]{3,79}$/.test(transactionId))
      throw Error("Enter the Transaction ID or bank transfer reference from your receipt (at least 4 characters).");
    if (
      state.registrations.some(
        (x) => x.userId !== r.userId && x.transactionId === transactionId,
      )
    )
      throw Error("This Transaction ID has already been used for another registration.");
    r.payment = "pending";
    r.proof = payload.proof;
    r.transactionId = transactionId;
    r.paymentMethod = payload.method === 'bank' ? 'bank' : payload.method === 'app' ? 'app' : 'momo';
    r.receiptCheck = payload.receiptCheck && ['receipt', 'unclear'].includes(payload.receiptCheck.verdict) ? { verdict: payload.receiptCheck.verdict, reason: String(payload.receiptCheck.reason || '').slice(0, 300) } : null;
    r.nonrefundableAt = now;
    r.paymentSubmittedAt = now;
    // Office, 2 Dec: confirmed at once when the receipt's amount and date agree, the
    // transaction number is long enough and new, and the same receipt was not sent before.
    // Otherwise it waits for the office with the reasons (Review > Payments, To do).
    if (payload.proofHash) r.proofHash = String(payload.proofHash);
    if (typeof payload.receiptText === "string" && r.receiptCheck?.verdict === "receipt") {
      const check = checkReceipt({ text: payload.receiptText, transactionId, usd: r.amount, rates: payload.rates, ratesThen: r.quoteRates, startedAt: r.createdAt, sentAt: Date.parse(now),
        sameReceiptBefore: Boolean(r.proofHash && state.registrations.some((x) => x.userId !== r.userId && x.proofHash === r.proofHash)), aiSigns: String(payload.receiptAi || '') });
      r.receiptProblems = check.problems;
      if (check.ok) { r.payment = "verified"; r.paymentAutoVerified = true; r.paymentReviewedAt = now; }
    } else if (typeof payload.receiptText === "string") {
      r.receiptProblems = ["The receipt could not be read clearly enough to check it automatically."];
    }
  } else if (action === "recheckReceipt") {
    // Office, 12 Dec: a receipt still waiting for the office is checked again, once, with the
    // rules as they are now (Mobile Money wording). Only the server does this.
    const r = state.registrations.find((x) => x.userId === payload.userId && x.year === state.year);
    if (!r || r.payment !== "pending" || !r.proof || r.paymentReviewedAt) throw Error("Nothing to check.");
    r.receiptRecheckedAt = now;
    r.receiptCheck = payload.receiptCheck && ['receipt', 'unclear'].includes(payload.receiptCheck.verdict) ? { verdict: payload.receiptCheck.verdict, reason: String(payload.receiptCheck.reason || '').slice(0, 300) } : r.receiptCheck;
    if (typeof payload.receiptText === "string" && r.receiptCheck?.verdict === "receipt") {
      const check = checkReceipt({ text: payload.receiptText, transactionId: r.transactionId, usd: r.amount, rates: payload.rates, ratesThen: r.quoteRates, startedAt: r.createdAt, sentAt: Date.parse(r.paymentSubmittedAt || now),
        sameReceiptBefore: Boolean(r.proofHash && state.registrations.some((x) => x.userId !== r.userId && x.proofHash === r.proofHash)), aiSigns: String(payload.receiptAi || '') });
      r.receiptProblems = check.problems;
      if (check.ok) { r.payment = "verified"; r.paymentAutoVerified = true; r.paymentReviewedAt = now; }
    }
    detail = { verified: r.payment === "verified" };
  } else if (action === "recordPaystack") {
    // Only the server calls this, after Paystack confirmed the reference.
    const r = state.registrations.find(
      (r) => r.userId === actor.id && r.year === state.year,
    );
    // A draft saved on the payment step is enough: the fee is fixed per role.
    if (!r || r.status === "denied")
      throw Error("Start your registration before paying.");
    if (r.payment === "verified")
      throw Error("This payment has already been verified.");
    if (
      state.registrations.some((x) => x.paystackReference === payload.reference)
    )
      throw Error("This payment reference has already been used.");
    if (!(Number(payload.amount) >= Number(payload.expectedMinor)))
      throw Error("The amount paid is less than the annual commitment.");
    r.payment = "verified";
    r.paymentMethod = "paystack";
    r.paystackReference = String(payload.reference);
    r.paystackAmount = Number(payload.amount);
    r.paystackCurrency = String(payload.currency || "");
    detail = { amount: Number(payload.amount), currency: r.paystackCurrency };
    r.nonrefundableAt = now;
    r.paymentSubmittedAt = now;
    r.paymentReviewedAt = now;
  } else if (action === "linkRecord" || action === "notSamePerson") {
    // The office settles a possible duplicate: the same person (their registration
    // goes onto the listed record, which keeps our photo) or two different people.
    office();
    const r = registration();
    if (!r || r.status === "draft") throw Error("Select a submitted registration.");
    if (action === "notSamePerson") { r.possibleRecord = ""; r.notSameAs = [...new Set([...(r.notSameAs || []), payload.referenceId].filter(Boolean))]; }
    else {
      const id = payload.referenceId || r.possibleRecord;
      if (!id || !(references || []).some((p) => p.id === id)) throw Error("Choose the listed record.");
      if (recordTaken(state, id, r.userId)) throw Error("Someone else has already registered on that record."); // one record, one person (14 Dec)
      r.data = { ...r.data, referenceId: id };
      r.possibleRecord = "";
      const p = state.profiles.find((x) => x.id === r.userId);
      if (p) p.referenceId = id;
      // A bishop on our records is confirmed once linked, as on signing up (22 Nov).
      const rec = (references || []).find((x) => x.id === id);
      if (p && r.data.role === "bishop" && rec?.role === "bishop" && !p.bishopApproved && p.bishopDecision !== "denied") { p.bishopApproved = true; p.approvedAt = now; p.autoApproved = true; }
      syncReference(state, r);
      detail = { linked: id };
    }
  } else if (action === "choosePhoto") {
    office();
    const r = registration();
    if (!r || r.status === "draft") throw Error("Select a submitted registration.");
    // Back to the automatic edit, or a fresh edit (19 Nov): the office's own choice is cleared.
    if (payload.source === "edited" || payload.source === "again") {
      r.displayPhoto = undefined; r.photoByOffice = false;
      if (payload.source === "again") { r.autoPhoto = ""; r.autoPhotoSource = ""; r.autoPhotoGroup = ""; r.autoPhotoTries = 0; r.autoPhotoFailed = false; r.autoPhotoOk = false; r.autoPhotoNote = ""; r.autoPhotoError = ""; }
      detail = { photo: payload.source === "again" ? "edit again" : "edited photo" };
    } else {
    if (!["upload", "reference"].includes(payload.source))
      throw Error("Choose the uploaded photo or the existing one.");
    if (payload.source === "reference" && !r.data.referenceId)
      throw Error("This registration is not linked to an existing record.");
    r.displayPhoto = payload.source;
    r.photoByOffice = true; // the office's own choice, kept until it changes it
    }
  } else if (action === "reviewPayment") {
    office();
    const r = registration();
    if (r?.payment !== "pending")
      throw Error("Select a payment awaiting verification.");
    if (!["verified", "rejected"].includes(payload.result))
      throw Error("Choose a payment decision.");
    if (payload.result === "rejected" && !String(payload.note || "").trim())
      throw Error("Explain why the payment proof needs replacement.");
    r.payment = payload.result;
    r.paymentNote = String(payload.note || "");
    r.paymentReviewedAt = now;
  } else if (action === "officeEdit") {
    // The office corrects any detail of any registration; the change is recorded.
    office();
    const r = registration();
    if (!r) throw Error("Select a registration.");
    const EDITABLE = ["firstName", "lastName", "title", "gender", "organization", "denomination", "church", "yearAppointed", "yearOrdained", "yearConsecrated", "phone", "dob", "country", "city", "email", "bishopId", "bishopFirstName", "bishopLastName", "referenceId", "photo", "role"];
    for (const k of ["yearAppointed", "yearOrdained", "yearConsecrated"]) if (payload.data?.[k] && !/^(19|20)\d{2}$/.test(String(payload.data[k]).trim())) throw Error("Enter a four-digit year or leave it blank.");
    const incoming = Object.fromEntries(Object.entries(payload.data || {}).filter(([k, v]) => EDITABLE.includes(k) && v !== undefined));
    const merged = { ...r.data, ...incoming };
    if (!["bishop", "pastor"].includes(merged.role)) throw Error("Choose Bishop or Pastor.");
    if (r.data.role === "bishop" && merged.role === "pastor") { const who = state.profiles.find((p) => p.id === r.userId); if (who) mustHaveNoPastors(bishopKey(who)); }
    const data = validateProfile(merged, merged.email || r.data.email, { draft: true, catalog });
    if (incoming.phone && !data.phone) throw Error("Enter the WhatsApp number with its country code.");
    detail = Object.fromEntries(Object.keys(incoming).filter((k) => JSON.stringify(r.data[k] ?? "") !== JSON.stringify(data[k] ?? "")).map((k) => [k, [r.data[k] ?? "", data[k] ?? ""]]));
    const oldName = state.overrides?.[r.data.referenceId]?.name || references.find(p => p.id === r.data.referenceId)?.name || r.data.name;
    r.data = { ...data, consentedAt: r.data.consentedAt, photoConfirmed: true, referenceId: data.referenceId || r.data.referenceId || "", bishopId: data.bishopId || r.data.bishopId || "", photoCheck: incoming.photo !== undefined && incoming.photoCheck === undefined ? null : data.photoCheck };
    if (incoming.photo !== undefined) { r.displayPhoto = 'upload'; r.photoByOffice = true; } // the office uploaded it
    r.updatedAt = now;
    const p = state.profiles.find((x) => x.id === r.userId);
    if (p) { p.name = data.name; p.organization = data.organization; p.role = data.role; if (incoming.referenceId !== undefined) p.referenceId = data.referenceId || ""; }
    if (incoming.denomination !== undefined || incoming.role !== undefined) officeMovedRecord(r);
    syncReference(state, r, { byOffice: true, changed: Object.keys(incoming) });
    if (data.role === 'bishop') renameOverseer(state, references, oldName, state.overrides?.[r.data.referenceId]?.name || oldName);
  } else if (action === "setStatus") {
    office();
    const r = registration();
    if (!r || r.status === "draft") throw Error("Select a submitted registration.");
    const p = state.profiles.find((x) => x.id === r.userId);
    detail = { status: [r.status, payload.status] };
    if (r.data.role === "bishop") {
      if (!["confirmed", "pending", "denied"].includes(payload.status)) throw Error("A bishop can be confirmed, pending or denied.");
      p.bishopApproved = payload.status === "confirmed";
      p.bishopDecision = payload.status === "denied" ? "denied" : null;
      r.resubmit = false;
      if (payload.status === "confirmed") { p.approvedAt = now; if (!p.referenceId && r.data.referenceId) p.referenceId = r.data.referenceId; }
    } else {
      if (!["confirmed", "unclaimed", "removed"].includes(payload.status)) throw Error("A pastor can be confirmed, unclaimed or removed.");
      const mine = state.rosters.filter((x) => x.year === r.year && x.pastorId === r.userId);
      if (payload.status === "confirmed") {
        r.holdMatch = false;
        const bishop = bishopKeyed(state, r.data.bishopId);
        if (!bishop) throw Error("Give this pastor a registered bishop first.");
        if (!mine.some((x) => x.status === "active")) {
          const row = mine[0] || { id: makeId(), bishopId: bishop.id, year: state.year, name: r.data.name, dob: r.data.dob, email: r.data.email, phone: r.data.phone, status: "active" };
          if (!mine[0]) state.rosters.push(row);
          row.status = "active"; row.reason = undefined; row.note = undefined; row.pastorId = r.userId; row.confirmedBy = actor.id; row.confirmedAt = now;
        }
      } else if (payload.status === "unclaimed") {
        // Unlink and hold: automatic matching must not re-link them until someone confirms by hand.
        for (const x of mine) { x.pastorId = null; }
        r.holdMatch = true;
      } else {
        for (const x of mine.filter((x) => x.status === "active")) { x.status = "removed"; x.reason = "Other"; x.note = String(payload.note || "Set by the office"); x.removedAt = now; x.removedBy = actor.id; }
        if (!mine.length) throw Error("This pastor is not on any list to remove from.");
      }
    }
  } else if (action === "markPaid") {
    // Fee received some other way (cash, transfer) or a payment mark undone.
    office();
    const r = registration();
    // Office, 8 Dec: a sign-up not finished yet can be marked paid too (then finished for them).
    if (!r) throw Error("Select a registration.");
    if (r.paymentMethod === "paystack" && r.payment === "verified" && payload.paid === false)
      throw Error("A Paystack payment cannot be marked unpaid; refund it in Paystack instead.");
    detail = { payment: [r.payment, payload.paid ? "verified" : "unpaid"] };
    if (payload.paid) {
      r.payment = "verified"; r.paymentMethod = "manual"; r.paymentNote = String(payload.note || "").trim(); r.paymentReviewedAt = now; r.paymentSubmittedAt = r.paymentSubmittedAt || now; r.nonrefundableAt = r.nonrefundableAt || now;
      // Office, 8 Dec: once paid, an unfinished sign-up is finished at once.
      if (r.status === "draft") detail.finished = finishFor(r);
    } else {
      r.payment = "unpaid"; r.paymentMethod = ""; r.paymentNote = String(payload.note || "").trim(); r.paymentReviewedAt = now;
    }
  } else if (action === "officeSubmit" || action === "autoFinish") {
    // Office, 8 Dec: someone who paid but never pressed the final Submit (Bishop Morrison
    // Addo). The sign-up is finished for them, exactly as their own Submit would. autoFinish
    // is the server's own check (never from a browser); a problem is noted, not thrown.
    if (action === "officeSubmit") office();
    const r = registration();
    if (!r || r.status !== "draft") throw Error("Select a sign-up that is not finished.");
    if (r.payment !== "verified") throw Error("Their payment is not in yet. Mark it paid first, or wait for Paystack to confirm it.");
    const done = finishFor(r);
    if (action === "officeSubmit" && done !== true) throw Error(done);
    detail = { finishedFor: r.data.name, finished: done };
  } else if (action === "setVisibility") {
    office();
    const r = registration();
    if (!r) throw Error("Select a registration.");
    r.hidden = payload.hidden === true;
    detail = { hidden: [!payload.hidden, Boolean(payload.hidden)] };
  } else if (action === "deleteRegistration") {
    // Removes this year's registration; the person keeps their account and can register again.
    office();
    const r = registration();
    if (!r) throw Error("Select a registration.");
    state.registrations = state.registrations.filter((x) => x !== r);
    for (const x of state.rosters) if (x.pastorId === r.userId) x.pastorId = null;
    const p = state.profiles.find((x) => x.id === r.userId);
    if (p && r.data.role === "bishop") { p.bishopApproved = false; p.bishopDecision = null; }
    detail = { deleted: r.data.name };
  } else if (action === "addPerson") {
    // A person the office puts on the roll directly, without them registering.
    office();
    const d = payload.data || {};
    if (!["bishop", "pastor"].includes(d.role)) throw Error("Choose Bishop or Pastor.");
    const id = `manual:${makeId()}`;
    const data = validateProfile({ ...d, photoConfirmed: true }, d.email || `${id}@manual.invalid`, { draft: true, catalog });
    if (!data.firstName || !data.lastName) throw Error("Enter the person’s first and last names.");
    if (d.role === "pastor" && data.bishopId && !bishopKeyed(state, data.bishopId)) throw Error("Choose a registered bishop, or leave the bishop empty.");
    state.profiles.push({ id, email: data.email, role: d.role, name: data.name, organization: data.organization, bishopApproved: d.role === "bishop", referenceId: "", manual: true, createdAt: now });
    state.registrations.push({ userId: id, year: state.year, status: "confirmed", payment: "waived", amount: 0, manual: true, data: { ...data, photoConfirmed: true }, createdAt: now, submittedAt: now, updatedAt: now });
    detail = { added: data.name };
  } else if (action === "editRoster") {
    const row = state.rosters.find((x) => x.id === payload.id && x.year === state.year);
    if (!row) throw Error("Select a list entry.");
    if (!actor.office && row.bishopId !== actor.id) throw Error("Only the supervising bishop or office can edit this entry.");
    const name = String(payload.name ?? row.name).trim().replace(/\s+/g, " ");
    if (name.split(" ").length < 2) throw Error("Enter the pastor’s full name.");
    const dob = payload.dob === undefined ? row.dob : parseDob(payload.dob);
    if (payload.dob !== undefined && !dob) throw Error("Enter the date of birth as day/month/year.");
    detail = { name: [row.name, name], dob: [row.dob, dob] };
    row.name = name; row.dob = dob;
    if (payload.email !== undefined) row.email = normalEmail(payload.email);
    if (payload.phone !== undefined) row.phone = String(payload.phone || "").trim();
    row.editedAt = now; row.editedBy = actor.id;
  } else if (action === "restoreRoster") {
    const row = state.rosters.find((x) => x.id === payload.id && x.year === state.year);
    if (!row || row.status === "active") throw Error("Select a removed list entry.");
    if (!actor.office && row.bishopId !== actor.id) throw Error("Only the supervising bishop or office can restore this entry.");
    row.status = "active"; row.reason = undefined; row.note = undefined; row.restoredAt = now; row.restoredBy = actor.id;
    detail = { restored: row.name };
  } else if (action === "moveRoster") {
    office();
    const row = state.rosters.find((x) => x.id === payload.id && x.year === state.year);
    if (!row) throw Error("Select a list entry.");
    const target = bishopKeyed(state, payload.bishopId);
    if (!target) throw Error("Choose a registered bishop to move this pastor to.");
    detail = { bishopId: [row.bishopId, target.id] };
    row.bishopId = target.id; row.movedAt = now; row.movedBy = actor.id;
    const reg = row.pastorId && state.registrations.find((x) => x.userId === row.pastorId && x.year === state.year);
    if (reg) reg.data.bishopId = bishopKey(target);
  } else if (action === "movePastors") {
    // Office: pastors to other bishops, one bishop for all or a different one for each.
    office();
    const moves = Array.isArray(payload.moves) ? payload.moves : [];
    if (!moves.length) throw Error("Choose the pastors to move.");
    const moved = [];
    for (const m of moves) {
      const id = String(m?.id || "");
      const person = pastorsWithBishops(state, references).find((p) => p.id === id) || (id.startsWith("new:") && state.registrations.find((r) => r.userId === id.slice(4) && r.year === state.year && r.data?.role === "pastor") ? { id, name: state.registrations.find((r) => r.userId === id.slice(4) && r.year === state.year).data.name, bishopName: "" } : null);
      if (!person) throw Error("One of these pastors could not be found. Refresh and try again.");
      const target = bishopTarget(state, references, m.to);
      if (!target) throw Error(`Choose the bishop who takes ${person.name}.`);
      if (target.key === person.bishopKey) continue;
      movePastor(state, references, id, target, actor, now);
      for (const t of state.transfers || []) if (t.status === "waiting" && t.personId === id) Object.assign(t, { status: "closed", decidedBy: actor.id, decidedAt: now, note: "Moved by the office" });
      moved.push({ id, name: person.name, from: person.bishopName || "", to: target.name, toKey: target.key });
    }
    detail = { moved };
  } else if (action === "requestPastors") {
    // A bishop asks for pastors who are under another bishop (4 Dec).
    verifiedBishop();
    if (!profile?.bishopApproved) throw Error("You can ask for pastors once the office has approved you as a bishop.");
    const me = bishopTarget(state, references, bishopKey(profile));
    if (!me) throw Error("Your bishop record could not be found. Contact the office.");
    const ids = [...new Set((payload.ids || []).map(String))];
    if (!ids.length) throw Error("Choose the pastors you are asking for.");
    if (ids.length > 200) throw Error("Ask for up to 200 pastors at a time.");
    const all = new Map(pastorsWithBishops(state, references).map((p) => [p.id, p]));
    state.transfers = state.transfers || [];
    const requested = [];
    for (const id of ids) {
      const p = all.get(id);
      if (!p) throw Error("One of these pastors could not be found. Refresh and try again.");
      if (p.bishopKey === me.key) continue;
      if (state.transfers.some((t) => t.status === "waiting" && t.personId === id && t.toKey === me.key)) continue;
      const from = p.bishopKey ? bishopTarget(state, references, p.bishopKey) : null;
      const t = { id: makeId(), year: state.year, personId: id, personName: p.name, personTitle: p.title, personPhoto: p.photo || "", personImage: p.image || "", fromKey: from?.key || "", fromName: from?.name || p.bishopName || "", fromAccount: from?.accountId || null, toKey: me.key, toName: me.name, toAccount: actor.id, note: String(payload.note || "").trim().slice(0, 500), at: now, status: "waiting" };
      state.transfers.push(t);
      requested.push({ id: t.id, personId: id, name: p.name, fromKey: t.fromKey, fromName: t.fromName, fromAccount: t.fromAccount });
    }
    if (!requested.length) throw Error("These pastors are already under you or already asked for.");
    detail = { requested };
  } else if (action === "answerTransfer") {
    // The pastors' bishop agrees or declines; the office may decide for him at any time.
    const ids = new Set((payload.ids || []).map(String));
    const list = (state.transfers || []).filter((t) => ids.has(t.id));
    if (!list.length) throw Error("Choose a request.");
    const approve = payload.approve === true;
    const moved = [], declined = [];
    for (const t of list) {
      if (!actor.office && t.fromAccount !== actor.id) throw Error("Only the pastor's bishop or the office can answer this request.");
      if (t.status !== "waiting") throw Error(`The request for ${t.personName} was already answered.`);
      Object.assign(t, { decidedBy: actor.id, decidedAt: now, decidedAs: actor.office ? "office" : "bishop" });
      if (!approve) { t.status = "declined"; declined.push({ id: t.personId, name: t.personName, toName: t.toName, toAccount: t.toAccount }); continue; }
      const p = pastorsWithBishops(state, references).find((x) => x.id === t.personId);
      const target = bishopTarget(state, references, t.toKey);
      // Someone else moved this pastor meanwhile: the request no longer applies.
      if (!p || !target || (p.bishopKey || "") !== (t.fromKey || "")) { t.status = "outdated"; continue; }
      movePastor(state, references, t.personId, target, actor, now);
      t.status = "approved";
      for (const o of state.transfers) if (o !== t && o.status === "waiting" && o.personId === t.personId) Object.assign(o, { status: "closed", decidedBy: actor.id, decidedAt: now, note: `Moved to ${target.name}` });
      moved.push({ id: t.personId, name: t.personName, from: t.fromName, to: target.name, toKey: target.key, toAccount: t.toAccount });
    }
    detail = { moved, declined };
  } else if (action === "cancelTransfer") {
    const ids = new Set((payload.ids || []).map(String));
    const list = (state.transfers || []).filter((t) => ids.has(t.id) && t.status === "waiting");
    if (!list.length) throw Error("Choose a request.");
    for (const t of list) {
      if (!actor.office && t.toAccount !== actor.id) throw Error("Only the bishop who asked, or the office, can withdraw this request.");
      Object.assign(t, { status: "withdrawn", decidedBy: actor.id, decidedAt: now });
    }
    detail = { withdrawn: list.length };
  } else if (action === "hideReference") {
    office();
    const id = String(payload.referenceId || "");
    if (!id) throw Error("Select a record.");
    state.hidden = (state.hidden || []).filter((x) => x !== id);
    if (payload.hidden) state.hidden.push(id);
    detail = { hidden: [!payload.hidden, Boolean(payload.hidden)] };
  } else if (action === "editReference") {
    office();
    const id = String(payload.referenceId || "");
    if (!id) throw Error("Select a record.");
    const fields = Object.fromEntries(Object.entries(payload.fields || {}).filter(([k]) => REFERENCE_FIELDS.includes(k) || k === 'orderGroup').map(([k, v]) => [k, String(v ?? "").trim()]));
    if (fields.name !== undefined && fields.name.split(/\s+/).length < 2) throw Error("Enter the full name.");
    if (fields.role !== undefined && !["bishop", "pastor"].includes(fields.role)) throw Error("Choose Bishop or Pastor.");
    if (fields.gender && !["male", "female"].includes(fields.gender)) throw Error("Select male or female.");
    if (fields.dob && (!/^\d{4}-\d{2}-\d{2}$/.test(fields.dob) || !Number.isFinite(Date.parse(fields.dob)) || new Date(fields.dob).toISOString().slice(0, 10) !== fields.dob || fields.dob < "1900-01-01" || fields.dob >= new Date().toISOString().slice(0, 10))) throw Error("Enter a valid date of birth in the past.");
    for (const k of ["yearAppointed", "yearOrdained", "yearConsecrated"]) if (fields[k] && !/^(19|20)\d{2}$/.test(fields[k])) throw Error("Enter a four-digit year or leave it blank.");
    const previous = overlayReferences(references, state).find(p => p.id === id);
    if (previous?.role === 'bishop' && fields.role === 'pastor') mustHaveNoPastors(id);
    const owned = officeFields(state, id);
    for (const k of Object.keys(fields)) if (k !== 'photo') owned.add(k);
    state.overrides = { ...(state.overrides || {}), [id]: { ...((state.overrides || {})[id] || {}), ...fields, _officeFields: [...owned], deleted: false } };
    const extra = (state.extraReferences || []).find((x) => x.id === id);
    if (extra) Object.assign(extra, fields);
    // Keep linked profiles and submissions consistent with the office's correction.
    const linked = new Set(state.profiles.filter(p => p.referenceId === id).map(p => p.id));
    for (const r of state.registrations.filter(r => r.data.referenceId === id || linked.has(r.userId))) {
      for (const [k, v] of Object.entries(fields)) if (!['bishop', 'group', 'yearAppointed', 'yearOrdained', 'yearConsecrated'].includes(k)) r.data[k === 'branch' ? 'church' : k] = v;
      if (fields.name !== undefined) { const words = fields.name.split(/\s+/); r.data.firstName = words.slice(0, -1).join(' '); r.data.lastName = words.at(-1); }
      if (fields.photo !== undefined) { r.displayPhoto = 'upload'; r.photoByOffice = true; r.data.photoCheck = null; }
      if (fields.denomination !== undefined || fields.role !== undefined) officeMovedRecord(r);
      r.updatedAt = now;
    }
    for (const p of state.profiles.filter(p => linked.has(p.id))) {
      for (const k of ['name', 'organization', 'role']) if (fields[k] !== undefined) p[k] = fields[k];
    }
    if (previous?.role === 'bishop' && fields.name) renameOverseer(state, references, previous.name, fields.name);
    detail = fields;
  } else if (action === 'faceMatch') {
    // Office, 14 Dec: two records the face check found alike are not the same person.
    office();
    const m = (state.faceMatches || []).find((x) => x.a === payload.a && x.b === payload.b);
    if (!m) throw Error('That match could not be found.');
    if (payload.status !== 'different') throw Error('Choose a decision.');
    state.faceMatches = state.faceMatches.map((x) => x === m ? { ...x, status: 'different', decidedAt: now } : x);
    detail = { a: m.a, b: m.b, status: 'different' };
  } else if (action === 'reviewPhoto') {
    office();
    const id = String(payload.referenceId || '');
    const person = directoryPeople({ ...state, hidden: [] }, references).find(p => p.id === id);
    const photo = person?.photo ? `upload:${person.photo}` : person?.image ? `image:${person.image}` : '';
    if (!photo || person.role !== 'pastor') throw Error('Select a pastor with a photo.');
    if (!['ok', 'replace'].includes(payload.status)) throw Error('Choose a photo review decision.');
    const codes = [...new Set(payload.codes || [])].filter(c => ['LOW','TIGHT','FAR','STRETCH','DIRECTION','EYES','CASUAL','TIE','BG','BGCOLOUR','WDRESS','UNREVIEWED','OFFICE'].includes(c));
    if (payload.status === 'replace' && !codes.length) throw Error('Choose a reason to replace this photo.');
    state.photoReviews = { ...(state.photoReviews || {}), [id]: { photo, status: payload.status, codes, at: now } };
    detail = { status: payload.status, codes };
  } else if (action === "deleteReference") {
    office();
    const id = String(payload.referenceId || "");
    if (!id) throw Error("Select a record.");
    if (payload.deleted !== false) mustHaveNoPastors(id);
    state.overrides = { ...(state.overrides || {}), [id]: { ...((state.overrides || {})[id] || {}), deleted: payload.deleted !== false } };
    if (payload.deleted === false) delete state.overrides[id].deleted;
    detail = { deleted: payload.deleted !== false };
  } else if (action === "addReference") {
    office();
    const d = payload.fields || {};
    const name = String(d.name || "").trim().replace(/\s+/g, " ");
    if (name.split(" ").length < 2) throw Error("Enter the full name.");
    if (!["bishop", "pastor"].includes(d.role)) throw Error("Choose Bishop or Pastor.");
    const id = `X${makeId().replace(/-/g, "").slice(0, 10)}`;
    state.extraReferences = [...(state.extraReferences || []), { id, role: d.role, name, title: String(d.title || (d.role === "bishop" ? "Bishop" : "Pastor")), organization: String(d.organization || ""), denomination: String(d.denomination || ""), denominationLogo: "", city: String(d.city || ""), country: String(d.country || ""), branch: String(d.branch || ""), image: String(d.image || ""), photo: String(d.photo || ""), email: "", phone: "", ...(d.role === "pastor" && d.bishop ? { bishop: String(d.bishop) } : {}) }];
    detail = { added: name, id };
  } else if (action === "groupDenomination") {
    // Office, 13 Dec: a chairman (or the office) adds a denomination, corrects its name or
    // changes its logo. A new name follows everywhere it is used; nothing is removed.
    office();
    const cat = structuredClone(catalogOf(state));
    const name = String(payload.name || "").trim(), group = String(payload.group || "");
    if (!name || name.length > 120) throw Error("Enter the denomination's name.");
    const orgOf = (den) => Object.keys(cat.denominations || {}).find((o) => (cat.denominations[o] || []).includes(den));
    if (payload.op === "add") {
      if (orgOf(name)) throw Error(`${name} is already a denomination.`);
      // In the organisation (and the sign-up group) where the group's other denominations are.
      const others = Object.entries(state.chairDenominations || {}).filter(([, g]) => g === group).map(([d]) => d).concat(payload.near || []);
      const organization = String(payload.organization || others.map(orgOf).find(Boolean) || "");
      if (!cat.denominations?.[organization]) throw Error("Choose the organisation for this denomination.");
      cat.denominations[organization] = [...cat.denominations[organization], name].sort((a, b) => a.localeCompare(b));
      const home = Object.entries(cat.groups || {}).find(([, g]) => g.organization === organization && others.some((d) => (g.denominations || []).includes(d)));
      if (home) home[1].denominations = [...new Set([...(home[1].denominations || []), name])];
      if (group) state.chairDenominations = { ...(state.chairDenominations || {}), [name]: group };
      detail = { added: name, organization };
    } else if (payload.op === "rename") {
      const to = String(payload.to || "").trim();
      if (!to || to.length > 120) throw Error("Enter the new name.");
      if (to === name) throw Error("That is the same name.");
      const organization = orgOf(name);
      if (!organization) throw Error(`${name} is not on the list of denominations.`);
      if (orgOf(to)) throw Error(`${to} is already a denomination.`);
      const fix = (list) => [...new Set((list || []).map((x) => (x === name ? to : x)))];
      cat.denominations[organization] = fix(cat.denominations[organization]).sort((a, b) => a.localeCompare(b));
      for (const g of Object.values(cat.groups || {})) g.denominations = fix(g.denominations);
      if (cat.logos?.[name]) { cat.logos[to] = cat.logos[name]; delete cat.logos[name]; }
      for (const ref of [...references, ...(state.extraReferences || [])]) {
        const o = state.overrides?.[ref.id] || {};
        if ((o.denomination ?? ref.denomination) !== name) continue;
        state.overrides = { ...(state.overrides || {}), [ref.id]: { ...o, denomination: to, _officeFields: [...new Set([...(o._officeFields || []), "denomination"])] } };
      }
      state.extraReferences = (state.extraReferences || []).map((x) => (x.denomination === name ? { ...x, denomination: to } : x));
      for (const r of state.registrations) {
        if (r.data?.denomination === name) r.data = { ...r.data, denomination: to };
        if (r.data?.church === name) r.data = { ...r.data, church: to };
      }
      if (state.chairDenominations?.[name]) { const { [name]: g, ...rest } = state.chairDenominations; state.chairDenominations = { ...rest, [to]: g }; }
      detail = { renamed: [name, to] };
    } else if (payload.op === "logo") {
      const logo = String(payload.logo || "").trim();
      if (!orgOf(name)) throw Error(`${name} is not on the list of denominations.`);
      if (!logo || logo.length > 512) throw Error("Upload the logo first.");
      cat.logos = { ...(cat.logos || {}), [name]: logo };
      detail = { logo: name };
    } else throw Error("Unknown change.");
    state.catalog = cat;
  } else if (action === "offerChair") {
    // Office, 13 Dec: the chairman hands over to another bishop of his group, who accepts.
    const chair = chairGroupFor(state, actor.id);
    if (!chair) throw Error("Only the chairman can hand over.");
    const to = groupBishopChoices(state, references, chair.group, actor.id).find((b) => b.userId === payload.userId);
    if (!to) throw Error("Choose a bishop of your group who has an account.");
    state.chairHandovers = (state.chairHandovers || []).map((h) => (h.group === chair.group && h.status === "waiting" ? { ...h, status: "replaced" } : h));
    state.chairHandovers.push({ id: makeId(), group: chair.group, from: actor.id, to: to.userId, toName: to.name, at: now, status: "waiting" });
    detail = { group: chair.group, to: to.name };
  } else if (action === "cancelChair") {
    const h = (state.chairHandovers || []).find((x) => x.status === "waiting" && x.from === actor.id);
    if (!h) throw Error("There is no handover waiting.");
    h.status = "cancelled"; h.decidedAt = now;
    detail = { group: h.group };
  } else if (action === "acceptChair" || action === "declineChair") {
    const h = (state.chairHandovers || []).find((x) => x.status === "waiting" && x.to === actor.id && (!payload.id || x.id === payload.id));
    if (!h) throw Error("There is no handover waiting for you.");
    // Still his to give: the one who offered is still the chairman.
    if (chairGroupFor(state, h.from)?.group !== h.group) { h.status = "cancelled"; throw Error("This handover is no longer valid. Please contact the office."); }
    if (action === "acceptChair") {
      const me = state.profiles.find((p) => p.id === actor.id);
      if (!me?.referenceId) throw Error("Your bishop record could not be found. Please contact the office.");
      setChairman(state, h.group, me.referenceId);
    }
    h.status = action === "acceptChair" ? "accepted" : "declined"; h.decidedAt = now;
    detail = { group: h.group, from: h.from };
  } else if (action === "setPageStructure") {
    // The Order of Bishops, Councils and pastors' pages (office, 17 Nov): groups,
    // councils and boards, who is in each and in what order, their roles, the
    // boxes' names and order. payload.structure null returns to the published one.
    office();
    const st = payload.structure;
    if (st !== undefined) {
      if (st !== null) {
        if (!Array.isArray(st.groups) || !st.groups.every(g => Array.isArray(g.organisations))) throw Error("That page structure is not complete.");
        const text = JSON.stringify(st);
        if (text.length > 600000) throw Error("That page structure is too large.");
        for (const o of st.groups.flatMap(g => g.organisations)) for (const g of o.directoryGroups || [])
          if (!g.slug || !g.name || !Array.isArray(g.people) || g.people.some(p => !String(p.name || '').trim())) throw Error("Every group needs a name, and every person in it a name.");
      }
      state.pageStructure = st;
    }
    if (payload.pastorBoxes !== undefined) {
      const b = payload.pastorBoxes;
      state.pastorBoxes = b === null ? null : { names: Object.fromEntries(Object.entries(b.names || {}).map(([k, v]) => [String(k), String(v || '').trim()]).filter(([, v]) => v)), merge: Object.fromEntries(Object.entries(b.merge || {}).map(([k, v]) => [String(k), String(v || '')]).filter(([k, v]) => v && v !== k)), order: [...new Set((b.order || []).map(String))] };
    }
    detail = { structure: payload.structure === null ? 'published' : payload.structure !== undefined ? 'saved' : undefined, pastorBoxes: payload.pastorBoxes !== undefined ? 'saved' : undefined };
  } else if (action === "setCatalog") {
    // Organizations and denominations offered on the sign-up form.
    office();
    const c = payload.catalog || {};
    const organizations = [...new Set((c.organizations || []).map((o) => String(o || "").trim()).filter(Boolean))];
    if (!organizations.length) throw Error("Keep at least one organization.");
    const denominations = {};
    for (const o of organizations) denominations[o] = [...new Set(((c.denominations || {})[o] || []).map((d) => String(d || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const groups = {};
    const supplied = Boolean(c.groups);
    for (const [name, g] of Object.entries(c.groups || catalogOf(state).groups || {})) {
      const key = String(name || "").trim();
      if (!key) continue;
      const organization = String(g?.organization || "").trim();
      // Groups of a removed organization go with it; a supplied group must name a real one.
      if (!organizations.includes(organization)) { if (supplied) throw Error(`The group “${key}” must belong to one of the organizations.`); continue; }
      groups[key] = { organization, denominations: [...new Set((g.denominations || []).map((d) => String(d || "").trim()).filter(Boolean))] };
    }
    const logos = Object.fromEntries(Object.entries(c.logos || catalogOf(state).logos || {}).map(([k, v]) => [String(k).trim(), String(v || "").trim()]).filter(([k, v]) => k && v && v.length <= 512));
    state.catalog = { organizations, denominations, groups, logos };
    detail = { organizations: organizations.length, denominations: Object.values(denominations).reduce((n, d) => n + d.length, 0), groups: Object.keys(groups).length };
  } else if (action === "setFees") {
    office();
    const bishop = Number(payload.bishop), pastor = Number(payload.pastor);
    if (!(bishop > 0 && pastor > 0 && Number.isInteger(bishop) && Number.isInteger(pastor))) throw Error("Enter whole-dollar amounts above zero.");
    detail = { fees: [feesOf(state), { bishop, pastor }] };
    state.fees = { bishop, pastor };
  } else if (action === "applyDeadline") {
    // Office, 19 Nov: registration closes and the public pages show only those in good standing.
    office();
    const current = signupOf(state);
    state.deadline = { ...deadlineOf(state), applied: true, year: state.year, keep: 0, at: new Date().toISOString(), by: actor.email || "" };
    state.signup = { ...current, closed: true, notice: current.notice || "Registration is closed for this year." };
    detail = { kept: Number(payload.kept) || 0, removed: Number(payload.removed) || 0 };
  } else if (action === "applyGroupDeadline" || action === "liftGroupDeadline") {
    // Office, 11 Dec: the deadline for one group or one denomination. Registration stays open;
    // anyone there who is not in good standing comes off the public pages, and comes back
    // once in good standing. Nobody elsewhere is touched.
    office();
    const kind = payload.kind === "denomination" ? "denomination" : "group";
    const name = String(payload.name || "").trim();
    if (!name) throw Error("Choose a group or denomination.");
    const d = deadlineOf(state);
    const notThis = (g) => !(g.kind === kind && normalName(g.name) === normalName(name));
    const others = d.groups.filter(notThis);
    // Applying it now, or lifting it, also clears any date set for it.
    state.deadline = { ...d, scheduled: d.scheduled.filter(notThis), groups: action === "applyGroupDeadline" ? [...others, { kind, name, at: now, by: actor.email || "" }] : others };
    detail = { kind, name, kept: Number(payload.kept) || 0, removed: Number(payload.removed) || 0 };
  } else if (action === "scheduleGroupDeadline" || action === "cancelGroupDeadlineDate") {
    // Office, 12 Dec: a date for one group's or denomination's deadline; it applies by itself.
    office();
    const kind = payload.kind === "denomination" ? "denomination" : "group";
    const name = String(payload.name || "").trim();
    if (!name) throw Error("Choose a group or denomination.");
    const date = String(payload.date || "").trim();
    const d = deadlineOf(state);
    const notThis = (g) => !(g.kind === kind && normalName(g.name) === normalName(name));
    if (action === "scheduleGroupDeadline") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) throw Error("Choose a date.");
      if (deadlineDue(date)) throw Error("Choose today or a later date.");
      if (!d.groups.every(notThis)) throw Error(`The deadline for ${name} is already applied.`);
    }
    state.deadline = { ...d, scheduled: [...d.scheduled.filter(notThis), ...(action === "scheduleGroupDeadline" ? [{ kind, name, date, by: actor.email || "", setAt: now }] : [])] };
    detail = { kind, name, ...(date ? { date } : {}) };
  } else if (action === "setBlocked") {
    office();
    const list = (Array.isArray(payload.blocked) ? payload.blocked : []).map((b) => ({
      id: String(b.id || makeId()), name: String(b.name || "").replace(/\s+/g, " ").trim().slice(0, 120), email: String(b.email || "").trim().toLowerCase().slice(0, 200),
      phone: String(b.phone || "").trim().slice(0, 40), note: String(b.note || "").trim().slice(0, 300), addedAt: b.addedAt || now,
    })).filter((b) => b.name || b.email || b.phone);
    if (list.length > 2000) throw Error("Keep the list under 2,000 people.");
    for (const b of list) if (b.name && b.name.split(" ").length < 2) throw Error(`Give a first and last name for ${b.name}.`);
    detail = { blocked: list.length };
    state.blocked = list;
    // Anyone already registered under a listed name, email or number is dealt with now.
    for (const r of state.registrations || []) {
      if (!r.data || r.year !== state.year) continue;
      const p = state.profiles.find((x) => x.id === r.userId);
      const m = blockMatch(state, { ...r.data, email: r.data.email || p?.email });
      if (m.block) { if (p) p.blocked = true; r.blocked = true; }
      else if (m.hold && (r.blockCleared || []).indexOf(m.hold.id) < 0) r.blockHold = m.hold.id;
      else r.blockHold = "";
    }
  } else if (action === "allowHeld" || action === "blockHeld") {
    // The office decides about someone held as a possible blocked person.
    office();
    const r = registration();
    if (!r?.blockHold) throw Error("Select someone held for a check.");
    if (action === "allowHeld") { r.blockCleared = [...new Set([...(r.blockCleared || []), r.blockHold])]; r.blockHold = ""; }
    else { const p = state.profiles.find((x) => x.id === r.userId); if (p) p.blocked = true; r.blocked = true; r.blockHold = ""; }
    detail = { name: r.data?.name };
  } else if (action === "setTestEmails") {
    // TEST (office, 21 Nov): the email addresses used for testing sign-up.
    office();
    const list = [...new Set(String(payload.emails || "").split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))];
    for (const e of list) if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw Error(`${e} is not an email address.`);
    if (list.length > 20) throw Error("Use at most 20 test email addresses.");
    detail = { testEmails: [testEmailsOf(state), list] };
    state.testEmails = list;
  } else if (action === "setDeadlineDate") {
    // Office, 19 Nov: the date registration closes, shown on the sign-up pages. Nobody is
    // taken off the pages until the office applies the deadline.
    office();
    const date = String(payload.date || "").trim();
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw Error("Choose a date.");
    state.deadline = { ...deadlineOf(state), date };
    detail = { date };
  } else if (action === "liftDeadline") {
    // Office, 11 Dec: put back only those in good standing in the deadline's year; the others
    // stay in the office records, off the public pages, until they register again.
    office();
    const current = signupOf(state), d = deadlineOf(state);
    state.deadline = { ...d, applied: false, keep: d.year || state.year, at: "", by: "" };
    if (payload.reopen) state.signup = { ...current, closed: false };
    detail = { reopen: Boolean(payload.reopen) };
  } else if (action === "setSignup") {
    office();
    const next = { closed: Boolean(payload.closed), notice: String(payload.notice || "").trim().slice(0, 500) };
    const current = signupOf(state);
    state.signup = entranceOf(payload.scope) === "appointments"
      ? { closed: current.closed, notice: current.notice, appointments: next }
      : { ...next, appointments: current.appointments };
    detail = { scope: entranceOf(payload.scope), ...next };
  } else if (action === "broadcast") {
    // The message itself goes out by email; the audit trail keeps what was sent and to how many.
    office();
    detail = { subject: String(payload.subject || "").slice(0, 200), audience: String(payload.audience || "all"), recipients: Number(payload.recipients) || 0, ...(payload.waiting ? { waiting: Number(payload.waiting) } : {}), ...(payload.failed ? { failed: Number(payload.failed) } : {}) };
  } else if (action === "openYear") {
    office();
    if (Number(payload.year) !== state.year + 1)
      throw Error("The next cycle must be the following year.");
    // Office, 22 Nov: everyone who signed up new this year and was in good standing
    // becomes an existing record before the year moves on, so they stay on every page
    // (without the seal until they register again) like everyone already on our list.
    const kept = [];
    for (const p of directoryPeople(state, references)) {
      if (!p.id.startsWith("new:") || !inGoodStanding(p.registration)) continue;
      const r = p.registration, d = r.data || {};
      const id = `X${makeId().replace(/-/g, "").slice(0, 10)}`;
      state.extraReferences = [...(state.extraReferences || []), {
        id, role: p.role, name: p.name, title: p.title || (p.role === "bishop" ? "Bishop" : "Pastor"), gender: d.gender || "", dob: d.dob || "",
        organization: p.organization || "", denomination: p.denomination || "", denominationLogo: "", group: p.group || "",
        city: p.city || "", country: p.country || "", branch: d.church || "", image: "", photo: p.photo || "",
        email: p.email || "", phone: p.phone || "", yearAppointed: d.yearAppointed || "", yearOrdained: d.yearOrdained || "", yearConsecrated: d.yearConsecrated || "",
        ...(p.role === "pastor" && p.bishop ? { bishop: p.bishop } : {}),
      }];
      const profile = state.profiles.find((x) => x.id === r.userId);
      if (profile) profile.referenceId = id;
      r.data = { ...d, referenceId: id };
      kept.push(id);
    }
    detail = { keptAsRecords: kept.length };
    state.year += 1;
  } else throw Error("Unknown action.");
  reconcile(state);
  releaseConfirmedSignups(state);
  state.audit.push({
    id: makeId(),
    actor: actor.id,
    action,
    year: state.year,
    target: payload.userId || payload.id || payload.referenceId || actor.id,
    at: now,
    ...(detail && Object.keys(detail).length ? { detail } : {}),
  });
  return state;
}
export function directoryFor(state, references) {
  const records = overlayReferences(references, state).map((p) => ({
    ...p,
    accountId:
      state.profiles.find((x) => x.bishopApproved && x.referenceId === p.id)
        ?.id || null,
  }));
  for (const p of state.profiles.filter(
    (p) => p.bishopApproved && !p.referenceId,
  ))
    records.push({
      id: p.id,
      name: p.name,
      title: "Bishop",
      organization: p.organization,
      accountId: p.id,
    });
  return records.sort(bySurname);
}
// How a person is addressed: a female bishop is an Episcopal Sister in United
// Denominations and a Mother in First Love; everyone else is Bishop or Pastor.
export const PASTOR_TITLES = ["Pastor", "Rev.", "Lady Rev."];
// A woman bishop chooses her own title; the organization only supplies the default.
export const BISHOP_TITLES_FEMALE = ["Mother", "Episcopal Sister"];
// Lay Presidents (office, 9 Oct 2026): not bishops, but they have pastors under them, so they sit with the bishops — last.
export const isLay = (p) => p?.title === "Lay President";
export const byMinisterTitle = (a, b) => Number(!['Rev.', 'Lady Rev.'].includes(a.title)) - Number(!['Rev.', 'Lady Rev.'].includes(b.title)) || bySurname(a, b);
export const byRank = (a, b) => (isLay(a) ? 1 : 0) - (isLay(b) ? 1 : 0) || byMinisterTitle(a, b); // bishops first, lay presidents last
export const byOversight = (a, b) => (isLay(b) ? 1 : 0) - (isLay(a) ? 1 : 0) || bySurname(a, b); // lay presidents first: they oversee pastors too
export function titleFor({ role, gender, organization, title }) {
  if (title === "Lay President") return title;
  if (role !== "bishop") return title === "Rev." || (title === "Lady Rev." && gender === "female") ? title : "Pastor";
  if (gender === "female") return BISHOP_TITLES_FEMALE.includes(title) ? title : organization === "United Denominations" ? "Episcopal Sister" : organization === "First Love" ? "Mother" : "Bishop";
  return title === "Archbishop" ? title : "Bishop"; // the Adjutancy's archbishops (office, 19 Nov)
}
// Which picture the directory shows (office, 17 Nov): our own photo (an office
// upload on the record, else the portrait we already hold). A member's upload is
// for the office to confirm it is them; it shows only when we hold no photo, or
// when the office itself picks it ("Which photo should the roll show?").
export function shownPhoto(reg, ref) {
  const officePicked = reg?.displayPhoto === 'upload' && reg?.photoByOffice;
  // A member's details are copied onto their record, upload included; that copy
  // is still the member's upload, not a photo the office put there.
  const copiedUpload = ref?.photo && ref.photo === reg?.data?.photo && !officePicked;
  if (ref?.photo && !copiedUpload) return { photo: ref.photo, image: '' };
  // The automatic edit (19 Nov): a new person's upload, or our photo in the uniform of the details they gave.
  // Office, 3 Dec: an edit replaces our portrait only when it was made from our portrait (a
  // uniform change); an edit of their own upload is only for someone we have no portrait of.
  if (reg?.autoPhoto && !reg?.photoByOffice && (!ref?.image || String(reg.autoPhotoSource || '').startsWith('asset:'))) return { photo: reg.autoPhoto, image: '' }; // any choice the office made wins
  const ours = ref?.image || ''; // our portrait stays after a move (office, 3 Dec)
  if (ours && !officePicked) return { photo: '', image: ours };
  return { photo: reg?.data?.photo || '', image: ours };
}
// Good standing (office, 19 Nov): confirmed, and the fee confirmed. Paystack is
// confirmed at once; a receipt from a money-transfer app waits for the office.
export const paymentConfirmed = (r) => Boolean(r?.manual) || r?.payment === "verified" || r?.payment === "waived";
export const inGoodStanding = (r) => r?.status === "confirmed" && paymentConfirmed(r) && !r?.blockHold && !r?.blocked; // held as a possible blocked person: not until the office allows them
export function publicRoll(state, people, year = state.year) {
  // What the public may see: a change saved in the last 30 minutes is not shown yet.
  state = { ...state, registrations: (state.registrations || []).map((r) => changePending(r) ? (r.shownData ? { ...r, data: r.shownData } : null) : r).filter(Boolean) };
  const byId = new Map(overlayReferences(people, state).map((p) => [p.id, p]));
  const bishopOf = (r) => state.profiles.find((p) => (p.referenceId || p.id) === r.data.bishopId && p.bishopApproved);
  return state.registrations
    .filter((r) => r.year === year && inGoodStanding(r) && !r.hidden && (!r.data.referenceId || byId.has(r.data.referenceId)) && (r.data.role === "bishop" || r.manual || bishopOf(r)))
    .map((r) => {
      const ref = byId.get(r.data.referenceId) || null;
      const d = registrationDetails(state, r.data);
      const profile = state.profiles.find((p) => p.id === r.userId);
      // The pastors a bishop listed, with photos for those who have registered.
      const pastors = r.data.role === "bishop"
        ? state.rosters
            .filter((x) => x.year === year && x.bishopId === r.userId && x.status === "active")
            .map((x) => {
              const reg = x.pastorId && state.registrations.find((y) => y.userId === x.pastorId && y.year === year);
              const ref = byId.get(x.referenceId || reg?.data.referenceId);
              const d = reg ? registrationDetails(state, reg.data, ref?.id) : ref;
              const shown = reg ? shownPhoto(reg, ref) : { photo: '', image: '' };
              return { id: `p:${x.id}`, referenceId: ref?.id || '', accountId: x.pastorId ? `u:${x.pastorId}` : '', role: "pastor", name: d?.name || x.name, title: d ? titleFor(d) : "Pastor", photo: shown.photo, image: shown.image, city: d?.city || "", country: d?.country || "", registered: Boolean(reg) };
            })
            .sort(bySurname)
        : undefined;
      return {
        pastors,
        bishopKey: r.data.role === "bishop" ? bishopKey(profile) : r.data.bishopId,
        id: `u:${r.userId}`,
        role: r.data.role,
        name: d.name,
        title: ref?.title === "Archbishop" ? ref.title : d.gender ? titleFor(d) : ref?.title || (d.role === "bishop" ? "Bishop" : "Pastor"),
        organization: d.organization,
        denomination: state.overrides?.[r.data.referenceId]?._officeFields?.includes('denomination') ? d.denomination : d.denomination || d.church || ref?.denomination || "",
        group: ref?.group || groupOf(catalogOf(state), d),
        denominationLogo: ref?.denominationLogo || "", // their church's logo comes from the catalogue, as for everyone listed (22 Nov)
        city: d.city,
        country: d.country,
        branch: ref?.branch || d.church || "",
        // Office, 22 Nov: the years and gender they gave, where the record has none.
        gender: ref?.gender || d.gender || "",
        yearAppointed: ref?.yearAppointed || d.yearAppointed || "",
        yearOrdained: ref?.yearOrdained || d.yearOrdained || "",
        yearConsecrated: ref?.yearConsecrated || d.yearConsecrated || "",
        // Someone not on our list shows the bishop they registered under (19 Nov).
        bishop: ref?.bishop || (r.data.role === "pastor" ? overseerName(state, byId, r.data) : ""),
        // Our photo first; the member's upload only when we hold none or the office picks it.
        ...shownPhoto(r, ref),
        referenceId: r.data.referenceId || "",
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}
// Office, 3 Dec: a pastor whose bishop has not yet confirmed them sees only their own
// waiting message, payment and "Edit my details": no Roll of Good Standing and no one
// else's details. Bishops' names stay, so they can still correct which bishop they chose.
export function awaitingBishop(state, actorId) {
  const r = (state.registrations || []).find((x) => x.userId === actorId && x.year === state.year);
  return Boolean(r && r.data?.role === "pastor" && ["unclaimed", "pending"].includes(r.status));
}
export function visibleState(state, actor, references, people = references) {
  // A floating pastor is shown only to the bishop they named (and the office).
  const me = state.profiles.find((p) => p.id === actor.id);
  const archbishop = !actor.office && isArchbishop(state, actor.id);
  const waiting = !actor.office && awaitingBishop(state, actor.id);
  const scope = (r) =>
    actor.office ||
    r.userId === actor.id ||
    (r.status !== "draft" &&
      r.data.role === "pastor" &&
      me?.bishopApproved &&
      (bishopKeyed(state, r.data.bishopId)?.id === actor.id ||
        (r.status === "unclaimed" &&
          !bishopKeyed(state, r.data.bishopId) &&
          submittedBishop(state, me) &&
          namesAlike(me.name, r.data.bishopName))));
  return {
    ...state,
    profiles: state.profiles.filter((p) => actor.office || p.id === actor.id),
    registrations: state.registrations.filter((r) => scope(r) || (archbishop && newBishopWaiting(state, r)))
      .map((r) => (archbishop && !actor.office && r.userId !== actor.id && r.data?.role === "bishop" ? { ...r, proof: undefined, data: Object.fromEntries(Object.entries(r.data).filter(([k]) => !PRIVATE_DATA.includes(k))) } : r)),
    archbishop,
    rosters: state.rosters.filter(
      (r) => actor.office || r.bishopId === actor.id,
    ),
    audit: state.audit.filter((r) => actor.office || r.actor === actor.id),
    // Requests to move pastors: the office sees all; a bishop sees those he sent or must answer.
    transfers: (state.transfers || []).filter((t) => actor.office || t.toAccount === actor.id || t.fromAccount === actor.id),
    directory: actor.office ? directoryFor(state, references) : directoryFor(state, references).filter((p) => !waiting || p.role === "bishop").map(scrubContacts),
    roll: waiting ? [] : publicRoll(state, people),
    waitingForBishop: waiting,
    bishops: registeredBishops(state),
    catalog: catalogOf(state),
    fees: feesOf(state),
    signup: signupOf(state),
    // Contact details of the original data are for the office alone; they never travel to members or the public bundle.
    ...(actor.office ? { contacts: Object.fromEntries(people.filter((p) => p.email || p.phone).map((p) => [p.id, { email: p.email || "", phone: p.phone || "" }])) } : {}),
    hidden: state.hidden || [],
    overrides: actor.office ? state.overrides || {} : publicOverlay(state).overrides,
    extraReferences: actor.office ? state.extraReferences || [] : publicOverlay(state).extraReferences,
    pageStructure: state.pageStructure || null,
    pastorBoxes: state.pastorBoxes || null,
    photoReviews: actor.office ? state.photoReviews || {} : {},
    faceMatches: actor.office ? state.faceMatches || [] : [],
    testEmails: actor.office ? testEmailsOf(state) : [],
    blocked: actor.office ? blockedOf(state) : [],
    testAccount: isTestEmail(state, actor.email),
  };
}
export const samePhone = (a, b) => {
  // ponytail: legacy numbers were stored with inconsistent country prefixes, so
  // the last nine digits decide. Replace with E.164 normalization once the
  // source rosters store a country code for every row.
  const x = normalPhone(a),
    y = normalPhone(b);
  return x.length >= 7 && y.length >= 7 && x.slice(-9) === y.slice(-9);
};
export function referenceIndex(references) {
  const byId = new Map(),
    byName = new Map();
  for (const p of references) {
    byId.set(p.id, p);
    const key = normalName(p.name);
    if (!byName.has(key)) byName.set(key, []);
    byName.get(key).push(p);
  }
  return { byId, byName, all: references };
}
// People DROGS already holds who may be the same person as an annual-list entry. The
// exact name is preferred; close names are suggestions. A matching email or phone makes it
// near certain. A person still confirms from the photo before any record
// changes, so a close spelling is never linked automatically.
export function referenceMatches(index, row, role = "pastor") {
  // Office, 19 Dec: someone signing up as a bishop who is a pastor on our records is still
  // offered that record (the office confirms the new bishop); bishop records come first.
  const fits = (p) => p.role === role || (role === "bishop" && p.role === "pastor");
  const exact = (index.byName.get(normalName(row.name)) || []).filter(fits);
  // Suggestions only: omitted middle names and spelling variations still need
  // the member's explicit photo confirmation. Never silently claim a record.
  const candidates = (exact.length ? exact : index.all.filter(p => fits(p) && namesAlike(p.name, row.name))).sort((a, b) => Number(a.role !== role) - Number(b.role !== role));
  return candidates
    .map((p) => ({
      reference: p,
      emailMatch: Boolean(
        normalEmail(row.email) && normalEmail(p.email) === normalEmail(row.email),
      ),
      phoneMatch: samePhone(p.phone, row.phone),
    }))
    .map((m) => ({ ...m, contactMatch: m.emailMatch || m.phoneMatch }))
    .sort((a, b) => Number(b.contactMatch) - Number(a.contactMatch));
}
// The office directory: every existing record, showing whichever information is
// current. Green (updated) means the person registered this cycle or their
// bishop confirmed their details; red means this is still the older record.
export function directoryPeople(state, references, year = state.year) {
  references = overlayReferences(references, state);
  const rows = state.rosters.filter(
    (r) => r.year === year && r.status === "active",
  );
  const linked = new Map();
  for (const row of rows) if (row.referenceId) linked.set(row.referenceId, row);
  // A saved draft portrait already fills a known record's missing-photo task;
  // it doesn't confirm the person or put their draft on the public roll.
  const draftPhotos = new Map();
  for (const r of state.registrations.filter(r => r.year === year && r.status === 'draft' && r.data.photo)) {
    const id = r.data.referenceId || state.profiles.find(p => p.id === r.userId)?.referenceId;
    if (id) draftPhotos.set(id, r.data.photo);
  }
  const submitted = state.registrations.filter(
    (r) => r.year === year && r.status !== "draft",
  );
  const byUser = new Map(submitted.map((r) => [r.userId, r]));
  const registrations = new Map();
  for (const p of state.profiles)
    if (p.referenceId && byUser.has(p.id))
      registrations.set(p.referenceId, byUser.get(p.id));
  for (const r of submitted)
    if (r.data.referenceId && !registrations.has(r.data.referenceId))
      registrations.set(r.data.referenceId, r);
  // A bishop's list may name another record of the same person (Daniel Acheampong, 30 Nov):
  // their own record carries them, so they are counted once.
  const ownRecord = (userId, r) => r.data.referenceId || state.profiles.find((p) => p.id === userId)?.referenceId || "";
  for (const row of rows)
    if (row.referenceId && row.pastorId && byUser.has(row.pastorId) && [row.referenceId, ""].includes(ownRecord(row.pastorId, byUser.get(row.pastorId))))
      registrations.set(row.referenceId, byUser.get(row.pastorId));
  // Office, 3 Dec: when (and by whom) each pastor was confirmed. An office move to
  // another bishop keeps the first bishop's time; a line the site made itself says so.
  const byPastor = new Map();
  for (const row of rows) if (row.pastorId && !byPastor.has(row.pastorId)) byPastor.set(row.pastorId, row);
  const confirmation = (row) => {
    const at = row?.confirmedAt || row?.referenceConfirmedAt || null;
    if (!at) return { confirmedAt: null, confirmedHow: "" };
    const who = row.confirmedBy || row.referenceConfirmedBy || "";
    if (who === "system") return { confirmedAt: at, confirmedHow: "added by the site" };
    if (!who || who === row.bishopId) return { confirmedAt: at, confirmedHow: "by their bishop" };
    const earlier = state.profiles.find((x) => x.id === who);
    return { confirmedAt: at, confirmedHow: earlier?.role === "bishop" ? `by ${earlier.name || "an earlier bishop"} (before an office move)` : "by the office" };
  };
  const people = references.map((p) => {
    const row = linked.get(p.id),
      registration = registrations.get(p.id),
      d = registration ? registrationDetails(state, registration.data, p.id) : null;
    return {
      ...p,
      // A blank in what they sent never hides what the record holds (a bishop's title, say).
      ...(d ? Object.fromEntries(REFERENCE_FIELDS.filter(k => k !== 'photo' && d[k] !== undefined && String(d[k]).trim() !== '').map(k => [k, d[k]])) : {}),
      branch: d?.church || p.branch || "",
      email: d?.email ?? row?.email ?? p.email ?? state.contacts?.[p.id]?.email,
      phone: d?.phone ?? row?.phone ?? p.phone ?? state.contacts?.[p.id]?.phone,
      city: d?.city || p.city,
      country: d?.country || p.country,
      denomination: d?.denomination || p.denomination,
      // The office's "which photo" choice applies everywhere, not only on the public roll.
      // Office, 13 Dec: the same photo as the public roll, so a member's own upload copied onto
      // their record does not hide our portrait in Admin.
      photo: registration ? shownPhoto(registration, p).photo : p.photo || (p.image ? "" : draftPhotos.get(p.id) || ""),
      recorded: { email: state.contacts?.[p.id]?.email ?? p.email, phone: state.contacts?.[p.id]?.phone ?? p.phone },
      // Office, 29 Nov: a pastor is "claimed" only once their bishop confirmed them (a
      // sign-up still waiting is not), a bishop "registered" once they submitted.
      updated: Boolean(row?.referenceConfirmedAt || (registration && (p.role === "pastor" ? registration.status === "confirmed" : registration.status !== "draft"))),
      updatedAt:
        registration?.submittedAt || row?.referenceConfirmedAt || null,
      updatedBy: registration ? "registration" : row ? "bishop" : "",
      claimed: p.role === "bishop" || linked.has(p.id),
      ...(p.role === "pastor" ? confirmation(row || (registration && byPastor.get(registration.userId))) : { confirmedAt: null, confirmedHow: "" }),
      registration: registration || null,
    };
  });
  const matched = new Set([...registrations.values()].map((r) => r.userId));
  for (const r of submitted.filter(
    (r) => r.status === "confirmed" && !matched.has(r.userId) && (!r.data.referenceId || references.some(p => p.id === r.data.referenceId)),
  ))
    people.push({
      id: `new:${r.userId}`,
      role: r.data.role,
      name: r.data.name,
      title: titleFor(r.data),
      organization: r.data.organization,
      denomination: r.data.denomination || r.data.church,
      denominationLogo: "",
      city: r.data.city,
      country: r.data.country,
      image: "",
      group: groupOf(catalogOf(state), r.data),
      photo: shownPhoto(r, null).photo || r.data.photo, // the edited photo when there is one (19 Nov)
      // The bishop they registered under (19 Nov): they are not on our list, so it is not recorded there.
      bishop: r.data.role === "pastor" ? overseerName(state, new Map(references.map((p) => [p.id, p])), r.data) : "",
      // Office, 22 Nov: everything they gave reaches Admin and the API.
      gender: r.data.gender || "",
      dob: r.data.dob || "",
      branch: r.data.church || "",
      yearAppointed: r.data.yearAppointed || "",
      yearOrdained: r.data.yearOrdained || "",
      yearConsecrated: r.data.yearConsecrated || "",
      email: r.data.email,
      phone: r.data.phone,
      recorded: null,
      updated: r.data.role === "pastor" ? r.status === "confirmed" : r.status !== "draft", // as for listed people (29 Nov)
      updatedAt: r.submittedAt,
      updatedBy: "registration",
      claimed: true,
      ...(r.data.role === "pastor" ? confirmation(byPastor.get(r.userId)) : { confirmedAt: null, confirmedHow: "" }),
      registration: r,
    });
  return people.sort((a, b) => a.name.localeCompare(b.name));
}

// Office, 13 Dec: group chairmen. The chairman of a UD group (UD Ghana Central, UD Africa, ...)
// or of First Love Center is the bishop ticked "Chairman" on the Order of Bishops page. Signed in
// at /group/, he does the office's everyday work for his own group only (never deleting).
const CHAIR_ORGS = new Set(["united-denominations", "first-love-church"]);
const cardsOf = (x) => (x.parts ? x.parts.flatMap((part) => part.people || []) : x.people || []);
export function chairmanships(state) {
  const out = [];
  for (const g of (state.pageStructure || ORDER_STRUCTURE).groups || []) for (const o of g.organisations || []) {
    if (!CHAIR_ORGS.has(o.slug)) continue;
    for (const x of o.directoryGroups || []) {
      const c = cardsOf(x).find((p) => p.chairman && p.rosterId);
      if (c) out.push({ group: x.name, slug: x.slug, org: o.slug, rosterId: c.rosterId, name: c.name || "" });
    }
  }
  return out;
}
// The account of the bishop on a card: his record linked to an approved bishop's account.
const bishopAccountOf = (state, rosterId) => rosterId ? state.profiles.find((p) => p.referenceId === rosterId && p.role === "bishop" && p.bishopApproved && !p.blocked) || null : null;
export function chairGroupFor(state, userId) {
  const me = state.profiles.find((p) => p.id === userId);
  if (!me?.referenceId || me.role !== "bishop" || !me.bishopApproved || me.blocked) return null;
  return chairmanships(state).find((c) => c.rosterId === me.referenceId) || null;
}
const personKey = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
// Office, 14 Dec (Edward Adama Armah's record had Rev. Eddie Adiamah's face; Glen's Eric Koomson
// had his namesake's photo): records with the same name anywhere, or a close name under the same
// bishop (same first two letters of the first name, or the same surname), are compared by face once.
const faceNameWords = (n) => String(n || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z ]+/g, " ").split(/\s+/).filter(Boolean);
export function faceCheckPairs(references) {
  const list = references.filter((p) => p.image && p.name).sort((a, b) => a.id.localeCompare(b.id)), out = [];
  const words = list.map((p) => faceNameWords(p.name));
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = words[i], b = words[j];
    if (!a.length || !b.length) continue;
    const same = a.join(" ") === b.join(" ");
    const close = list[i].bishop && list[i].bishop === list[j].bishop && (a[0].slice(0, 2) === b[0].slice(0, 2) || a.at(-1) === b.at(-1));
    if (same || close) out.push([list[i].id, list[j].id]);
  }
  return out;
}
// Every chairman who has an account: { userId, group }.
export function chairAccounts(state) {
  return chairmanships(state).map((c) => ({ ...c, userId: bishopAccountOf(state, c.rosterId)?.id || "" })).filter((c) => c.userId);
}
// Who and what belongs to a group: its bishops (by the Order pages), the pastors under them
// (also those still waiting for them), their records, and their denominations.
export function groupScope(state, references, group) {
  const all = withOrderGroups(directoryPeople(state, references), state.pageStructure || ORDER_STRUCTURE, state.orderChoices || orderChoicesOf(state));
  const boxed = all.filter((p) => p.group === group || (p.orderGroups || []).includes(group));
  const records = new Set(), users = new Set(), bishops = new Set(), denominations = new Set();
  // A church belongs to the chairman's group whose box holds most of its bishops (First Love
  // Church stays with First Love Center though one UD Africa bishop is in it).
  const chairGroups = new Set(chairmanships(state).map((c) => c.group)), count = {};
  for (const p of all) if (p.role === "bishop" && p.denomination)
    for (const g of new Set([p.group, ...(p.orderGroups || [])])) if (chairGroups.has(g)) (count[p.denomination] ||= {})[g] = (count[p.denomination][g] || 0) + 1;
  for (const [den, by] of Object.entries(count)) if (by[group] && by[group] === Math.max(...Object.values(by))) denominations.add(den);
  for (const [den, g] of Object.entries(state.chairDenominations || {})) if (g === group) denominations.add(den);
  // Office, 13 Dec: a chairman looks after everyone in his group's churches too, e.g. an emeritus
  // bishop of a Central church and all his pastors, wherever their card sits on the Order pages.
  const denBishops = new Set(all.filter((p) => p.role === "bishop" && denominations.has(p.denomination)).map((p) => personKey(p.name)));
  for (const p of boxed) if (p.role === "bishop") denBishops.add(personKey(p.name));
  // Only for the UD groups, and never someone already in another chairman's box.
  const widen = chairmanships(state).find((c) => c.group === group)?.org === "united-denominations";
  const otherBox = (p) => [p.group, ...(p.orderGroups || [])].some((g) => g !== group && chairGroups.has(g));
  const members = all.filter((p) => boxed.includes(p) || (widen && !otherBox(p) && (denominations.has(p.denomination) || (p.role === "bishop" ? denBishops.has(personKey(p.name)) : denBishops.has(personKey(p.bishop))))));
  for (const p of members) {
    const userId = p.id.startsWith("new:") ? p.id.slice(4) : p.registration?.userId || "";
    if (!p.id.startsWith("new:")) records.add(p.id);
    if (userId) users.add(userId);
    if (p.role === "bishop") { bishops.add(p.id.startsWith("new:") ? userId : p.id); if (userId) bishops.add(userId); if (p.denomination) denominations.add(p.denomination); }
  }
  for (const pr of state.profiles) if (pr.referenceId && records.has(pr.referenceId)) { users.add(pr.id); if (bishops.has(pr.referenceId)) bishops.add(pr.id); }
  // Pastors who named one of the group's bishops: waiting for him, or new.
  for (const r of state.registrations) if (r.year === state.year && r.data?.role === "pastor" && r.data.bishopId) {
    const b = bishopKeyed(state, r.data.bishopId);
    if (bishops.has(r.data.bishopId) || (b && (bishops.has(b.id) || bishops.has(b.referenceId)))) users.add(r.userId);
  }
  return { group, records, users, bishops, denominations };
}
// What a chairman may ask the site to do, and only for his group. Returns the payload to use
// (names and roles cannot be changed by a chairman) or throws with the reason.
const CHAIR_NO = "Only the office can do this. Please contact the office.";
export function chairPayload(state, references, chair, name, payload) {
  const scope = groupScope(state, references, chair.group);
  const mine = (userId) => { if (!userId || !scope.users.has(String(userId))) throw Error("This person is not in your group. Please contact the office."); };
  const record = (id) => { if (!id || !scope.records.has(String(id))) throw Error("This record is not in your group. Please contact the office."); };
  const p = { ...payload };
  switch (name) {
    case "officeEdit": {
      mine(p.userId);
      const data = { ...(p.data || {}) };
      for (const k of ["firstName", "lastName", "name", "role", "referenceId"]) delete data[k];
      return { ...p, data };
    }
    case "editReference": {
      record(p.referenceId);
      const fields = { ...(p.fields || {}) };
      for (const k of ["name", "role"]) delete fields[k];
      return { ...p, fields };
    }
    case "setStatus":
      mine(p.userId);
      if (!["confirmed", "unclaimed"].includes(p.status)) throw Error(CHAIR_NO);
      return p;
    case "linkRecord": { // only onto a record of his own group
      mine(p.userId);
      const r = state.registrations.find((x) => x.userId === String(p.userId) && x.year === state.year);
      record(p.referenceId || r?.possibleRecord);
      return p;
    }
    case "assignBishop": case "markPaid": case "reviewPayment": case "choosePhoto": case "notSamePerson": case "officeSubmit":
      mine(p.userId);
      return p;
    case "claim": // confirming a pastor on his bishop's behalf
      mine(p.userId);
      if (p.rosterId) record(p.rosterId);
      return p;
    case "reviewPhoto":
      record(p.referenceId);
      return p;
    case "movePastors": {
      const moves = Array.isArray(p.moves) ? p.moves : [];
      for (const m of moves) { const id = String(m?.id || ""); if (id.startsWith("new:")) mine(id.slice(4)); else record(id); }
      return p;
    }
    case "answerTransfer": {
      for (const id of p.ids || []) {
        const t = (state.transfers || []).find((x) => x.id === id);
        if (!t) throw Error("That request could not be found.");
        if (String(t.personId).startsWith("new:")) mine(String(t.personId).slice(4)); else record(t.personId);
      }
      return p;
    }
    case "offerChair": case "cancelChair":
      return p;
    case "groupDenomination":
      if (p.op !== "add" && !scope.denominations.has(String(p.name || ""))) throw Error("This denomination is not in your group. Please contact the office.");
      return { ...p, group: chair.group };
    default:
      throw Error(CHAIR_NO);
  }
}
// What a chairman sees: the office's view of his own group only.
export function chairView(view, state, references, chair, actorId) {
  const scope = groupScope(state, references, chair.group);
  const inUsers = (id) => scope.users.has(id) || id === actorId;
  const inRecord = (id) => scope.records.has(id);
  const keep = (o) => Object.fromEntries(Object.entries(o || {}).filter(([id]) => inRecord(id)));
  return {
    ...view,
    profiles: view.profiles.filter((p) => inUsers(p.id)),
    registrations: view.registrations.filter((r) => inUsers(r.userId)),
    rosters: view.rosters.filter((x) => scope.bishops.has(x.bishopId)),
    audit: view.audit.filter((a) => a.actor === actorId),
    transfers: (view.transfers || []).filter((t) => String(t.personId).startsWith("new:") ? inUsers(String(t.personId).slice(4)) : inRecord(t.personId)),
    directory: (view.directory || []).filter((p) => p.id.startsWith("new:") ? inUsers(p.id.slice(4)) : inRecord(p.id)),
    contacts: keep(view.contacts),
    overrides: { ...publicOverlay(state).overrides, ...keep(view.overrides) },
    extraReferences: (view.extraReferences || []).filter((x) => inRecord(x.id) || !Object.keys(x).some((k) => PRIVATE_DATA.includes(k))),
    // The office's own lists stay with the office (13 Dec check).
    photoReviews: keep(view.photoReviews), testEmails: [], blocked: [], faceMatches: [],
    rollSync: undefined, submittedSourceSync: undefined, officeFixes: undefined, chairHandovers: undefined, chairDenominations: undefined,
    chair: { group: chair.group, denominations: [...scope.denominations].sort(), handover: (state.chairHandovers || []).find((h) => h.group === chair.group && h.status === "waiting") || null,
      bishops: groupBishopChoices(state, references, chair.group, actorId) },
  };
}
// The bishops of a group with an account, who could take over as chairman.
function groupBishopChoices(state, references, group, except) {
  const scope = groupScope(state, references, group);
  return state.profiles.filter((p) => p.id !== except && p.role === "bishop" && p.bishopApproved && !p.blocked && p.referenceId && scope.bishops.has(p.referenceId))
    .map((p) => ({ userId: p.id, name: p.name || "" })).sort((a, b) => a.name.localeCompare(b.name));
}
// Ticks the Chairman box on a group's card (and clears it on the others in that group).
export function setChairman(state, group, rosterId) {
  const structure = structuredClone(state.pageStructure || ORDER_STRUCTURE);
  let found = false;
  for (const g of structure.groups || []) for (const o of g.organisations || []) for (const x of o.directoryGroups || []) {
    if (x.name !== group) continue;
    for (const c of cardsOf(x)) { if (c.rosterId === rosterId) { c.chairman = true; found = true; } else delete c.chairman; }
  }
  if (!found) throw Error("That bishop is not on this group's page.");
  state.pageStructure = structure;
}
