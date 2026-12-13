import { createClient } from "@supabase/supabase-js";
import people from "./public-people.json"; // without the people the office deleted or hid (29 Nov)
import { photoProgress } from './photo-progress.mjs';
import { createRegistrationRequest } from './request.mjs';
import { createRosterLoader } from './live-roster.mjs';
const references = people.filter((p) => p.role === "bishop");
import {
  STORAGE_KEY,
  emptyState,
  applyAction,
  visibleState,
  normalEmail,
} from "./model.mjs";
const mode = process.env.NEXT_PUBLIC_REGISTRATION_BACKEND;
let mysqlBackend = mode === "mysql";
let url = mysqlBackend || mode === "demo" ? "" : process.env.NEXT_PUBLIC_SUPABASE_URL;
let key = mysqlBackend || mode === "demo" ? "" : process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export let live = mysqlBackend || Boolean(url && key);
// The sign-up demonstration (/orderofbishopsingoodstanding/signup/test/): this
// page only, everything stays in this browser under its own key and starts
// fresh on every visit; nothing reaches the server, the database or email.
let storageKey = STORAGE_KEY, demoStarted = false;
export function useLocalDemo(name, seed = []) {
  mysqlBackend = false; url = ""; key = ""; live = false; storageKey = name;
  if (demoStarted || typeof window === "undefined") return;
  demoStarted = true;
  try {
    localStorage.removeItem(name); for (const office of [false, true]) { sessionStorage.removeItem(sessionKey(office)); localStorage.removeItem(rememberedKey(office)); }
    // A demonstration may start from earlier steps (the pastors' one needs their
    // bishop already registered), played out here in this browser only.
    if (seed.length) localStorage.setItem(name, JSON.stringify(seed.reduce((state, s) => applyAction(state, s.actor, s.action, s.payload, undefined, people), emptyState())));
  } catch {}
}
// Which door this page is: member (/signup/) or office (/admin/). Sent with every
// request so the server reads the matching session cookie.
let door = "member";
export const setDoor = (office, group = false) => { door = group ? "group" : office ? "office" : "member"; }; // group: a chairman's own sign-in (13 Dec)
const server = createRegistrationRequest({ getDoor: () => door });
const withCurrentRoster = createRosterLoader(version => server(`references?version=${encodeURIComponent(version)}`, undefined, { cache: 'default', timeoutMs: 20000 }));
export const configError = Boolean(url) !== Boolean(key) || (mode === "supabase" && !url);
let client;
const supabase = () =>
  client ||
  (client = createClient(url, key, {
    auth: { storageKey: "drogs-registration-auth" },
  }));
// Member and office sessions are separate on this device, like their cookies would be.
const sessionKey = (office) =>
  `drogs-registration-demo-account:${office ? "office" : "member"}`;
// Once an account exists on this device, signing in again should not ask for
// the email a second time. In connected mode the session cookie does this and
// a new sign-in still needs the one-time code; only the demo remembers locally.
const rememberedKey = (office) =>
  `drogs-registration-demo-remembered:${office ? "office" : "member"}`;
const read = () =>
  JSON.parse(localStorage.getItem(storageKey) || "null") || emptyState();
function mediaDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("drogs-registration-media", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("files");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function fileOperation(mode, fn) {
  const db = await mediaDB();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("files", mode);
      const request = fn(tx.objectStore("files"));
      let value;
      request.onsuccess = () => {
        value = request.result;
      };
      tx.oncomplete = () => resolve(value);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || Error("Unable to save the file."));
    });
  } finally {
    db.close();
  }
}
function check(error) {
  if (error) throw Error(error.message);
}
// Who is signed in. A blocked or half-loaded request (e.g. the host's bot
// check intercepting the first call after a refresh) is not "signed out", so
// the check is retried before giving up.
export async function currentActor(office = false) {
  if (mysqlBackend) return server('auth/me', undefined, { timeoutMs: 3500 });
  if (configError)
    throw Error("Both Supabase URL and public key must be configured.");
  if (!live)
    return JSON.parse(
      sessionStorage.getItem(sessionKey(office)) ||
        localStorage.getItem(rememberedKey(office)) ||
        "null",
    );
  const { data, error } = await supabase().auth.getUser();
  if (error || !data.user) return null;
  return { id: data.user.id, email: data.user.email };
}
// The admin access code alone signs the office in (17 Nov); the answer carries the session.
export const officeCode = (code) =>
  mysqlBackend ? server("auth/office-code", { code }) : Promise.resolve({ ok: code === "1234" });
export async function requestCode(email, mode = "signup", entrance = "general", church = "") {
  if (mysqlBackend) return server("auth/request", { email, mode, entrance, church });
  const { error } = await supabase().auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true },
  });
  check(error);
}
export async function verifyCode(email, token, mode = "signup", remember = false) {
  if (mysqlBackend) return server("auth/verify", { email, token, mode, remember });
  const { data, error } = await supabase().auth.verifyOtp({
    email,
    token,
    type: "email",
  });
  check(error);
  return { id: data.user.id, email: data.user.email };
}
// Members: email and password on the live site (17 Nov); the code is only for a reset.
export const passwordAuth = () => mysqlBackend;
export const passwordSignup = (email, password, entrance = "general", remember = false) => server("auth/signup", { email, password, entrance, remember });
export const passwordLogin = (email, password, remember = false) => server("auth/login", { email, password, remember });
export const resetPassword = (email, token, password, remember = false) => server("auth/reset", { email, token, password, remember });
export function demoSignIn(email, office = false, mode = "signup") {
  email = normalEmail(email);
  const p = read().profiles.find((p) => normalEmail(p.email) === email);
  if (mode === "signin" && !p && !office)
    throw Error("Sorry, this email is not recognised. Please create an account.");
  const actor = { id: p?.id || crypto.randomUUID(), email, office };
  sessionStorage.setItem(sessionKey(office), JSON.stringify(actor));
  localStorage.setItem(rememberedKey(office), JSON.stringify(actor));
  return actor;
}
// Signing out deliberately forgets the account; the idle lock only ends the
// session, so the entrance password is asked for again but the account is not.
export async function signOut(office = false, forget = true) {
  if (mysqlBackend) return server("auth/signout", {});
  if (live) {
    const { error } = await supabase().auth.signOut();
    check(error);
  } else {
    sessionStorage.removeItem(sessionKey(office));
    if (forget) localStorage.removeItem(rememberedKey(office));
  }
}
export async function snapshot(actor) {
  if (mysqlBackend) return withCurrentRoster(await server("snapshot"));
  if (!live) { const s = read(), v = visibleState(s, actor, references, people); return { ...v, ...(actor.office ? { photoProgress: photoProgress(s, people) } : {}), publicPhotos: "confirmed", ...(process.env.NEXT_PUBLIC_PREVIEW === "1" && !s.fees ? { fees: { bishop: 100, pastor: 20 } } : {}) }; }
  const { data, error } = await supabase().rpc("registration_snapshot");
  check(error);
  return data;
}
export async function action(actor, name, payload) {
  if (mysqlBackend) return server("action", { name, payload });
  if (live) {
    const { error } = await supabase().rpc("registration_action", {
      action_name: name,
      payload,
    });
    check(error);
    return;
  }
  const write = () => {
    const state = applyAction(read(), actor, name, payload, undefined, people);
    localStorage.setItem(storageKey, JSON.stringify(state));
    window.dispatchEvent(new Event("registration-change"));
  };
  if (navigator.locks) await navigator.locks.request(storageKey, write);
  else write();
}
export async function upload(actor, file, kind = "portrait", withDetails = false) {
  if (!file || !["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw Error("Choose a JPG, PNG or WebP image.");
  if (file.size > 5 * 1024 * 1024)
    throw Error("Choose an image smaller than 5 MB.");
  const image = await createImageBitmap(file);
  if (!image.width || !image.height)
    throw Error("This image could not be opened.");
  image.close();
  if (mysqlBackend) {
    const result = await server(`upload?kind=${encodeURIComponent(kind)}`, undefined, {
      method: "POST", headers: { "Content-Type": file.type }, body: file, timeoutMs: kind === 'receipt' ? 45000 : 30000,
    });
    return withDetails ? result : result.path;
  }
  const path = `${actor.id}/${kind}/${crypto.randomUUID()}.${file.type.split("/")[1]}`;
  if (live) {
    const { error } = await supabase()
      .storage.from("registration-media")
      .upload(path, file, { contentType: file.type, upsert: false });
    check(error);
  } else await fileOperation("readwrite", (store) => store.put(file, path));
  return withDetails ? { path } : path;
}
export async function mediaUrl(path) {
  if (!path) return "";
  // Images kept in the database have a fixed address; no need to ask the server for it first.
  if (mysqlBackend && path.startsWith("db/")) return `/api/registration/media/blob?path=${encodeURIComponent(path)}`;
  if (mysqlBackend) return (await server(`media?path=${encodeURIComponent(path)}`)).url;
  if (!live && path.startsWith("assets/")) return `${process.env.NEXT_PUBLIC_BASE_PATH || ""}/${path}`; // the demonstration's sample photo
  if (live) {
    const { data, error } = await supabase()
      .storage.from("registration-media")
      .createSignedUrl(path, 3600);
    check(error);
    return data.signedUrl;
  }
  const file = await fileOperation("readonly", (store) => store.get(path));
  return file ? URL.createObjectURL(file) : "";
}
export const referenceImage = (role) =>
  `${process.env.NEXT_PUBLIC_BASE_PATH || ""}/${role === "bishop" ? "assets/brand/bishop-example-2.jpg" : "assets/brand/pastor-example.jpg"}`;

// Card and mobile-money checkout through Paystack; the server confirms every reference with the secret key.
export const paystackQuote = role => server('paystack/quote', { role });
export const paystackInitialize = (token, returnUrl) => server('paystack/initialize', { token, returnUrl });
export const paystackVerify = (reference) => server("paystack/verify", { reference });

export const telegramTest = () => server('settings/telegram-test', {});
export const emailTest = () => server('settings/email-test', {});
export const geminiTest = (key = '') => server('settings/gemini-test', key ? { key } : {});
// Admin › Emails (office, 3 Dec): search the log; "check" asks Resend first.
export const emailLog = ({ q = '', status = '', check = false } = {}) => server(`email-log?q=${encodeURIComponent(q)}&status=${encodeURIComponent(status)}`, check ? {} : undefined);
export const emailLogAvailable = mysqlBackend;
// Who looked at whose details (office, 3 Dec). Reports never get in the way of the page.
export const viewLogAvailable = mysqlBackend;
export const reportView = (body) => (mysqlBackend ? server('views', body).catch(() => null) : Promise.resolve(null));
export const viewLog = ({ q = '', what = '', person = '' } = {}) => server(`views?${person ? `person=${encodeURIComponent(person)}` : `q=${encodeURIComponent(q)}&what=${encodeURIComponent(what)}`}`);

export const apiKeysAvailable = mysqlBackend;
export const listKeys = () => server('keys');
export const issueKey = input => server('keys', input);
export const revokeKey = id => server('keys/revoke', { id });

export const accounts = (search = '', page = 1) => server(`accounts?search=${encodeURIComponent(search)}&page=${page}`);
export const removeAccounts = (body) => server('accounts/remove', body);
// Removed accounts are kept (office, 12 Dec) and can be brought back.
export const removedAccounts = (search = '') => server(`accounts/removed?search=${encodeURIComponent(search)}`);
export const bringBack = (id) => server('accounts/bring-back', { id });
export const importRemoved = (file) => server('accounts/removed/import', file);
// Sign-in email changes (17 Nov): the office directly; a member with a code sent to the new address.
export const officeChangeEmail = (user, email) => server('accounts/email', { user, email });
export const requestEmailChange = (email, password) => server('account/email-request', { email, password });
export const confirmEmailChange = (email, token) => server('account/email-confirm', { email, token });
export const logins = (user, before = '') => server(`logins?user=${encodeURIComponent(user)}&before=${encodeURIComponent(before)}`);

export const supportAvailable = mysqlBackend;
// The public directory needs no account. Locally it is the saved roll.
// Checking whether registration is open must not download the whole roster.
export const publicSignupStatus = () => mysqlBackend ? server('public-directory') : publicDirectory();
export async function publicDirectory() {
  if (mysqlBackend) return withCurrentRoster(await server("public-directory"));
  const v = visibleState(read(), { id: "public", email: "", office: false }, references, people);
  return { source: "original", photos: "confirmed", year: v.year, roll: v.roll, hidden: v.hidden, overrides: v.overrides, extraReferences: v.extraReferences, signup: v.signup, catalog: v.catalog };
}
export const settingsAvailable = mysqlBackend;
export const listSettings = () => server('settings');
export const saveSettings = values => server('settings', { values });
// Enquiries from Kuriake Castle's own pages (19 Nov). In the demo nothing is sent.
export const enquire = (input) => mysqlBackend ? server("enquiry", input) : Promise.resolve({ ok: true, delivered: false });
const SUPPORT_KEY = "drogs-registration-support";
// In the demo nothing leaves the browser; the report is kept so the flow can be
// checked end to end without pretending an email was sent.
export async function reportIssue(actor, input) {
  if (mysqlBackend) return server(actor ? "support" : "support-public", input);
  const saved = JSON.parse(localStorage.getItem(SUPPORT_KEY) || "[]");
  saved.push({ ...input, actor: actor?.email || "", at: new Date().toISOString() });
  localStorage.setItem(SUPPORT_KEY, JSON.stringify(saved.slice(-50)));
  return { ok: true, delivered: false };
}
// Office broadcasts go through the server's mailer; nothing to send in browser-only mode.
export const communicationAvailable = mysqlBackend;
export const sendBroadcast = (body) => server('communication/send', body);
