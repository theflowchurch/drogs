"use client";
import Accounts from './Accounts';
import ApiKeys from './ApiKeys';
import Settings, { Structure } from './Settings';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useCallback,
  useId,
  useRef,
  Children,
  isValidElement,
  cloneElement,
} from "react";
// Which door the person came through: the general sign-up or pastoral appointments.
const EntranceContext = createContext("general");
const OrganizationSiteContext = createContext("");
// A church site: the central workspace locked to one denomination (null elsewhere).
const ChurchContext = createContext(null);
// The bishops' sign-up from the Organisations and Councils pages (FELLOWSHIP).
const FellowshipContext = createContext(false);
// The sign-up demonstration (fellowship-demo.mjs): sample details that fill every step.
const DemoContext = createContext(null);
// Church sites name the church, never the central site, in what members read.
const useBrandName = () => { const church = useContext(ChurchContext), fellowship = useContext(FellowshipContext); return fellowship ? fellowship.name : church?.config.name || "Kuriake Castle"; };
// Links stay on the church site (or the bishops' sign-up) when there is one.
const usePagePath = () => { const site = useContext(OrganizationSiteContext), church = useContext(ChurchContext), fellowship = useContext(FellowshipContext); return (path) => fellowship && path === "signup" ? fellowshipSignupPath(base, fellowship) : church ? churchHref(church.path, path, base) : sitePath(site, path, base); };
import { ORGANIZATION_SITES, FLOW_GROUPS, peopleForSite, siteCatalog, siteOfOrganization, sitePath, organizationSiteKey } from "./organization-sites.mjs";
import * as api from "./client";
import { signupBishopChoices } from './signup-bishops.mjs';
import { denominationSite, churchPlacement, inChurch, churchOfDenomination, churchHref } from './denomination-sites.mjs';
import { fellowshipOf, fellowshipSignupPath, FELLOWSHIPS } from './fellowship.mjs';
import { FELLOWSHIP_DEMOS } from './fellowship-demo.mjs';
import { LegalFooter } from "./Docs";
import { DENOMINATIONS } from "./denominations.mjs";
import {
  ORGANIZATIONS,
  registrationEmail,
  AMOUNTS,
  feesOf,
  parseRoster,
  validateProfile,
  normalName,
  isLay,
  byRank,
  byOversight,
  namesAlike,
  nearMatches,
  dobClose,
  titleFor,
  recordTitle,
  BISHOP_TITLES_FEMALE,
  PASTOR_TITLES,
  withStanding,
  pastorsOf,
  pastorsByBishop,
  structureConflicts,
  caps,
  splitName,
  bySurname,
  placeOf,
  orgLabel,
  REFERENCE_FIELDS,
  catalogOf,
  overlayReferences,
  broadcastRecipients,
  SIGNUP_PAUSED,
  denominationListed,
  NO_DENOMINATION,
  logoFor,
  attireExample,
  paymentReference,
  referenceIndex,
  referenceMatches,
  directoryPeople,
  deadlineHidden,
  deadlineGoodIds,
  deadlineOf,
  officeRemoved,
  todoFor,
  inGoodStanding,
  claimDeadline,
  deadlineGroups,
  claimDaysLeft,
  confirmByOf,
  confirmEarly,
  orderChoicesOf,
  memberWarnings,
  awaitingBishop,
  bishopChoices,
  pastorsUnderBishop,
  pastorsWithBishops,
} from "./model.mjs";
import {
  currencyFor,
  loadRates,
  localAmount,
  rateFor,
} from "./exchange.mjs";
import PaymentOptions from './PaymentOptions';
import { paymentReady } from './manual-payments.mjs';
import { portraitStyle } from "../runtime/portrait-framing";
import PortraitImage from './PortraitImage';
import { shortDateTime, longDate, gmtDateTime } from "./format.mjs";
import EmailLog from "./EmailLog.jsx";
import ViewLog, { WhoLooked } from "./ViewLog.jsx";
import { accountRef } from "./account-ref.mjs";
import { rememberCode, markPrivate, setOpenRecord } from "./watch.mjs";
import { checkAttire, expectedAttire } from "./attire-check.mjs";
import DataExport from "./DataExport.jsx";
import people from "./public-people.json"; // without the people the office deleted or hid (29 Nov)
import { rosterFrom, publicRosterFrom } from "./live-roster.mjs";
import PageStructure from "./PageStructure.jsx";
import OrderGroupsPicker from "./OrderGroupsPicker.jsx";
import NewDenomination, { NEW_DENOMINATION } from "./NewDenomination.jsx";
import { orderGroupsOf, withOrderGroups, inGroup, groupNames, branchName, startingGroups, orderGroupOptions } from "./order-choices.mjs";
import { groupOfChurch, offeredChurches } from "./first-love-churches.mjs";
import { ORGANISATIONS as ORDER_STRUCTURE } from "./ministry-organisations.mjs";
const RosterContext = createContext(people);
// The office home is the office page already open: its address is never written in
// this code, which public pages share (office, 29 Nov).
const officeHome = () => (typeof window === "undefined" ? "#" : window.location.pathname);
import { photoProgress, photoTask, PHOTO_REASONS } from './photo-progress.mjs';
import { snapshotSync, changedFields } from './snapshot-sync.mjs';
// Everyone Kuriake Castle already knows. Bishops are the linkable approval references;
// the whole roster backs the Directory and the member search.
const references = people.filter((p) => p.role === "bishop");
const base = process.env.NEXT_PUBLIC_BASE_PATH || "";
// A self-contained preview for /directory-demo/. It deliberately never reads
// or writes the registration store: ten bishops appear as paid/confirmed and
// every other minister remains behind the dark public-directory silhouette.
// A temporary preview build: the front page opens the preview roll and plays the drone shot in black and white.
const PREVIEW = process.env.NEXT_PUBLIC_PREVIEW === "1";
// The front-page drone shot. React does not write the muted attribute into the page, and Safari
// refuses to autoplay a video it does not see as muted, so the element is muted from script and
// played explicitly; if the browser still refuses (Low Power Mode), the first touch starts it.
// The drone shot starts the moment the page loads: both files are named in the HTML
// itself with a media query, so the browser picks the 720p file on phones and the
// 1080p file on larger screens and begins downloading before any script runs. No
// poster: the first frame appears as soon as it is decoded.
function HeroVideo({ src }) {
  const ref = useRef(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.muted = true; v.defaultMuted = true; v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.setAttribute("webkit-playsinline", "");
    const start = () => v.play().catch(() => {});
    start();
    const onVisible = () => { if (!document.hidden) start(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pointerdown", start, { once: true });
    window.addEventListener("touchstart", start, { once: true, passive: true });
    return () => { document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("pointerdown", start); window.removeEventListener("touchstart", start); };
  }, []);
  return (
    <video ref={ref} className="reg-hero-video" autoPlay muted loop playsInline disablePictureInPicture disableRemotePlayback preload="auto" aria-hidden="true">
      <source src={src.replace("{size}", "1920")} media="(min-width: 900px)" type="video/mp4" />
      <source src={src.replace("{size}", "1280")} type="video/mp4" />
    </video>
  );
}
const directoryDemo = () => {
  const pastorsOf = (b) => people.filter((q) => q.role === "pastor" && q.bishop && namesAlike(q.bishop, b.name));
  const chosen = references.filter((b) => b.image && pastorsOf(b).length).sort(bySurname);
  const confirmed = [...chosen, ...chosen.flatMap((b) => pastorsOf(b).filter((q) => q.image).slice(0, 12))];
  return {
    source: "original",
    photos: "confirmed",
    year: 2027,
    roll: confirmed.map((person) => ({ ...person, id: `preview-${person.id}`, referenceId: person.id, paymentStatus: "verified" })),
    hidden: [],
    overrides: {},
    extraReferences: [],
  };
};
const statusLabel = {
  draft: "Draft",
  unclaimed: "Unclaimed",
  pending: "Awaiting office confirmation",
  denied: "Not approved",
  confirmed: "Confirmed",
  removed: "Removed from this year’s list",
  unpaid: "Not paid",
  rejected: "New payment proof needed",
  verified: "Payment verified",
};
const fieldLabel = {
  name: "name",
  gender: "gender",
  denomination: "denomination",
  church: "church",
  organization: "organization",
  country: "country",
  city: "city",
  email: "email",
  phone: "phone",
  dob: "date of birth",
  bishopName: "bishop (as typed)",
  bishopFirstName: "bishop first name",
  bishopLastName: "bishop last name",
};
const titleCase = (s) => (s ? s[0].toUpperCase() + s.slice(1) : "");
function Badge({ status, children }) {
  return (
    <span className={`reg-badge ${status}`}>
      {children || statusLabel[status] || status}
    </span>
  );
}
function Field({ label, children, wide = false, hint }) {
  const id = useId();
  return (
    <div className={`reg-field ${wide ? "wide" : ""}`}>
      <label htmlFor={id}>{label}</label>
      {Children.map(children, (child) =>
        isValidElement(child) &&
        ["input", "select", "textarea", Choice, TextChoice].includes(child.type)
          ? cloneElement(child, {
              id,
              "aria-describedby": hint ? `${id}-hint` : undefined,
            })
          : child,
      )}
      {hint && <small id={`${id}-hint`}>{hint}</small>}
    </div>
  );
}
function Empty({ title, children }) {
  return (
    <div className="reg-empty">
      <span className="empty-mark">◇</span>
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}
function Media({ path, alt, className = "" }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let cancelled = false,
      object = "";
    setUrl("");
    const load = () => {
      if (!path) return;
      api
        .mediaUrl(path)
        .then((u) => {
          object = u;
          if (!cancelled) setUrl(u);
          else if (u.startsWith("blob:")) URL.revokeObjectURL(u);
        })
        .catch(() => {});
    };
    load();
    const timer = api.live ? setInterval(load, 50 * 60 * 1000) : null;
    return () => {
      if (timer) clearInterval(timer);
      cancelled = true;
      if (object.startsWith("blob:")) URL.revokeObjectURL(object);
    };
  }, [path]);
  return url ? (
    <PortraitImage media={path} className={className} src={url} alt={alt} />
  ) : (
    <div className={`reg-placeholder ${className}`} aria-label={alt}>
      ◯
    </div>
  );
}
// Step through the people of a list from inside the dialog: arrow buttons,
// the keyboard's left/right keys, or a horizontal swipe on a phone.
const stepper = (list, selected, setSelected) => {
  const i = list.findIndex((p) => p.id === selected.id);
  return {
    onPrev: i > 0 ? () => setSelected(list[i - 1]) : undefined,
    onNext: i >= 0 && i < list.length - 1 ? () => setSelected(list[i + 1]) : undefined,
  };
};
// A member keeps their own record current: everything except the date of
// birth, with the same lists the sign-up form uses. Pastors can move to
// another registered bishop; the match is re-run.
// Office, 2 Dec: things in a member's own details that do not fit together, so they can fix them.
function MemberWarnings({ items }) {
  if (!items?.length) return null;
  return <div className="reg-member-warnings reg-field wide" role="note"><b>Please check your details</b><ul>{items.map((t) => <li key={t}>{t}</li>)}</ul></div>;
}
// The record of the bishop someone chose (their church, group and country), from our list.
const chosenBishopRecord = (state, bishopId, fallback) => {
  const refs = overlayReferences(rosterFrom(state, people), state);
  return refs.find((p) => p.id === bishopId && p.role === "bishop") || (fallback?.name ? refs.find((p) => p.role === "bishop" && normalName(p.name) === normalName(fallback.name)) || fallback : null);
};
function ProfileEditor({ current, state, actor, perform, onDone }) {
  const d = current.data;
  const site = useContext(OrganizationSiteContext);
  const church = useContext(ChurchContext);
  // Office, 27 Nov: on any page, members may move to any organization and church (the name stays).
  const catalog = state.catalog || catalogOf(state);
  // Branch and years (office, 22 Nov): theirs, else what their existing record holds, for them to complete.
  const branchRoster = useMemo(() => overlayReferences(rosterFrom(state, people), state), [state]);
  const [rec] = useState(() => (d.referenceId && branchRoster.find((x) => x.id === d.referenceId)) || {});
  const [f, setF] = useState({ firstName: d.firstName || "", lastName: d.lastName || "", gender: d.gender || "", dob: d.dob || "", title: d.title || "", organization: d.organization || "", denomination: d.denomination || "", country: d.country || "", city: d.city || "", phone: d.phone || "", bishopId: d.bishopId || "", bishopFirstName: d.bishopFirstName || "", bishopLastName: d.bishopLastName || "",
    church: d.church || rec.branch || "", yearAppointed: String(d.yearAppointed || rec.yearAppointed || ""), yearOrdained: String(d.yearOrdained || rec.yearOrdained || ""), yearConsecrated: String(d.yearConsecrated || rec.yearConsecrated || "") });
  const [busyPhoto, setBusyPhoto] = useState(false), [problem, setProblem] = useState("");
  const set = (k, v) => setF((x) => ({ ...x, [k]: v, ...(k === "organization" ? { denomination: "" } : {}) }));
  const countries = [...new Set([...overlayReferences(rosterFrom(state, people), state).map((x) => x.country), f.country].filter(Boolean))].sort();
  // Every bishop on our list (17 Nov). A different bishop means they must confirm the pastor again.
  const bishops = signupBishopChoices(state.bishops || [], overlayReferences(rosterFrom(state, people), state), f.organization);
  const pickBishop = (b) => { const parts = (b?.name || "").trim().split(/\s+/); setF((x) => ({ ...x, bishopId: b?.id || "", bishopFirstName: b ? parts.slice(0, -1).join(" ") : "", bishopLastName: b ? parts.at(-1) || "" : "" })); };
  const changedBishop = d.role === "pastor" && f.bishopId && f.bishopId !== d.bishopId;
  const denominations = offeredChurches(f.organization, catalog.denominations[f.organization] || [], f.denomination);
  const save = () => perform("update", { ...f, photoConfirmed: true }, "Your details were updated.").then((ok) => ok && onDone());
  const warnings = memberWarnings(catalog, { ...d, ...f, role: d.role }, d.role === "pastor" ? chosenBishopRecord(state, f.bishopId || d.bishopId, bishops.find((b) => b.id === (f.bishopId || d.bishopId))) : null);
  return (
    <div className="reg-fields reg-office-form">
      {/* Office, 19 Dec: members change their own name (a new surname after marriage). */}
      <Field label="First name"><input required maxLength={80} value={f.firstName} onChange={(e) => set("firstName", e.target.value)} autoComplete="given-name" /></Field>
      <Field label="Last name"><input required maxLength={80} value={f.lastName} onChange={(e) => set("lastName", e.target.value)} autoComplete="family-name" /></Field>
      <MemberWarnings items={warnings} />
      {/* Office, 27 Nov: members correct their own gender and date of birth. */}
      <Field label="Gender"><select value={f.gender} onChange={(e) => set("gender", e.target.value)}><option value="male">Male</option><option value="female">Female</option></select></Field>
      <Field label="Date of birth"><input type="date" min="1900-01-01" max={new Date(Date.now() - 86400000).toISOString().slice(0, 10)} value={f.dob} onChange={(e) => set("dob", e.target.value)} /></Field>
      {d.role === "pastor" && <Field label="Title"><select value={titleFor({ ...d, ...f })} onChange={(e) => set("title", e.target.value)}>{PASTOR_TITLES.filter((t) => t !== "Lady Rev." || f.gender === "female").map((t) => <option key={t}>{t}</option>)}</select></Field>}
      <Field label="WhatsApp number"><input value={f.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
      <Field label="Organization"><select value={f.organization} onChange={(e) => set("organization", e.target.value)}>{catalog.organizations.map((o) => <option key={o} value={o}>{orgLabel(o)}</option>)}</select></Field>
      {denominations.length > 0 && (
        <Field label="Denomination" wide={Boolean(f.addingDenomination)}>
          <select value={f.addingDenomination ? NEW_DENOMINATION : f.denomination} onChange={(e) => e.target.value === NEW_DENOMINATION
            ? setF((x) => ({ ...x, addingDenomination: true, denomination: x.newDenomination || "" }))
            : setF((x) => ({ ...x, addingDenomination: false, newDenomination: "", newDenominationGroup: "", newDenominationLogo: "", denomination: e.target.value }))}>
            <option value="">Select</option>{denominations.map((x) => <option key={x} value={x}>{caps(x)}</option>)}
            {d.role === "bishop" && <option value={NEW_DENOMINATION}>My denomination is not listed…</option>}
          </select>
          {d.role === "bishop" && f.addingDenomination && (
            <NewDenomination value={f} organization={f.organization} catalog={catalog} actor={actor}
              onChange={(patch) => setF((x) => ({ ...x, ...patch, denomination: patch.newDenomination ?? x.newDenomination ?? "" }))}
              onPick={(name) => setF((x) => ({ ...x, addingDenomination: false, newDenomination: "", newDenominationGroup: "", newDenominationLogo: "", denomination: name }))} />
          )}
        </Field>
      )}
      {/* Office, 27 Nov: any country, typed, with the ones we know suggested (people move countries). */}
      <Field label="Country where you currently serve"><input list="kc-edit-countries" value={f.country} onChange={(e) => set("country", e.target.value)} autoComplete="off" /><datalist id="kc-edit-countries">{countries.map((c) => <option key={c} value={c} />)}</datalist></Field>
      <Field label="City"><input value={f.city} onChange={(e) => set("city", e.target.value)} /></Field>
      <BranchField roster={branchRoster} denomination={f.denomination} value={f.church} onChange={(v) => set("church", v)} />
      <YearFields data={{ ...f, role: d.role, title: d.role === "pastor" ? titleFor({ ...d, ...f }) : f.title }} set={set} />
      {d.role === "bishop" && (
        <Field label="Your groups on the Order of Bishops" wide>
          <OrderGroupsPicker structure={state.pageStructure || ORDER_STRUCTURE} value={f.orderGroups ?? d.orderGroups ?? orderGroupsOf(state.pageStructure || ORDER_STRUCTURE, d.referenceId)} onChange={(v) => setF((x) => ({ ...x, orderGroups: v }))} branch={branchName(f.denomination, f.country)} />
        </Field>
      )}
      {d.role === "pastor" && (
        <Field label="Your bishop" wide hint={changedBishop ? "After you save, you will wait as unclaimed until this bishop confirms you. They will be emailed." : "To change your bishop, press Change and search for them. The new bishop will need to confirm you."}>
          <BishopSearch choices={bishops} value={f.bishopId} onPick={pickBishop} />
        </Field>
      )}
      <div className="reg-field wide">
        <label>Photo</label>
        <label className={`reg-secondary reg-file-button ${busyPhoto ? "busy" : ""}`}>
          {busyPhoto ? "Uploading…" : "Replace my photo"}
          <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busyPhoto} onChange={(e) => {
            const file = e.target.files?.[0]; e.target.value = ""; if (!file) return; setBusyPhoto(true); setProblem("");
            api.upload(actor, file, "portrait").then((key) => perform("update", { photo: key, photoConfirmed: true }, "Photo updated.")).catch((err) => setProblem(err.message || "The photo could not be uploaded.")).finally(() => setBusyPhoto(false));
          }} />
        </label>
      </div>
      {problem && <p className="reg-field wide reg-error-text" role="alert">{problem}</p>}
      <div className="reg-form-actions wide">
        <button type="button" className="reg-secondary" onClick={onDone}>Cancel</button>
        <button type="button" className="reg-primary" onClick={save}>Save changes</button>
      </div>
    </div>
  );
}
// Office broadcasts: pick who receives it, write it, confirm, send. Each
// person gets their own email addressed to them.
function Communication({ state, run }) {
  const [audience, setAudience] = useState("all"), [q, setQ] = useState(""), [picked, setPicked] = useState([]),
    [subject, setSubject] = useState(""), [message, setMessage] = useState(""), [confirming, setConfirming] = useState(false), [result, setResult] = useState(null);
  // Registered members and the original data's emails can both be picked.
  const members = [
    ...(state.profiles || []).filter((p) => p.email && !/@manual\.invalid$/.test(p.email)),
    ...overlayReferences(rosterFrom(state, people), state).map((p) => ({ ...p, ...(state.contacts?.[p.id] || {}) })).filter((p) => p.email).map((p) => ({ id: p.id, name: p.name, email: p.email, role: p.role, original: true })),
  ].sort((a, b) => a.name.localeCompare(b.name));
  const targets = broadcastRecipients(state, audience, picked, rosterFrom(state, people));
  const term = q.trim().toLowerCase();
  const matches = term ? members.filter((p) => !picked.includes(p.id) && (normalName(p.name).includes(normalName(q)) || p.email.toLowerCase().includes(term))).slice(0, 12) : [];
  const ready = subject.trim() && message.trim() && targets.length > 0;
  const send = () => run(async () => {
    const r = await api.sendBroadcast({ subject: subject.trim(), message: message.trim(), audience, ids: picked });
    setResult(r); setConfirming(false); setSubject(""); setMessage("");
  }, "Message on its way.");
  return (
    <div className="reg-communication">
      <section className="reg-card">
        <h2>Choose who will receive this email</h2>
        <div className="reg-audience" role="radiogroup" aria-label="Audience">
          {[["all", "Everyone registered"], ["bishops", "Registered bishops"], ["pastors", "Registered pastors"], ["original-all", "Everyone in existing records"], ["original-bishops", "Bishops in existing records"], ["original-pastors", "Pastors in existing records"], ["selected", "Selected people"]].map(([value, label]) => (
            <label key={value} className={audience === value ? "active" : ""}>
              <input type="radio" name="audience" value={value} checked={audience === value} onChange={() => setAudience(value)} />
              {label}
            </label>
          ))}
        </div>
        {audience === "selected" && (
          <div className="reg-recipients">
            <input type="search" aria-label="Find people" placeholder="Search by name or email" value={q} onChange={(e) => setQ(e.target.value)} />
            {matches.length > 0 && (
              <ul className="reg-recipient-matches">
                {matches.map((p) => (
                  <li key={p.id}><button type="button" className="reg-text" onClick={() => { setPicked([...picked, p.id]); setQ(""); }}>+ {p.name} <small>{p.role} · {p.email}{p.original ? " · existing records" : ""}</small></button></li>
                ))}
              </ul>
            )}
            {picked.length > 0 ? (
              <ul className="reg-recipient-chips">
                {picked.map((id) => { const p = members.find((m) => m.id === id); return p ? <li key={id}>{p.name}<button type="button" aria-label={`Remove ${p.name}`} onClick={() => setPicked(picked.filter((x) => x !== id))}>×</button></li> : null; })}
              </ul>
            ) : (
              <p className="reg-small">Nobody picked yet. Search above and tap a name to add them.</p>
            )}
          </div>
        )}
        <p className="reg-small">{targets.length.toLocaleString()} {targets.length === 1 ? "person" : "people"} will receive this email.{audience.startsWith("original") ? " Only people with an email address in the existing records are counted; some addresses may be out of date." : ""}</p>
      </section>
      <section className="reg-card">
        <h2>Message</h2>
        <div className="reg-fields">
          <Field label="Subject" wide><input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} /></Field>
          <Field label="Message" wide hint="Each email will be personalised with the recipient’s name."><textarea rows={8} value={message} onChange={(e) => setMessage(e.target.value)} /></Field>
        </div>
        {!api.communicationAvailable && <p className="reg-small">Sending works on the live site, where email is connected.</p>}
        {result && <p className="reg-small" role="status">{result.queued ? `Sending to ${result.queued.toLocaleString()} people in the background. It will take a few minutes; the result is recorded under History when it finishes.` : `Sent to ${result.sent.toLocaleString()} ${result.sent === 1 ? "person" : "people"}${result.waiting ? `; ${result.waiting.toLocaleString()} more will go out automatically once the daily email limit allows` : ""}${result.failed?.length ? `; ${result.failed.length} could not be delivered (${result.failed.slice(0, 3).join(", ")}${result.failed.length > 3 ? "…" : ""})` : ""}.`}</p>}
        <div className="reg-form-actions">
          {confirming ? (
            <>
              <span className="reg-small">Send this email to {targets.length.toLocaleString()} {targets.length === 1 ? "person" : "people"}?</span>
              <button type="button" className="reg-secondary" onClick={() => setConfirming(false)}>Cancel</button>
              <button type="button" className="reg-primary" onClick={send}>Send email</button>
            </>
          ) : (
            <button type="button" className="reg-primary" disabled={!ready || !api.communicationAvailable} onClick={() => setConfirming(true)}>Send email →</button>
          )}
        </div>
      </section>
    </div>
  );
}
// The on-device attire check's verdict, shown to the member under their upload.
// A photo without the official attire, without a plain white background, or without a face cannot go forward; more than one face is only flagged.
const attireBlocked = (check) => ["colour", "background", "no-face", "checking"].includes(check?.verdict);
function AttireNotice({ check, onChoose }) {
  if (!check || check.verdict === "ok" || check.verdict === "skipped") return null;
  if (check.verdict === "checking") return <p className="reg-small reg-attire-checking">Checking the photo…</p>;
  const hard = check.verdict === "colour" || check.verdict === "no-face";
  return (
    <div className="reg-attire-warning" role="alert">
      <b>{hard ? "This photo cannot be used." : "Please take another look at this photo."}</b> {check.note} {hard ? "Please upload a photo of yourself in your official attire, facing the camera, in front of a plain white background." : "You can choose a different photo, or continue if you are sure this one is right. The office will review it."}
      <div><button type="button" className="reg-secondary" onClick={onChoose}>Choose another photo</button></div>
    </div>
  );
}
const attireWords = (check) => !check ? "" : check.verdict === "ok" ? "Attire check: passed" : check.verdict === "no-face" ? "Attire check: no face detected" : check.verdict === "many-faces" ? "Attire check: more than one person" : check.verdict === "colour" ? (check.note?.includes("Background:") ? "Attire check: expected attire colour not seen; background not plain white" : "Attire check: expected attire colour not seen") : check.verdict === "background" ? "Attire check: background not plain white" : "";
// A denomination's logo: the record's own artwork, else the catalog's (asset path or uploaded key).
function DenominationLogo({ person, catalog }) {
  const src = person.denominationLogo || logoFor(catalog, person.denomination);
  if (!src) return null;
  return src.startsWith("assets/") ? <img src={`${base}/${src}`} alt="" /> : <Media path={src} alt="" className="reg-denomination-logo" />;
}
// Opening a pastor from a bishop's record leaves a trail, so the dialog can go back.
function useTrail(selected, setSelected) {
  const [trail, setTrail] = useState([]);
  const prev = trail.at(-1);
  return {
    open: (p) => { if (selected) setTrail((t) => [...t, selected]); setSelected(p); },
    step: (p) => { setTrail([]); setSelected(p); },
    close: () => { setTrail([]); setSelected(null); },
    back: prev ? () => { setTrail((t) => t.slice(0, -1)); setSelected(prev); } : undefined,
    backLabel: prev?.name,
  };
}
function Dialog({ title, onClose, onPrev, onNext, onBack, backLabel, children }) {
  const host = useRef(null),
    close = useRef(onClose),
    nav = useRef({}),
    touch = useRef(null);
  close.current = onClose;
  nav.current = { onPrev, onNext };
  useEffect(() => {
    const previous = document.activeElement;
    const focusable = () =>
      Array.from(
        host.current?.querySelectorAll(
          "button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href]",
        ) || [],
      );
    focusable()[0]?.focus();
    const key = (e) => {
      if (e.key === "Escape") close.current();
      if (!/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName || "")) {
        if (e.key === "ArrowLeft") nav.current.onPrev?.();
        if (e.key === "ArrowRight") nav.current.onNext?.();
      }
      if (e.key === "Tab") {
        const items = focusable(),
          first = items[0],
          last = items.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = old;
      previous?.focus?.();
    };
  }, []);
  return (
    <div className="reg-overlay">
      <section
        ref={host}
        className="reg-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => {
          const dx = e.changedTouches[0].clientX - (touch.current ?? e.changedTouches[0].clientX);
          if (dx > 70) nav.current.onPrev?.();
          if (dx < -70) nav.current.onNext?.();
        }}
      >
        {onBack && (
          <button type="button" className="reg-text reg-dialog-back" onClick={onBack}>
            ← Back to {backLabel || "the previous record"}
          </button>
        )}
        <div className="reg-section-head">
          <h2>{title}</h2>
          {(onPrev || onNext) && (
            <div className="reg-dialog-nav">
              <button className="reg-icon" onClick={onPrev} disabled={!onPrev} aria-label="Previous person">←</button>
              <button className="reg-icon" onClick={onNext} disabled={!onNext} aria-label="Next person">→</button>
            </div>
          )}
          <button className="reg-icon" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
export default function RegistrationApp({
  office = false,
  group = false, // the group chairmen's page, /group/ (office, 13 Dec)
  browse = false,
  directoryDemo: showDirectoryDemo = false,
  signup = false,
  entrance = "general",
  organizationSite = "",
  church: churchPath = "",
  fellowship: fellowshipProp = false,
  demo: demoMode = false,
}) {
  const demo = demoMode ? FELLOWSHIP_DEMOS[fellowshipProp === 'pastors' ? 'pastors' : 'bishops'] : null;
  if (demo) api.useLocalDemo(demo.storage, demo.seed); // this page only: nothing leaves the browser
  // fellowship: true or 'bishops' for the bishops' sign-up, 'pastors' for the pastors'.
  const fellowship = office || !fellowshipProp ? null : fellowshipOf(fellowshipProp === true ? 'bishops' : fellowshipProp);
  const churchConfig = office ? null : denominationSite(churchPath);
  // A church has one sign-up link for bishops and pastors; the form asks which.
  const openSignup = typeof signup === "string" || Boolean(churchConfig && signup);
  // Members sign in with their email; only the office and the browse-only
  // directory sit behind an access code.
  const gated = office && !group; // chairmen sign in with their own email, no office code
  const hero = !office && !browse && !signup;
  api.setDoor(office, group); // the server reads the member or office session cookie accordingly
  const [theme, setTheme] = useState("light"),
    [pub, setPub] = useState(() => showDirectoryDemo ? directoryDemo() : null),
    [sidebarHidden, setSidebarHidden] = useState(false),
    [signinOpen, setSigninOpen] = useState(false),
    [directoryRole, setDirectoryRole] = useState("bishop"),
    [gate, setGate] = useState(!gated),
    [actor, setActor] = useState(null),
    [checking, setChecking] = useState(true),
    [state, setState] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [tab, setTab] = useState(() => { const wanted = typeof sessionStorage !== "undefined" && sessionStorage.getItem("kc-open-tab"); if (wanted) sessionStorage.removeItem("kc-open-tab"); return wanted || (office ? "Directory" : "Registration"); }),
    [year, setYear] = useState(null);
  // Office always remains global, even if called with an organization scope.
  // A church site takes its organization from the office's live catalog.
  const church = useMemo(() => churchConfig ? churchPlacement(catalogOf(state), churchPath, FLOW_GROUPS) : null, [churchConfig, churchPath, state?.catalog]);
  const site = church ? siteOfOrganization(church.organization) : office ? "" : organizationSiteKey(organizationSite);
  const siteConfig = ORGANIZATION_SITES[site];
  const brand = fellowship || churchConfig || siteConfig;
  const home = fellowship ? fellowshipSignupPath(base, fellowship) : churchConfig ? churchHref(churchPath, "", base) : sitePath(site, "", base);
  const signupPath = fellowship ? fellowshipSignupPath(base, fellowship) : churchConfig ? `${home}signup/` : sitePath(site, "signup", base);
  // The page someone came from to sign in or sign up (office, 26 Nov), so signing out returns there.
  useEffect(() => {
    if (office) return;
    try {
      const from = document.referrer ? new URL(document.referrer) : null;
      if (/\/signup(\/|$)/.test(location.pathname) && from && from.origin === location.origin && from.pathname !== location.pathname && !/\/(signup|access)(\/|$)/.test(from.pathname)) localStorage.setItem("kc-signin-from", from.pathname + from.search + from.hash);
    } catch {}
  }, [office]);
  const snapshots = useRef(null), publicSnapshots = useRef(null), saving = useRef(0);
  if (!snapshots.current) snapshots.current = snapshotSync(api.snapshot, data => {
    setState(data);
    setYear(y => y || data.year);
  });
  if (!publicSnapshots.current) publicSnapshots.current = snapshotSync(api.publicDirectory, setPub);
  const refresh = useCallback(
    async (a = actor) => {
      if (a) await snapshots.current.refresh(a);
    },
    [actor],
  );
  async function run(fn, message) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
      if (message) setNotice(message);
      return true;
    } catch (e) {
      // A session the server no longer knows: back to sign-in instead of a dead end of failed saves.
      if (e.message === "Please sign in again.") { setActor(null); setState(null); setError("Your session has ended. Please sign in again. Nothing was saved."); return false; }
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const perform = async (name, payload, message) =>
    run(async () => {
      snapshots.current.invalidate();
      saving.current++;
      try { await api.action(actor, name, payload); await refresh(); }
      finally { saving.current--; }
    }, message);
  useEffect(() => {
    setChecking(true);
    api
      .currentActor(office)
      .then((current) => {
        setActor(previous => previous || current);
        // A signed-in member does not pass the office gate, and neither does a
        // remembered office session: the access code is typed once per browser
        // session (the stamp below), whoever is signed in.
        if (current && !gated) setGate(true);
      })
      // A failed session check (e.g. the server restarting after a deploy)
      // just means "not signed in"; visitors should not see a fetch error.
      .catch(() => {}) // A late failed read must not sign out a newly verified account.
      .finally(() => setChecking(false));
    const until = Number(
      sessionStorage.getItem("drogs-registration-gate") || 0,
    );
    setGate(!gated || until > Date.now());
  }, []);
  useEffect(() => {
    if (actor) {
      if (!gated) setGate(true); // the office gate only opens with the access code
      refresh().catch((e) => setError(e.message));
    }
  }, [actor, refresh, gated, office]);
  useEffect(() => {
    const saved = localStorage.getItem("kc-theme") === "dark" ? "dark" : "light";
    setTheme(saved);
    document.documentElement.dataset.theme = saved;
  }, []);
  // The old photo switch is gone; forget any choice a browser saved from it.
  useEffect(() => { try { localStorage.removeItem("kc-faces"); } catch {} }, []);
  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    localStorage.setItem("kc-theme", next);
    document.documentElement.dataset.theme = next;
  };
  useEffect(() => {
    setSidebarHidden(localStorage.getItem("kc-sidebar-hidden") === "yes");
    if (signup && location.hash === "#signin") setSigninOpen("signin");
    // The bishop / pastor links open straight onto the email box: email first,
    // then the code, then the form with that email locked in.
    else if (openSignup) setSigninOpen("signup");
    // A "Sign in" link to this same page only changes the #, so listen for it.
    const onHash = () => { if (signup && location.hash === "#signin") setSigninOpen("signin"); };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [signup]);
  const toggleSidebar = () => {
    const next = !sidebarHidden;
    setSidebarHidden(next);
    localStorage.setItem("kc-sidebar-hidden", next ? "yes" : "no");
  };
  const [pubError, setPubError] = useState("");
  // Office, 22 Dec: no server error is shown to visitors. A failed first load tries again by itself
  // (every few seconds) and only then says it is still opening; a failed refresh keeps the list shown.
  const publicRetry = useRef(null);
  const loadPublic = () => { publicSnapshots.current.refresh().then(() => setPubError("")).catch((e) => { setPubError(e.message || "waiting"); clearTimeout(publicRetry.current); publicRetry.current = setTimeout(loadPublic, 5000); }); };
  useEffect(() => {
    // The public directory needs no account at all.
    if (!browse || showDirectoryDemo) return;
    loadPublic();
    const timer = setInterval(loadPublic, 30000);
    window.addEventListener('focus', loadPublic);
    return () => { clearInterval(timer); clearTimeout(publicRetry.current); window.removeEventListener('focus', loadPublic); };
  }, [browse, showDirectoryDemo]);
  useEffect(() => {
    if (!actor) return;
    // Background refreshes stay quiet when the network hiccups; the next tick tries again.
    // Background refreshes stay quiet, except when the session has ended: then show sign-in.
    const update = () => { if (saving.current) return; refresh().catch((e) => { if (e.message === "Please sign in again.") { setActor(null); setState(null); setError("Your session has ended. Please sign in again."); } }); };
    window.addEventListener("storage", update);
    window.addEventListener("registration-change", update);
    const timer = setInterval(update, 30000);
    return () => {
      window.removeEventListener("storage", update);
      window.removeEventListener("registration-change", update);
      clearInterval(timer);
    };
  }, [actor, refresh]);
  // Office, 3 Dec: the site-wide guard learns who is signed in (their account code shows on
  // public pages too) and that this is a private page (blurred while switched away).
  const wasSignedIn = useRef(false);
  useEffect(() => {
    const signedIn = Boolean(actor?.id);
    if (signedIn && !office) rememberCode(accountRef(actor.id).replace(/^KC-/, ""));
    if (!signedIn && wasSignedIn.current && !office) rememberCode("");
    wasSignedIn.current = signedIn;
    markPrivate(signedIn && gate && !browse);
    return () => markPrivate(false);
  }, [actor?.id, office, gate, browse]);
  useEffect(() => {
    if (!gate) return;
    // Nothing to time out until a member is signed in; the office gate has its own stamp.
    if (!actor && !gated) return;
    // Someone who chose to stay signed in is not signed out for being idle. Read
    // after sign-in, so the box ticked on this sign-in is what counts.
    if (localStorage.getItem("kc-remember") === "yes") return;
    let timeout;
    const reset = () => {
      clearTimeout(timeout);
      // Only an access code earns the gate stamp; a member's email sign-in
      // must never unlock the office or the browse-only directory.
      if (gated)
        sessionStorage.setItem(
          "drogs-registration-gate",
          String(Date.now() + 1800000),
        );
      timeout = setTimeout(() => {
        api.signOut(office, false).finally(() => {
          setActor(null);
          setGate(!gated);
          sessionStorage.removeItem("drogs-registration-gate");
        });
      }, 1800000);
    };
    reset();
    window.addEventListener("pointerdown", reset);
    window.addEventListener("keydown", reset);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener("pointerdown", reset);
      window.removeEventListener("keydown", reset);
    };
  }, [gate, actor]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 6000);
    return () => clearTimeout(timer);
  }, [notice]);
  const isOffice = api.live ? Boolean(state?.office) : Boolean(actor?.office);
  const profile = state?.profiles.find((p) => p.id === actor?.id);
  const current = state?.registrations.find(
    (r) => r.userId === actor?.id && r.year === state.year,
  );
  const memberOrganization = current?.data?.organization || profile?.organization ||
    [...(state?.registrations || [])].filter(r => r.userId === actor?.id).sort((a, b) => b.year - a.year)[0]?.data?.organization;
  // The right fellowship's page (office, 19 Nov): a pastor who signs in on the bishops' page is taken
  // to the pastors' page, and a bishop on the pastors' page to the bishops', so the banner fits them.
  const memberRole = current?.data?.role || profile?.role ||
    [...(state?.registrations || [])].filter(r => r.userId === actor?.id).sort((a, b) => b.year - a.year)[0]?.data?.role;
  useEffect(() => {
    if (!fellowship || isOffice || demo || !memberRole || memberRole === fellowship.role) return;
    const right = Object.values(FELLOWSHIPS).find((f) => f.role === memberRole);
    if (right) location.replace(`${fellowshipSignupPath(base, right)}${location.hash}`);
  }, [fellowship, isOffice, demo, memberRole]);
  const scoped = (state?.registrations || []).filter(
    (r) => r.year === Number(year),
  );
  // Office navigation: seven tabs. People, Review and Settings hold a switch for their pages.
  const chair = office ? state?.chair || null : null; // a group chairman (office, 13 Dec)
  const SUBS = chair ? { Directory: ["Directory"], Review: ["Unclaimed", "Payments"], Settings: [] } : {
    Directory: ["Directory", "Existing records", "Past years", "Pastor lists"],
    Review: ["Approvals", "Unclaimed", "Payments", "Conflicts"],
    Settings: [...(api.settingsAvailable ? ["Settings"] : []), ...(api.apiKeysAvailable ? ["Accounts", "API keys"] : [])],
  };
  const SUB_LABEL = { Directory: "Roll of Good Standing", "Existing records": "Existing Records", "Past years": "Past Years", "Pastor lists": "Pastor Lists", "API keys": "API Keys" };
  const [sub, setSub] = useState({}); // which page is open inside People, Review and Settings
  const nav = chair ? ["Directory", "Review", "My group"] : office
    ? ["Dashboard", "To do", "Directory", "Photo tasks", "Review", "Data", "Communication", ...(api.emailLogAvailable ? ["Emails"] : []), ...(api.viewLogAvailable ? ["Who looked"] : []), "Denominations", "Bishops & Pastors pages", ...(SUBS.Settings.length ? ["Settings"] : [])]
    : [
        "Registration",
        // Bishops: To do sits next to My profile so it is in view on a phone too.
        ...(profile?.role === "bishop" && current && !["draft", "denied"].includes(current.status) ? ["To do"] : []),
        ...(current && current.status !== "draft" && !awaitingBishop(state, actor?.id) ? ROLL_TABS : []), // not while waiting for their bishop (office, 3 Dec)
        ...(profile?.role === "bishop" && current && !["draft", "denied"].includes(current.status)
          ? ["My pastors"]
          : []),
      ];
  const view = SUBS[tab] ? sub[tab] || SUBS[tab][0] : tab;
  const everyone = useMemo(() => rosterFrom(state || pub, people).filter(p => inChurch(church, p)), [state, pub, church]);
  const unclaimedPeople = everyone.filter(p => p.unclaimed);
  const photos = useMemo(() => office && state ? state.photoProgress || photoProgress(state, rosterFrom(state, people)) : null, [office, state]);
  const [photoFilter, setPhotoFilter] = useState('all');
  const openPhotoTasks = (status) => { setPhotoFilter(status); setTab('Photo tasks'); };
  // Records that contradict the office's group and denomination structure (Denominations tab).
  const conflicts = useMemo(() => (office && state ? structureConflicts(catalogOf(state), directoryPeople(state, publicRosterFrom(state, people), Number(year))) : []), [office, state, year]);
  async function logout() {
    await run(async () => {
      await api.signOut(office);
      // Members go back to the page they came from to sign in (office, 26 Nov), else this site's front page;
      // the office returns to its gate.
      if (!office) { let back = ""; try { back = localStorage.getItem("kc-signin-from") || ""; localStorage.removeItem("kc-signin-from"); } catch {} location.assign(back || home); return; }
      setSigninOpen(false);
      setActor(null);
      setState(null);
      setGate(!gated);
      sessionStorage.removeItem("drogs-registration-gate");
    });
  }
  if (api.configError)
    return (
      <div className="reg-app">
        <div className="reg-empty">
          <h1>Backend configuration is incomplete.</h1>
          <p>
            Configure both the Supabase project URL and public key, then
            rebuild.
          </p>
        </div>
      </div>
    );
  return (
    <EntranceContext.Provider value={entrance}>
    <OrganizationSiteContext.Provider value={site}>
    <ChurchContext.Provider value={church}>
    <FellowshipContext.Provider value={fellowship}>
    <DemoContext.Provider value={demo}>
    <RosterContext.Provider value={everyone}>
    <div className={`reg-app ${site ? `reg-organization-app organization-${site}` : ""} ${churchConfig ? "reg-church-app" : ""} ${fellowship ? "reg-fellowship-app" : ""}`} style={churchConfig ? { "--brand": churchConfig.accent } : undefined}>
      {!hero && !churchConfig && !fellowship && (
        <div
          className="reg-app-bg"
          style={{ backgroundImage: `url(${base}/assets/brand/castle-night.webp)` }}
          aria-hidden="true"
        />
      )}
      {!hero && <header className="reg-header">
        {gate && actor && !browse && (
          <button
            className="reg-sidebar-toggle"
            onClick={toggleSidebar}
            aria-label={sidebarHidden ? "Show side panel" : "Hide side panel"}
            aria-pressed={sidebarHidden}
            title={sidebarHidden ? "Show side panel" : "Hide side panel"}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <path d="M9 4v16" />
            </svg>
          </button>
        )}
        <a className="reg-brand" href={actor ? (office ? officeHome() : signupPath) : home} aria-label={brand?.shortName || "Kuriake Castle"}>
          {(!churchConfig || churchConfig.logo) && <span className="reg-brand-mark">
            <img src={`${base}/${brand?.logo || "assets/brand/castle-logo-blue.png"}`} alt="" />
          </span>}
          {(site !== "flow" || churchConfig || fellowship) && <strong>{brand?.shortName || "Kuriake Castle"}</strong>}
        </a>
        {/* Office, 20 Nov: on the bishops' and pastors' sign-up, Kuriake Castle's logo beside the title. */}
        {fellowship && <div className="kc-side-logo reg-fellowship-kc"><img src={`${base}/assets/brand/castle-logo-white.png`} alt="Kuriake Castle" width="1200" height="464"/><span>Kuriake Castle</span></div>}
        {gate && actor?.id && !office && <span className="reg-header-ref" aria-hidden="true">{accountRef(actor.id).replace(/^KC-/, "")}</span>}{/* office, 3 Dec: also in a screenshot of the top of the page */}
        <div className="reg-header-right">
          {gate && actor ? (
            <button className="reg-text" onClick={logout}>
              Sign out
            </button>
          ) : signup ? (
            <>
              <button className={openSignup ? "reg-text" : "reg-primary reg-signin-button"} onClick={() => setSigninOpen("signin")}>
                Sign in
              </button>
              {openSignup && (
                // Sign-up exists only on the bishop and pastor pages the office shares; the plain page is for signing in.
                <button className="reg-primary reg-signin-button" onClick={() => setSigninOpen("signup")}>
                  Sign up
                </button>
              )}
            </>
          ) : browse ? (
            <>
              {/* The public roll only offers sign-in; sign-up is reached from the bishop and pastor links the office shares. */}
              <a className="reg-primary reg-signin-button" href={`${signupPath}#signin`}>Sign in</a>
            </>
          ) : null}
          {/* No photo switch (office, 17 Nov): visitors and members only ever see photos of people in good standing. */}
          <button className="reg-theme-toggle" onClick={toggleTheme} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} title={theme === "dark" ? "Light mode" : "Dark mode"}>
            {theme === "dark" ? "☀" : "☾"}
          </button>
        </div>
      </header>}
      {showDirectoryDemo ? (
        <div className="reg-demo reg-directory-demo">
          <strong>Preview</strong> · every bishop with pastors, and their photographed pastors, are marked confirmed; everyone else stays dark.
        </div>
      ) : !api.live && !fellowship && !demo && (
        <div className="reg-demo">
          Saved in this browser only · email delivery and shared accounts are
          not connected ·{" "}
          <a href="https://kuriakecastle.org/">
            live site: kuriakecastle.org
          </a>
        </div>
      )}
      {!office && actor && !demo && <PaystackReturn actor={actor} run={run} refresh={refresh}/>}
      {error && (
        <div className="reg-alert error" role="alert">
          {error}
          {/reset your password using/i.test(error) && (
            <button type="button" className="reg-alert-action" onClick={() => { window.dispatchEvent(new Event("kc-start-reset")); setError(""); }}>
              Reset my password
            </button>
          )}
          {/not set a password yet/i.test(error) && (
            <button type="button" className="reg-alert-action" onClick={() => { window.dispatchEvent(new Event("kc-start-reset")); setError(""); }}>
              Create my password
            </button>
          )}
          {/could not find an account/i.test(error) && (
            <button type="button" className="reg-alert-action" onClick={() => { window.dispatchEvent(new Event("kc-start-signup")); setError(""); }}>
              Create an account
            </button>
          )}
          {/contact the office/i.test(error) && (
            <button type="button" className="reg-alert-action" onClick={() => { contactOffice(/already registered and confirmed under/i.test(error) ? `${error.replace(/ Please contact the office.*$/i, "")}\n\nThis pastor should move to me. Please move them to my list.` : /3 times/i.test(error) ? `I could not reset my password: ${error.replace(/ Please contact the office.*$/i, "")} Please help me reset it.` : error, document.querySelector('.reg-card input[type=email]')?.value || ""); setError(""); }}>
              Contact the office
            </button>
          )}
          <button onClick={() => setError("")} aria-label="Dismiss error">
            ×
          </button>
        </div>
      )}
      {!office && <ClosingNotice />}
      {notice && (
        <div className="reg-alert success" role="status">
          {notice}
          <button
            onClick={() => setNotice("")}
            aria-label="Dismiss notification"
          >
            ×
          </button>
        </div>
      )}
      {hero ? (
        <section className="reg-account signin reg-hero-page">
          <button className="reg-primary reg-signin-button reg-hero-signin" onClick={() => setSigninOpen("signin")}>
            Sign in
          </button>
          {signinOpen && (
            <Dialog title="Sign in" onClose={() => setSigninOpen(false)}>
              <AccountForm mode="signin" run={run} busy={busy} onActor={() => location.assign(signupPath)} />
            </Dialog>
          )}
          <HeroVideo src={`${base}/assets/brand/castle-hero-night-b-{size}.mp4`} />
          <h1 className="reg-hero-title">
            <img className={site ? "reg-organization-hero-logo" : ""} src={`${base}/${siteConfig?.heroLogo || siteConfig?.logo || "assets/brand/castle-logo-white.png"}`} alt={site === "flow" ? siteConfig.name : ""} />
            {site !== "flow" && (siteConfig?.name || "Kuriake Castle")}
          </h1>
          <a className="reg-enter" href={sitePath(site, "directory", base)}>
            <span className="reg-shimmer">View All Bishops and Pastors in Good Standing</span>
            <span className="reg-enter-arrow" aria-hidden="true">→</span>
          </a>
          {site && <GoodStandingNotice compact />}
          {site && <a className="reg-declaration-link" href={`${base}/declaration/`}>Read the Kuriake Castle Declaration <span aria-hidden="true">→</span></a>}
        </section>
      ) : !gate ? (
        <Gate
          office={office}
          onEnter={(code) => run(async () => {
            // The office code opens the door; the email and its code come next.
            // Office (17 Nov): the admin access code alone signs the office in.
            let signedIn = null;
            if (api.live) { const r = await api.officeCode(code); if (!r.ok) throw Error("That access code is not correct."); signedIn = r.actor || null; }
            else if (code !== "1234") throw Error("That access code is not correct.");
            sessionStorage.setItem("drogs-registration-gate", String(Date.now() + 1800000));
            setGate(true);
            if (signedIn) setActor(signedIn);
          })}
        />
      ) : browse ? (
        pub ? (
          <PublicDirectory data={{ ...pub, photos: pub.photos }} />
        ) : pubError ? (
          <div className="reg-loading" role="status">
            <p>Still opening the directory… This can take a moment. The page will update by itself.</p>
          </div>
        ) : (
          <div className="reg-loading" role="status">
            Opening the directory…
          </div>
        )
      ) : office && !actor && checking ? (
        <div className="reg-loading" role="status">
          Checking your sign-in…
        </div>
      ) : !actor ? (
        <Account
          office={office && !group}
          signup={signup}
          run={run}
          busy={busy}
          showVideo={!checking}
          onActor={(a) => {
            setSigninOpen(false);
            setActor(a);
          }}
          open={signinOpen}
          onSwitch={setSigninOpen}
          onClose={() => setSigninOpen(false)}
        />
      ) : !state ? (
        <div className="reg-loading" role={error ? "alert" : "status"}>
          {error ? <><p>Your workspace could not be opened.</p><button type="button" className="reg-primary" onClick={() => run(refresh)}>Try again</button></> : "Opening your workspace…"}
        </div>
      ) : office && !isOffice ? (
        <Empty title={group ? "This page is for group chairmen" : "Office access is required"}>
          {group ? "Your account is not the chairman of a group. Please contact the office." : "This account has not been assigned office access."}
        </Empty>
      ) : (
        churchConfig && !church.organization ?
        <Empty title="Registration is not open on this site yet">Please contact the office to register with {churchConfig.name}.</Empty> :
        churchConfig && current?.data?.organization && !inChurch(church, current.data) ?
        <Empty title="Open your church’s site"><a className="reg-primary" href={churchOfDenomination(current.data.denomination) ? churchHref(churchOfDenomination(current.data.denomination), "signup", base) : sitePath(siteOfOrganization(current.data.organization), "signup", base)}>Continue to your church’s site →</a></Empty> :
        site && memberOrganization && siteOfOrganization(memberOrganization) !== site ?
        <Empty title="Open your organization’s site"><a className="reg-primary" href={sitePath(siteOfOrganization(memberOrganization), "signup", base)}>Continue to {ORGANIZATION_SITES[siteOfOrganization(memberOrganization)]?.name || "Kuriake Castle"} →</a></Empty> :
        <div className={`reg-shell ${sidebarHidden ? "sidebar-collapsed" : ""}`}>
          <aside className="reg-sidebar">
            <span className="reg-eyebrow">
              {chair ? chair.group : office ? "Administration" : "Your workspace"}
            </span>
            <div className="reg-nav">
              {nav.map((n) => (
                <button
                  key={n}
                  className={tab === n ? "active" : ""}
                  onClick={() => {
                    setTab(n);
                    setError("");
                    setNotice("");
                  }}
                >
                  <span>
                    {n === "Registration" && current && current.status !== "draft"
                      ? "My profile"
                      : n}
                  </span>
                  {n === "To do" && state && todoFor(state, actor).total > 0 && <b>{todoFor(state, actor).total}</b>}
                  {n === "Review" && scoped.filter((r) => r.status === "unclaimed" || r.status === "pending").length + scoped.filter((r) => r.payment === "pending").length + conflicts.length + unclaimedPeople.length > 0 && (
                    <b>
                      {scoped.filter((r) => r.status === "unclaimed" || r.status === "pending").length + scoped.filter((r) => r.payment === "pending").length + conflicts.length + unclaimedPeople.length}
                    </b>
                  )}
                </button>
              ))}
              {/* Office, 13 Dec: a chairman's own account opens his group's administration, and back. */}
              {!office && state?.chairOf && <button type="button" className="reg-nav-chair" onClick={() => location.assign(`${base}/group/`)}><span>Group admin: {state.chairOf}</span></button>}
              {chair && <button type="button" onClick={() => location.assign(signupPath)}><span>← Back to my account</span></button>}
            </div>
            <div className="reg-side-note">
              <b>
                {chair ? `Chairman, ${chair.group}` : office
                  ? "Every bishop and pastor. Every year."
                  : profile?.name || `Welcome to ${fellowship ? fellowship.name : churchConfig?.name || "Kuriake Castle"}`}
              </b>
              <p>
                {chair ? "You can do everything for your group’s bishops and pastors, except deleting. For anything else, contact the office." : office
                  ? "Once registration is confirmed, the bishop or pastor appears in the directory. Unclaimed pastors remain under review."
                  : actor.email}
              </p>
              <small>{api.live ? "Secure access" : "Local account"}</small>
            </div>
          </aside>
          <main className={`reg-main ${tab === "Dashboard" ? "reg-main-flush" : ""}`} aria-busy={busy}>
            <fieldset className="reg-workspace-fieldset" disabled={busy}>
              {tab === "Dashboard" && (
                <>
                  {state.emailsWaiting?.count > 0 && (
                    <div className="reg-conflict-banner" role="status">
                      <b>{state.emailsWaiting.count.toLocaleString()} {state.emailsWaiting.count === 1 ? "email is" : "emails are"} waiting to be sent because the daily email limit was reached.</b>
                      <span>They go out automatically, oldest first{state.emailsWaiting.nextTry ? `; next try ${shortDateTime(state.emailsWaiting.nextTry)}` : ""}. Nothing needs doing.</span>
                    </div>
                  )}
                  <div className="reg-dash-todo"><OfficeTodo state={state} actor={actor} perform={perform} onOpen={(v) => { setTab("Review"); setSub({ ...sub, Review: v }); }} /></div>
                  {conflicts.length > 0 && (
                    <div className="reg-conflict-banner" role="alert">
                      <b>{conflicts.length.toLocaleString()} {conflicts.length === 1 ? "record contradicts" : "records contradict"} the group and denomination structure.</b>
                      <button type="button" className="reg-text" onClick={() => { setTab("Review"); setSub({ ...sub, Review: "Conflicts" }); }}>Review the conflicts →</button>
                    </div>
                  )}
                  <section className="reg-dashboard-photos">
                    <h2>Pastor photos</h2>
                    <PhotoSummary progress={photos} onSelect={openPhotoTasks} />
                  </section>
                  <section className="reg-dashboard-activity">
                    <History state={state} records={scoped} office={office} actor={actor} year={Number(year)} perform={perform} />
                  </section>
                </>
              )}
              {tab === "Registration" && !office && todoFor(state, actor).total > 0 && (
                <div className="reg-conflict-banner reg-todo-banner" role="status">
                  <b>{todoFor(state, actor).total === 1 ? "A pastor is" : `${todoFor(state, actor).total} pastors are`} waiting for you to confirm.</b>
                  <button type="button" className="reg-text" onClick={() => setTab("To do")}>Open To do →</button>
                </div>
              )}
              {tab === "Registration" && !office && state.chairOffer && <ChairOffer offer={state.chairOffer} perform={perform} />}
              {tab === "Registration" && (
                <Participant
                  fixedRole={typeof signup === "string" ? signup : ""}
                  actor={actor}
                  state={state}
                  current={current}
                  profile={profile}
                  perform={perform}
                  run={run}
                  busy={busy}
                  refresh={refresh}
                />
              )}
              {tab !== "Registration" && tab !== "Dashboard" && (
                <>
                  <div className="reg-page-heading">
                    <div>
                      <span className="reg-eyebrow">
                        {chair ? `KURIAKE CASTLE / ${chair.group.toUpperCase()}` : office ? "KURIAKE CASTLE / OFFICE" : `${fellowship ? fellowship.name.toUpperCase() : churchConfig ? churchConfig.name.toUpperCase() : "KURIAKE CASTLE"} / YOUR MINISTRY`}
                      </span>
                      <h1>
                        {view === "Directory"
                          ? directoryHeading(directoryRole)
                          : view === "Past years"
                            ? "Past Years"
                          : view === "Existing records"
                            ? `Existing ${directoryRole === "bishop" ? "Bishops" : directoryRole === "lay" ? "Lay Presidents" : "Pastors"} Records`
                            : view === "Unclaimed"
                              ? "Unclaimed Pastors"
                              : view === "Pastor lists" ? "Pastor Lists" : view === "API keys" ? "API Keys" : view}
                      </h1>
                      <p>
                        {
                          {
                            Directory: "Everyone who has completed their registration for this year appears here",
                            "Existing records":
                              "These are the bishops and pastors already in our records before this year’s registration. Green means confirmed. Red means not yet registered or confirmed.",
                            "Past years":
                              "Those who were in good standing in an earlier year. People a deadline took off the pages are found here.",
                            Unclaimed:
                              "Pastors who have registered but are waiting for a bishop to confirm that they belong to their ministry.",
                            Approvals:
                              "Bishops who match our existing records are approved automatically. Those who do not match will appear here for the Archbishop’s approval.",
                            "My pastors":
                              "Submit and maintain the names of the pastors under your oversight.",
                            "Pastor lists":
                              "View the pastors submitted by each bishop and see who has been confirmed, unclaimed or removed. Bishops can only see their own pastors under “My pastors”.",
                            Payments:
                              "Review payment proof and confirm payments received.",
                            Conflicts:
                              "Records that contradict the group and denomination structure kept under Denominations. The structure is the authority; correct the record or the structure.",
                            History: "View previous registration years and activity.",
                            Communication: "Send an email to everyone, all bishops, all pastors, or selected people.",
                            Denominations: "Organisations, their denominations and logos, and the UD – OLGC groups.",
                            "My group": "Your group’s denominations and their logos, and handing over to the next chairman.",
                            Accounts: "See who has created an account and when they last signed in.",
                            'Photo tasks': "See exactly which pastors need a photo or a replacement. Counts update after a saved upload, and refresh every 30 seconds.",
                            "API keys": "Create secure, read-only access for applications connected to Kuriake Castle.",
                            Settings: "Manage registration, payments, email, access and other system settings.",
                          }[view]
                        }
                      </p>
                      {SUBS[tab] && SUBS[tab].length > 1 && (
                        <div className="reg-switch reg-subnav" role="group" aria-label={`${tab} pages`}>
                          {SUBS[tab].map((v) => (
                            <button key={v} type="button" aria-pressed={view === v} className={view === v ? "active" : ""} onClick={() => setSub({ ...sub, [tab]: v })}>
                              {SUB_LABEL[v] || v}
                              {v === "Unclaimed" && scoped.filter((r) => r.status === "unclaimed").length + unclaimedPeople.length > 0 && <b>{scoped.filter((r) => r.status === "unclaimed").length + unclaimedPeople.length}</b>}
                              {v === "Approvals" && scoped.filter((r) => r.status === "pending").length > 0 && <b>{scoped.filter((r) => r.status === "pending").length}</b>}
                              {v === "Payments" && scoped.filter((r) => r.payment === "pending").length > 0 && <b>{scoped.filter((r) => r.payment === "pending").length}</b>}{/* payments to check (office, 29 Nov) */}
                              {v === "Conflicts" && conflicts.length > 0 && <b>{conflicts.length}</b>}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  {tab === "My group" && chair && <ChairGroup state={state} actor={actor} perform={perform} run={run} />}
                  {tab === "Communication" && <Communication state={state} run={run} />}
                  {tab === "Emails" && office && <EmailLog run={run} />}
                  {tab === "Who looked" && office && <ViewLog run={run} />}
                  {tab === "To do" && (office
                    ? <OfficeTodo state={state} actor={actor} perform={perform} onOpen={(v) => { setTab("Review"); setSub({ ...sub, Review: v }); }} />
                    : todoFor(state, actor).total ? <BishopTodo state={state} actor={actor} perform={perform} /> : <p className="reg-small">Nothing waiting. When a pastor registers under you, they will appear here and you will get an email.</p>)}
                  {tab === "Denominations" && <div className="reg-settings-list"><Structure state={state} perform={perform} actor={actor} show={["orgs", "groups"]} /></div>}
                  {tab === "Bishops & Pastors pages" && <PageStructure state={state} perform={perform} />}
                  {tab === "Data" && <DataExport state={state} people={everyone} year={Number(year)} />}
                  {view === "Accounts" && <Accounts run={run} />}
                  {view === "API keys" && <ApiKeys run={run} />}
                  {view === "Settings" && <Settings run={run} state={state} perform={perform} actor={actor} />}
                  {view === "Directory" &&
                    (office ? (
                      <Directory
                        state={state}
                        year={Number(year)}
                        role={directoryRole}
                        setRole={setDirectoryRole}
                        perform={perform}
                        actor={actor}
                        mode="registered"
                      />
                    ) : null)}
                  {/* Members see the whole roll here, whichever church or group page they signed in on (19 Nov). */}
                  {rollTabRole(tab) && (
                    <OrganizationSiteContext.Provider value="">
                      <ChurchContext.Provider value={null}>
                        <PublicDirectory
                          key={tab}
                          data={{ referencePeople: state.referencePeople, source: state.publicDirectory || "original", photos: state.publicPhotos, roll: state.roll || [], catalog: catalogOf(state), year: state.year, hidden: state.hidden, overrides: state.overrides, extraReferences: state.extraReferences }}
                          embedded
                          role={rollTabRole(tab)}
                        />
                      </ChurchContext.Provider>
                    </OrganizationSiteContext.Provider>
                  )}
                  {view === "Past years" && <PastYears state={state} role={directoryRole} setRole={setDirectoryRole} perform={perform} actor={actor} />}
                  {view === "Existing records" && (
                    <Directory
                      state={state}
                      year={Number(year)}
                      role={directoryRole}
                      setRole={setDirectoryRole}
                      perform={perform}
                      actor={actor}
                      mode="original"
                    />
                  )}
                  {view === 'Photo tasks' && (
                    <PhotoTasks state={state} progress={photos} filter={photoFilter} setFilter={setPhotoFilter} perform={perform} actor={actor} refresh={() => run(() => refresh())} />
                  )}
                  {view === "Unclaimed" && (
                    <ReviewQueue
                      records={scoped.filter((r) => r.status === "unclaimed")}
                      floating={unclaimedPeople}
                      state={state}
                      perform={perform}
                      actor={actor}
                      office={office}
                      canEdit={Number(year) === state.year}
                    />
                  )}
                  {view === "Approvals" && (
                    <BishopApprovals
                      records={scoped}
                      directory={state.directory || []}
                      state={state}
                      actor={actor}
                      perform={perform}
                      canEdit={Number(year) === state.year}
                    />
                  )}
                  {view === "Payments" && (
                    <Payments
                      records={scoped}
                      perform={perform}
                      canEdit={Number(year) === state.year}
                    />
                  )}
                  {view === "Conflicts" && <StructureConflicts conflicts={conflicts} />}
                  {view === "My pastors" && !office && <BishopTodo state={state} actor={actor} perform={perform} />}
                  {view === "My pastors" && !office && <AskForPastors state={state} actor={actor} perform={perform} />}
                  {(view === "My pastors" || view === "Pastor lists") && (
                    <Roster
                      state={state}
                      year={Number(year)}
                      actor={actor}
                      office={office}
                      perform={perform}
                    />
                  )}

                </>
              )}
            </fieldset>
            {!office && actor?.id && <p className="reg-account-ref" aria-hidden="true">{accountRef(actor.id).replace(/^KC-/, "")}</p>}{/* office, 3 Dec: traces a screenshot to the account */}
          </main>
          <HelpButton actor={actor} run={run} />
        </div>
      )}
      {!actor && <HelpButton actor={null} run={run} />}
      <LegalFooter hidden={fellowship} />
    </div>
    </RosterContext.Provider>
    </DemoContext.Provider>
    </FellowshipContext.Provider>
    </ChurchContext.Provider>
    </OrganizationSiteContext.Provider>
    </EntranceContext.Provider>
  );
}
// Anyone stuck can report it from any screen. The office receives an email,
// with an optional Telegram heads-up, when the connected backend is running.
// An error that asks someone to contact the office can open this form straight
// away, already filled in (17 Nov): window "kc-contact-office" with the text.
export const contactOffice = (text, contact = "") => window.dispatchEvent(new CustomEvent("kc-contact-office", { detail: { text, contact } }));
// A member changes the email they sign in with (17 Nov): current password, then
// a code sent to the new address proves it is theirs and typed correctly.
function EmailChange({ actor, run, refresh, onDone }) {
  const [email, setEmail] = useState(""), [again, setAgain] = useState(""), [password, setPassword] = useState(""), [code, setCode] = useState(""), [sent, setSent] = useState(false), [problem, setProblem] = useState("");
  return <form className="reg-email-change" onSubmit={(e) => { e.preventDefault(); setProblem("");
    if (!sent && email.trim().toLowerCase() !== again.trim().toLowerCase()) { setProblem("The two email addresses do not match."); return; }
    run(async () => {
      if (!sent) { await api.requestEmailChange(email, password); setSent(true); return; }
      await api.confirmEmailChange(email, code);
      await refresh?.();
      onDone?.();
    }, sent ? "Your email has been changed. Use the new address to sign in from now on." : undefined);
  }}>
    <p className="reg-small">You sign in with <b>{actor.email}</b>. We will send a code to the new address to make sure it is yours and typed correctly.</p>
    <Field label="New email address"><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} readOnly={sent} autoComplete="email" /></Field>
    {!sent && <Field label="Type the new email again"><input type="email" required value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="off" /></Field>}
    {!sent && <Field label="Your current password"><input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></Field>}
    {sent && <Field label={`Code sent to ${email}`}><input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" pattern="[0-9]{6}" required autoComplete="one-time-code" /></Field>}
    {sent && <p className="reg-small">Not there? Check your spam folder. <button type="button" className="reg-text" onClick={() => { setSent(false); setCode(""); }}>Change the address or send a new code</button></p>}
    {problem && <p className="reg-receipt-error" role="alert">{problem}</p>}
    <button className="reg-primary full">{sent ? "Confirm new email →" : "Send code to the new email →"}</button>
  </form>;
}
export function HelpButton({ actor, run }) {
  const [open, setOpen] = useState(false),
    [message, setMessage] = useState(""),
    [contact, setContact] = useState(""),
    [sent, setSent] = useState(false);
  useEffect(() => {
    const openWith = (e) => { setMessage(String(e.detail?.text || "")); setContact(actor?.email || e.detail?.contact || ""); setSent(false); setOpen(true); };
    window.addEventListener("kc-contact-office", openWith);
    return () => window.removeEventListener("kc-contact-office", openWith);
  }, [actor?.email]);
  return (
    <>
      <button
        className="reg-help-button"
        onClick={() => {
          setOpen(true);
          setSent(false);
          setContact(actor?.email || "");
        }}
      >
        <span aria-hidden="true">?</span> Any issues?
      </button>
      {open && (
        <Dialog title="Report a problem" onClose={() => setOpen(false)}>
          {sent ? (
            <div className="reg-status-message confirmed">
              <h3>Thank you — the office has your report.</h3>
              <p>
                {api.supportAvailable
                  ? "Someone will look at it and reply to the address you gave."
                  : "This copy is not connected to the office mailbox, so nothing was sent. On kuriakecastle.org this reaches the office by email."}
              </p>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  await api.reportIssue(actor, { message, contact });
                  setMessage("");
                  setSent(true);
                });
              }}
            >
              <p className="reg-small">
                Tell us what happened and what you were trying to do. Do not
                include passwords or payment card numbers.
              </p>
              <Field label="What went wrong?">
                <textarea
                  rows={5}
                  required
                  minLength={5}
                  maxLength={4000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="I tried to upload my receipt and it would not accept the photo."
                />
              </Field>
              <Field label="Email for a reply">
                <input
                  type="email"
                  value={contact}
                  required={!actor}
                  onChange={(e) => setContact(e.target.value)}
                  autoComplete="email"
                />
              </Field>
              <button className="reg-primary full">Send to the office →</button>
            </form>
          )}
        </Dialog>
      )}
    </>
  );
}
function Gate({ office, onEnter }) {
  const [password, setPassword] = useState(""),
    [error, setError] = useState("");
  return (
    <section className="reg-gate">
      <div className="reg-gate-glow" />
      <div className="reg-gate-inner">
        <img src={`${base}/assets/brand/castle-logo-white.png`} alt="" />
        <h1>
          <em>Kuriake Castle</em>
        </h1>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setError("");
            if (!(await onEnter(password))) setError("That access code is not correct.");
          }}
        >
          <label className="sr-only" htmlFor="entrance">
            Access code
          </label>
          <input
            id="entrance"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Kuriake Castle"
            type="password"
            required
            autoComplete="current-password"
          />
          <button className="reg-primary">
            Enter <span>→</span>
          </button>
        </form>
        {error && <p role="alert">{error}</p>}
      </div>
    </section>
  );
}
// Members (17 Nov): sign up with email and a password typed twice; sign in with
// email and password; "Forgot password?" emails a code to set a new one.
function PasswordForm({ signup, onSwitch, run, busy, onActor }) {
  const church = useContext(ChurchContext), fellowship = useContext(FellowshipContext), site = useContext(OrganizationSiteContext);
  const demo = useContext(DemoContext), entrance = useContext(EntranceContext);
  const [view, setView] = useState(signup ? "signup" : "signin"); // signup | signin | forgot | reset
  const [email, setEmail] = useState(() => demo?.email || ""), [password, setPassword] = useState(() => demo ? "demonstration" : ""), [confirm, setConfirm] = useState(() => demo ? "demonstration" : "");
  const [code, setCode] = useState(""), [remember, setRemember] = useState(false), [problem, setProblem] = useState(""), [emailAgain, setEmailAgain] = useState(() => demo?.email || "");
  const [paused, setPaused] = useState(null);
  useEffect(() => {
    if (!signup) return;
    let live = true;
    api.publicSignupStatus().then((d) => { const flag = entrance === "appointments" ? d?.signup?.appointments : d?.signup; if (live && flag?.closed) setPaused(flag.notice || SIGNUP_PAUSED); }).catch(() => {});
    return () => { live = false; };
  }, [signup, entrance]);
  // "Reset my password" on the five-wrong-passwords message opens the reset step here.
  useEffect(() => { const go = () => { setProblem(""); setView("forgot"); }; window.addEventListener("kc-start-reset", go); return () => window.removeEventListener("kc-start-reset", go); }, []);
  // "Create an account" on the no-account message keeps the typed email.
  useEffect(() => { const go = () => { setProblem(""); setPassword(""); setConfirm(""); if (onSwitch) onSwitch("signup"); else setView("signup"); }; window.addEventListener("kc-start-signup", go); return () => window.removeEventListener("kc-start-signup", go); }, [onSwitch]);
  const signinHref = `${fellowship ? fellowshipSignupPath(base, fellowship) : church ? churchHref(church.path, "signup", base) : sitePath(site, "signup", base)}#signin`;
  const signupHref = signinHref.replace(/#signin$/, "");
  if (paused && view === "signup") return <div className="reg-paused" role="status"><h3>{entrance === "appointments" ? "Appointment registration is paused" : "Sign-up is paused"}</h3><p>{paused}</p><p className="reg-small">Already registered? Use Sign in instead.</p></div>;
  const twice = view === "signup" || view === "reset";
  const submit = (e) => {
    e.preventDefault(); setProblem("");
    // A mistyped email at sign-up would lock the person out of a password reset (17 Nov).
    if (view === "signup" && email.trim().toLowerCase() !== emailAgain.trim().toLowerCase()) { setProblem("The two email addresses do not match. Please check them."); return; }
    if (twice && password !== confirm) { setProblem("The two passwords do not match. Please type them again."); return; }
    if (twice && password.length < 8) { setProblem("Choose a password of at least 8 characters."); return; }
    run(async () => {
      if (!api.live || demo) { onActor(api.demoSignIn(email, false, view === "signin" ? "signin" : "signup")); return; } // demonstration: this browser only
      localStorage.setItem("kc-remember", remember ? "yes" : "no");
      if (view === "signup") { const created = await api.passwordSignup(email, password, entrance, remember); try { sessionStorage.setItem(WELCOME_KEY, "1"); } catch {} onActor(created); }
      else if (view === "signin") onActor(await api.passwordLogin(email, password, remember));
      else if (view === "forgot") { await api.requestCode(email, "reset", entrance, fellowship ? fellowship.path : church?.path || ""); setPassword(""); setConfirm(""); setView("reset"); }
      else onActor(await api.resetPassword(email, code, password, remember));
    });
  };
  return (
    <form className="reg-card" onSubmit={submit}>
      {entrance === "appointments" && view === "signup" && <p className="reg-eyebrow reg-entrance-note">PASTORAL APPOINTMENT · registering a newly appointed bishop or pastor</p>}
      {view === "forgot" && <p className="reg-small">Enter your email and we will send you a code to set a new password.</p>}
      <Field label="Email address">
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} readOnly={view === "reset"} autoComplete="email" />
      </Field>
      {view === "signup" && <Field label="Type your email again">
        <input type="email" required value={emailAgain} onChange={(e) => setEmailAgain(e.target.value)} autoComplete="off" onPaste={(e) => e.preventDefault()} />
      </Field>}
      {view === "reset" && <Field label="Code from your email">
        <input value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" inputMode="numeric" required pattern="[0-9]{6}" />
      </Field>}
      {view === "reset" && <p className="reg-small reg-code-help">We sent a 6-digit code to {email}. Check your spam folder too. <button type="button" className="reg-text" onClick={() => contactOffice(`I asked for a password reset code for ${email}, but it has not arrived. Please help me reset my password.`, email)}>Didn’t get the code? Contact the office</button></p>}
      {view !== "forgot" && <Field label={view === "reset" ? "New password" : view === "signup" ? "Create a password" : "Password"}>
        <input type="password" required minLength={view === "signin" ? undefined : 8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={view === "signin" ? "current-password" : "new-password"} />
      </Field>}
      {twice && <Field label="Type the password again">
        <input type="password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
      </Field>}
      {twice && <p className="reg-small">At least 8 characters.</p>}
      {problem && <p className="reg-receipt-error" role="alert">{problem}</p>}
      {view !== "forgot" && <label className="reg-check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /><span>Keep me signed in on this device for 30 days.</span></label>}
      <button className="reg-primary full" disabled={busy}>
        {busy ? "Please wait…" : view === "signup" ? "Create account" : view === "signin" ? "Sign in" : view === "forgot" ? "Send reset code" : "Save new password and sign in"} →
      </button>
      {view === "signin" && <button type="button" className="reg-text" onClick={() => { setProblem(""); setView("forgot"); }}>Forgot password?</button>}
      {(view === "forgot" || view === "reset") && <button type="button" className="reg-text" onClick={() => { setProblem(""); setCode(""); setView("signin"); }}>Back to sign in</button>}
      {view === "reset" && <button type="button" className="reg-text" onClick={() => setView("forgot")}>Send a new code</button>}
      {view === "signup" && <p className="reg-small">{api.live ? "Your email is your account identity. Keep using the same address each year." : "Accounts and uploads remain on this device until the site is connected."}</p>}
      {view === "signup" && <p className="reg-small">Already registered? <a href={signinHref} onClick={(e) => { e.preventDefault(); setProblem(""); setConfirm(""); if (onSwitch) onSwitch("signin"); else setView("signin"); }}>Sign in</a></p>}
      {view === "signin" && <p className="reg-small">New here? <a href={signupHref} onClick={(e) => { e.preventDefault(); setProblem(""); if (onSwitch) onSwitch("signup"); else setView("signup"); }}>Create an account</a></p>}
    </form>
  );
}
function AccountForm(props) {
  const demo = useContext(DemoContext);
  const mode = props.mode || (props.office ? "office" : props.signup ? "signup" : "signin");
  return !props.office && (api.passwordAuth() || demo) ? <PasswordForm key={mode} signup={mode === "signup"} onSwitch={props.onSwitch} run={props.run} busy={props.busy} onActor={props.onActor} /> : <CodeForm {...props} />;
}
// Office, 11 Dec: the sign-up pages no longer show a closing date.
function ClosingNotice() {
  return null;
}
// The office door (and a site with no password server) still uses the emailed code.
function CodeForm({ office, signup = false, mode = office ? "office" : signup ? "signup" : "signin", run, busy, onActor }) {
  const [remember, setRemember] = useState(false);
  // New sign-ups check whether registration is paused; the notice replaces the form.
  const [paused, setPaused] = useState(null);
  const site = useContext(OrganizationSiteContext);
  const church = useContext(ChurchContext);
  const fellowship = useContext(FellowshipContext);
  const demo = useContext(DemoContext);
  const entrance = useContext(EntranceContext);
  useEffect(() => {
    if (mode !== "signup") return;
    let live = true;
    api.publicSignupStatus().then((d) => { const flag = entrance === "appointments" ? d?.signup?.appointments : d?.signup; if (live && flag?.closed) setPaused(flag.notice || SIGNUP_PAUSED); }).catch(() => {});
    return () => { live = false; };
  }, [mode, entrance]);
  const [email, setEmail] = useState(() => demo?.email || ""),
    [sent, setSent] = useState(false),
    [token, setToken] = useState("");
  if (paused)
    return (
      <div className="reg-paused" role="status">
        <h3>{entrance === "appointments" ? "Appointment registration is paused" : "Sign-up is paused"}</h3>
        <p>{paused}</p>
        <p className="reg-small">Already registered? Use Sign in instead.</p>
      </div>
    );
  return (
<form
  className="reg-card"
  onSubmit={(e) => {
    e.preventDefault();
    run(async () => {
      if (demo && !sent) { setSent(true); setToken(demo.code); return; } // the demonstration shows the code step, already filled in
      if (!api.live) {
        onActor(api.demoSignIn(email, office, mode));
        return;
      }
      if (sent) {
        localStorage.setItem("kc-remember", remember ? "yes" : "no");
        onActor(await api.verifyCode(email, token, mode, remember));
      }
      else {
        await api.requestCode(email, mode, entrance, fellowship ? fellowship.path : church?.path || "");
        setSent(true);
      }
    });
  }}
>
  {entrance === "appointments" && mode === "signup" && (
    <p className="reg-eyebrow reg-entrance-note">PASTORAL APPOINTMENT · registering a newly appointed bishop or pastor</p>
  )}
  <Field label="Email address">
    <input
      type="email"
      required
      value={email}
      onChange={(e) => setEmail(e.target.value)}
      readOnly={sent}
      autoComplete="email"
    />
  </Field>
  {sent && (
    <Field label="One-time email code">
      <input
        value={token}
        onChange={(e) => setToken(e.target.value)}
        autoComplete="one-time-code"
        inputMode="numeric"
        required
        pattern="[0-9]{6,10}"
      />
    </Field>
  )}
  {sent && (
    <label className="reg-check">
      <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
      <span>Keep me signed in on this device for 30 days.</span>
    </label>
  )}
  <button className="reg-primary full" disabled={busy}>
    {busy
      ? "Please wait…"
      : !api.live && !demo
        ? "Continue"
        : sent
          ? signup
            ? "Verify and create account"
            : "Verify and sign in"
          : signup || mode === "office"
            ? "Send code"
            : "Send sign-in code"}{" "}
    →
  </button>
  {sent && (
    <button
      type="button"
      className="reg-text"
      onClick={() => {
        setSent(false);
        setToken("");
      }}
    >
      Change email or resend code
    </button>
  )}
  {signup && (
    <p className="reg-small">
      {api.live
        ? "Your email is your account identity. Keep using the same address each year."
        : "Accounts and uploads remain on this device until the site is connected."}
    </p>
  )}
  {signup && (
    <p className="reg-small">
      Already registered? <a href={`${fellowship ? fellowshipSignupPath(base, fellowship) : church ? churchHref(church.path, "signup", base) : sitePath(site, "signup", base)}#signin`}>Sign in</a>
    </p>
  )}
</form>
  );
}
// The landing page is only the castle and its name over the photograph; the
// green Sign in button in the header opens the email form.
function Account({ office, signup = false, run, busy, onActor, open = false, onClose, onSwitch, showVideo = true }) {
  const site = useContext(OrganizationSiteContext);
  const church = useContext(ChurchContext);
  const fellowship = useContext(FellowshipContext);
  const config = church?.config || ORGANIZATION_SITES[site];
  const [sent] = useState(false);
  return (
    <section className={`reg-account ${office ? "signup" : "signin"} ${fellowship ? "reg-fellowship-account" : ""}`}>
      {showVideo && !church && !fellowship && <HeroVideo src={`${base}/assets/brand/castle-hero-night-b-{size}.mp4`} />}
      {office ? (
        <>
          <div>
            <img
              className="reg-account-mark"
              src={`${base}/assets/brand/castle-logo-white.png`}
              alt=""
            />
            <span className="reg-eyebrow">OFFICE ACCESS</span>
            <h1>{sent ? "Check your email." : "Sign in to the office."}</h1>
            <p>Use your approved office email. We’ll send you a sign-in code.</p>
          </div>
          <AccountForm office={office} run={run} busy={busy} onActor={onActor} />
        </>
      ) : (
        <>
          {fellowship ? open ? null : <h1 className="reg-hero-title reg-fellowship-title">
            <img className="reg-fellowship-logo" src={`${base}/${fellowship.logo}`} alt="DHMM – Dag Heward-Mills Ministries" />
            <span className="reg-church-kicker">{fellowship.role === "pastor" ? "PASTORS' REGISTRATION" : "BISHOPS' REGISTRATION"}</span>
            {fellowship.name}
          </h1> : church ? <h1 className="reg-hero-title reg-church-title">
            {config.logo && <img className="reg-organization-hero-logo" src={`${base}/${config.logo}`} alt="" />}
            <span className="reg-church-kicker">MINISTERIAL DIRECTORY</span>
            {config.name}
          </h1> : <h1 className="reg-hero-title">
            <img className={site ? "reg-organization-hero-logo" : ""} src={`${base}/${config?.heroLogo || config?.logo || "assets/brand/castle-logo-white.png"}`} alt={site === "flow" ? config.name : ""} />
            {site !== "flow" && (config?.name || "Kuriake Castle")}
          </h1>}
          {open && (
            <Dialog title={open === "signin" ? "Sign in" : "Sign up"} onClose={onClose}>
              <AccountForm office={office} signup={open === "signup"} mode={open} run={run} busy={busy} onActor={onActor} onSwitch={onSwitch} />
            </Dialog>
          )}
        </>
      )}
    </section>
  );
}
// Plain-English names for everything the audit trail records.
const ACTION_LABELS = {
                  save: "Draft saved",
                  submit: "Registration submitted",
                  approveBishop: "Bishop approved",
                  addRoster: "Pastors added to list",
                  claim: "Pastor confirmed",
                  removeRoster: "Pastor removed from list",
                  assignBishop: "Supervising bishop assigned",
                  payment: "Payment proof submitted",
                  reviewPayment: "Payment reviewed",
                  openYear: "Next year opened",
                  carryRoster: "Prior list reconfirmed",
                  update: "Details updated",
                  choosePhoto: "Photo choice set",
                  recordPaystack: "Card or mobile-money payment received",
                  reviewBishop: "Bishop registration reviewed",
                  linkReference: "Linked to original record",
                  editRoster: "List entry edited",
                  restoreRoster: "Pastor restored to list",
                  moveRoster: "Pastor moved to another bishop",
                  officeEdit: "Record edited by the office",
                  setStatus: "Status changed by the office",
                  markPaid: "Payment marked by the office",
                  setVisibility: "Public visibility changed",
                  deleteRegistration: "Registration deleted",
                  addPerson: "Person added by the office",
                  addReference: "Original record added",
                  editReference: "Original record corrected",
                  reviewPhoto: "Photo task reviewed",
                  hideReference: "Original record hidden or shown",
                  deleteReference: "Original record deleted or restored",
                  setCatalog: "Organizations and denominations changed",
                  rollSync: "Structure and records aligned with the new roll",
                  setFees: "Fees changed",
                  setSignup: "Sign-up paused or reopened",
                  applyDeadline: "Registration deadline applied",
                  applyGroupDeadline: "Deadline applied for a group",
                  liftGroupDeadline: "Group put back",
                  scheduleGroupDeadline: "Group deadline date set",
                  cancelGroupDeadlineDate: "Group deadline date removed",
                  liftDeadline: "Registration deadline lifted",
                  setDeadlineDate: "Registration deadline date set",
                  broadcast: "Email sent to members",
                  apiKeyCreated: "API key created",
                  apiKeyRevoked: "API key revoked",
};
// Branch (office, 26 Nov): the branches we hold for the chosen denomination, or a new one typed in.
function branchesOf(roster, denomination) {
  const want = normalName(denomination || "");
  if (!want) return [];
  const seen = new Map();
  for (const p of roster) if (normalName(p.denomination || "") === want && p.branch && p.branch.trim()) { const k = normalName(p.branch); if (!seen.has(k)) seen.set(k, p.branch.trim()); }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}
// A plain list of the chosen denomination's branches (office, 26 Nov), with "My branch is
// not listed" first; choosing it opens a box below to type the branch, ready to type.
const NEW_BRANCH = "__new_branch__";
function BranchField({ roster, denomination, value, onChange, required = false }) {
  const list = useMemo(() => branchesOf(roster, denomination), [roster, denomination]);
  const listed = list.find((b) => normalName(b) === normalName(value || "")) || "";
  const [typing, setTyping] = useState(() => Boolean(value) && !listed);
  const own = useRef(null);
  useEffect(() => { if (typing) own.current?.focus(); }, [typing]);
  useEffect(() => { if (value && !listed && list.length) setTyping(true); }, [list.length]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!list.length) return <Field label="Branch" hint="The church or branch where you serve."><input required={required} maxLength={120} value={value || ""} onChange={(e) => onChange(e.target.value)} autoComplete="off" /></Field>;
  return <Field label="Branch" hint={typing ? "Type the name of your branch in the box above." : "Choose your branch. If it is not on the list, choose “My branch is not listed”."}>
    <select required={required && !typing} value={typing ? NEW_BRANCH : listed} onChange={(e) => { if (e.target.value === NEW_BRANCH) { setTyping(true); onChange(""); } else { setTyping(false); onChange(e.target.value); } }}>
      <option value="">Select your branch</option>
      <option value={NEW_BRANCH}>My branch is not listed (type it in)</option>
      {list.map((b) => <option key={b} value={b}>{b}</option>)}
    </select>
    {typing && <input ref={own} required={required} maxLength={120} value={value || ""} onChange={(e) => onChange(e.target.value)} placeholder="Type your branch name" aria-label="Your branch name" autoComplete="off" style={{ marginTop: 8 }} />}
  </Field>;
}
// Year appointed for everyone; year ordained for bishops and Reverends; year consecrated for bishops (office, 22 Nov).
export const needsOrdained = (d) => d.role === "bishop" || /rev/i.test(d.title || "");
const thisYear = new Date().getFullYear();
function YearFields({ data, set }) {
  const year = (k, label, optional = false) => <Field label={label}><input required={!optional} inputMode="numeric" pattern="(19|20)[0-9]{2}" maxLength={4} placeholder="e.g. 2015" value={data[k] || ""} onChange={(e) => set(k, e.target.value.replace(/[^0-9]/g, "").slice(0, 4))} title={`A four-digit year, 1940 to ${thisYear}`} /></Field>;
  return <>
    {year("yearAppointed", "Year appointed")}
    {needsOrdained(data) && (data.role === "bishop" ? year("yearOrdained", "Year ordained", true) : year("yearOrdained", "Year ordained"))}
    {data.role === "bishop" && year("yearConsecrated", "Year consecrated")}
  </>;
}
const FIELD_LABELS = { firstName: "First name", lastName: "Last name", name: "Name", role: "Ministerial category", gender: "Gender", dob: "Date of birth", title: "Title", organization: "Organization", denomination: "Denomination", group: "Group", country: "Country", city: "City", branch: "Branch", church: "Church / branch", yearAppointed: "Year appointed", yearOrdained: "Year ordained", yearConsecrated: "Year consecrated", phone: "WhatsApp number", email: "Email", bishopId: "Bishop", bishopFirstName: "Bishop first name", bishopLastName: "Bishop surname", photo: "Photo", amount: "Amount", currency: "Currency", status: "Status", subject: "Subject", recipients: "Recipients", audience: "Audience", autoApproved: "Matched original record", closed: "Paused", notice: "Message" };
// What an audit entry changed, in words: "City: Kumasi · WhatsApp number: +233…".
function detailWords(detail, state) {
  if (!detail || typeof detail !== "object") return "";
  return Object.entries(detail)
    .filter(([, v]) => v !== null && v !== undefined && typeof v !== "object")
    .map(([k, v]) => {
      const label = FIELD_LABELS[k] || k;
      if (k === "photo") return "Photo replaced";
      if (k === "bishopId") return `${label}: ${(state?.bishops || []).find((b) => b.id === v)?.name || v}`;
      if (k === "organization") return `${label}: ${orgLabel(v)}`;
      if (k === "amount" && detail.currency) return `${label}: ${detail.currency} ${(Number(v) / 100).toLocaleString()}`;
      if (k === "currency") return "";
      if (typeof v === "boolean") return `${label}: ${v ? "yes" : "no"}`;
      return `${label}: ${v}`;
    })
    .filter(Boolean)
    .join(" · ");
}
// The member's own trail: what they changed, paid or were told, newest first.
function MyActivity({ state, actor }) {
  const mine = (state.audit || [])
    .filter((a) => a.actor === actor.id || a.target === actor.id)
    .filter((a) => !["save", "choosePhoto", "apiKeyCreated", "apiKeyRevoked", "setCatalog", "setFees", "setSignup", "applyDeadline", "liftDeadline", "applyGroupDeadline", "liftGroupDeadline", "scheduleGroupDeadline", "cancelGroupDeadlineDate", "setDeadlineDate", "broadcast", "openYear", "editReference", "hideReference", "deleteReference", "addReference"].includes(a.action))
    .slice()
    .reverse()
    .slice(0, 50);
  if (!mine.length) return null;
  return (
    <div className="reg-my-activity">
      <h3>Your activity</h3>
      <ul>
        {mine.map((a) => {
          const words = detailWords(a.detail, state);
          const byOffice = a.actor !== actor.id;
          return (
            <li key={a.id}>
              <div>
                <b>{ACTION_LABELS[a.action] || a.action}{byOffice ? " (by the office)" : ""}</b>
                {words && <small>{words}</small>}
              </div>
              <time>{shortDateTime(a.at)}</time>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
function Participant({
  fixedRole = "",
  actor,
  state,
  current,
  profile,
  perform,
  run,
  busy,
  refresh,
}) {
  const site = useContext(OrganizationSiteContext), pagePath = usePagePath();
  const previous = state.registrations
    .filter((r) => r.userId === actor.id && r.year < state.year)
    .sort((a, b) => b.year - a.year)[0];
  const [editing, setEditing] = useState(false), [editDetails, setEditDetails] = useState(false), [changeEmail, setChangeEmail] = useState(false);
  // The thank-you is for the moment of finishing; anyone returning later sees their profile.
  const [startedHere] = useState(() => !current || current.status === "draft");
  const [viewedProfile, setViewedProfile] = useState(false);
  if (!current || current.status === "draft" || editing)
    return (
      <RegistrationForm
        editing={editing}
        fixedRole={fixedRole}
        onDone={() => setEditing(false)}
        key={`${state.year}-${actor.id}`}
        actor={actor}
        initial={current?.data || previous?.data}
        profile={profile}
        state={state}
        run={run}
        refresh={refresh}
        busy={busy}
      />
    );
  const bishop = state.directory.find((b) => b.id === current.data.bishopId);
  const waiting = awaitingBishop(state, current.userId); // office, 3 Dec: only the waiting message, payment and editing
  // Right after finishing: one confirmation card, then the profile (which is also what every later sign-in shows).
  if (startedHere && !viewedProfile)
    return (
      <div className="reg-page-heading">
        <div className="reg-card reg-finished">
          <span className="reg-eyebrow">{state.year} / REGISTRATION</span>
          <h1>Thank you, {current.data.name.split(" ")[0]}.</h1>
          <p>
            {inGoodStanding(current)
              ? `Your registration has been confirmed. You are in good standing for ${state.year}.`
              : current.status === "confirmed"
                ? "Your registration has been submitted. The office is checking your payment receipt; once it is confirmed you are in good standing."
              : current.status === "unclaimed"
                ? "Your registration has been submitted. Your bishop has been asked to confirm you, and your status will appear on your profile."
                : "Your registration has been submitted. The office is reviewing it, and your status will appear on your profile."}
            {current.payment === "verified" ? " Your payment has been received." : ""}
          </p>
          <button className="reg-primary" onClick={() => setViewedProfile(true)}>View my profile →</button>
          {PREVIEW && current.data.role === "bishop" && (
            <button className="reg-secondary" style={{ marginLeft: 10 }} onClick={() => Promise.resolve(api.signOut(false, true)).finally(() => location.assign(pagePath("signup/pastor")))}>Sign up as one of your pastors →</button>
          )}
          {PREVIEW && current.data.role === "pastor" && bishop && (
            <button className="reg-secondary" style={{ marginLeft: 10 }} onClick={() => { const all = [...(state.profiles || []), ...((JSON.parse(localStorage.getItem("drogs-registration-v1") || "{}").profiles) || [])]; const b = all.find((x) => x.id === bishop.accountId || x.referenceId === bishop.id || x.id === bishop.id); if (!b?.email) return; sessionStorage.setItem("kc-open-tab", "My pastors"); api.demoSignIn(b.email, false, "signin"); location.assign(sitePath(site, "signup", base)); }}>Open your bishop’s account →</button>
          )}
        </div>
      </div>
    );
  return (
    <>
      <div className="reg-page-heading">
        <div>
          <span className="reg-eyebrow">{state.year} / MY PROFILE</span>
          <h1>My profile</h1>
          <p>{waiting ? "Your bishop has not confirmed you yet. You can make your payment and update your details while you wait." : "Your place on the Roll of Good Standing. You can update your details at any time."}</p>
        </div>
        {current.status === "unclaimed" ? <Badge status="pending">Waiting for your bishop to confirm</Badge> : <Badge status={current.status} />}
      </div>
      <div className="reg-status-layout">
        <section className="reg-card">
          {!waiting && <>
          <div className="reg-profile-hero">
            <Media
              path={(!current.photoByOffice && current.autoPhoto) || current.data.photo}
              alt={current.data.name}
              className="reg-record-photo"
            />
            <div>
              <span className="reg-eyebrow">{titleFor(current.data).toUpperCase()}</span>
              <h2>{current.data.name}</h2>
              <span className={`reg-status-pill ${inGoodStanding(current) ? "good" : current.status === "denied" || current.resubmit ? "action" : "pending"}`}>
                Status: {inGoodStanding(current) ? "In Good Standing" : current.status === "denied" || current.resubmit ? "Action Required" : current.status === "confirmed" ? "Awaiting payment confirmation" : "Pending Review"}
              </span>
              <p>
                {[orgLabel(current.data.organization), caps(current.data.denomination || current.data.church)]
                  .filter((v, i, a) => v && a.indexOf(v) === i)
                  .join(" · ")}
              </p>
            </div>
          </div>
          <dl className="reg-details">
            <div>
              <dt>Email</dt>
              <dd>{current.data.email}</dd>
            </div>
            <div>
              <dt>Phone</dt>
              <dd>{current.data.phone}</dd>
            </div>
            <div>
              <dt>Date of birth</dt>
              <dd>{longDate(current.data.dob)}</dd>
            </div>
            <div>
              <dt>City</dt>
              <dd>{[current.data.city, current.data.country].filter(Boolean).join(", ")}</dd>
            </div>
            {current.data.role === "pastor" && (
              <div>
                <dt>Bishop</dt>
                <dd>{bishop?.name || current.data.bishopName}</dd>
              </div>
            )}
          </dl>
          </>}
          {(!inGoodStanding(current) || current.resubmit) && (
          <div className={`reg-status-message ${current.status === "unclaimed" || current.status === "confirmed" ? "pending" : current.status}`}>
            <h3>
              {current.status === "confirmed"
                ? "Your registration is confirmed."
                : current.status === "denied"
                  ? "Your registration was not approved."
                  : current.resubmit
                    ? "The office has asked you to update your registration."
                    : current.status === "pending"
                      ? "Thank you. Your registration has been submitted."
                      : current.status === "removed"
                        ? "Your place on this year’s list has changed."
                        : "Thank you. Your registration has been submitted."}
            </h3>
            <p>
              {current.status === "confirmed"
                ? current.payment === "pending"
                  ? "The office is checking your payment receipt. Once it is confirmed, you will be in good standing."
                  : current.payment === "rejected"
                    ? `The office could not confirm your receipt${current.paymentNote ? `: ${current.paymentNote}` : "."} Please upload a new receipt below.`
                    : "You can now pay your Annual Good Standing Renewal Fee."
                : current.status === "denied" || current.resubmit
                  ? current.bishopNote || "Please get in touch with the office for details."
                  : current.status === "pending"
                    ? `${current.payment === "verified" ? "Your payment has been received. " : ""}The office is reviewing your registration. Once it has been approved, your status will appear here.`
                    : current.status === "removed"
                      ? "Please speak to your bishop or the office about this change. Your registration and payment history are kept on file."
                      : `${current.payment === "verified" ? "Your payment has been received. " : ""}Your bishop and the office are reviewing your registration. Once it has been confirmed, your status will appear here.`}
            </p>
            <MemberWarnings items={memberWarnings(catalogOf(state), current.data, current.data.role === "pastor" ? chosenBishopRecord(state, current.data.bishopId, bishop) : null)} />
            {current.status === "unclaimed" && current.data.role === "pastor" && claimDeadline(current) && (
              <p className="reg-deadline" role="note">
                <b>Your bishop must confirm you by {confirmWhen(current)}</b> ({confirmLeft(current)}). Please speak to your bishop and ask them to sign in and confirm you. {confirmEarly(current) ? "If you are not confirmed by then, you will not be in good standing and will be taken off the directory." : "If you are not confirmed by then, your registration and account will be removed."}
              </p>
            )}
          </div>
          )}
          {current.resubmit ? (
            <button className="reg-secondary" onClick={() => setEditing(true)}>
              Update my registration
            </button>
          ) : (
            <button className="reg-secondary" onClick={() => setEditDetails(true)}>
              Edit my details
            </button>
          )}
          {api.passwordAuth() && <button className="reg-secondary reg-change-email-open" onClick={() => setChangeEmail(true)}>Change my email</button>}
          {changeEmail && (
            <Dialog title="Change my email" onClose={() => setChangeEmail(false)}>
              <EmailChange actor={actor} run={run} refresh={refresh} onDone={() => setChangeEmail(false)} />
            </Dialog>
          )}
          {editDetails && (
            <Dialog title="Edit my details" onClose={() => setEditDetails(false)}>
              <ProfileEditor current={current} state={state} actor={actor} perform={perform} onDone={() => setEditDetails(false)} />
            </Dialog>
          )}
          {current?.publicAt && Date.parse(current.publicAt) > Date.now() && <p className="reg-pending-public" role="status">Your latest changes will appear on the public pages at <b>{new Date(current.publicAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</b>. Until then you can still correct them.</p>}
          {!waiting && <MyActivity state={state} actor={actor} />}
        </section>
        <Payment
          current={current}
          actor={actor}
          run={run}
          refresh={refresh}
          paystackKey={state.paystackKey || ""}
        />
      </div>
    </>
  );
}
const WELCOME_KEY = "kc-welcome";
// The welcome a member sees once, after creating their account (office, 17 Nov).
function WelcomeCard({ onContinue }) {
  return <section className="reg-card reg-welcome" aria-labelledby="reg-welcome-title">
    <span className="reg-welcome-tick" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></span>
    <h1 id="reg-welcome-title">Welcome to Kuriake Castle!</h1>
    <p className="reg-welcome-lead">Your account has been successfully created.</p>
    <p>You can now access your account, manage your profile and keep your information up to date.</p>
    <div className="reg-welcome-reminder">
      <h2><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6L12 3Z"/><path d="m8.8 12.2 2.2 2.2 4.2-4.4"/></svg>Important Reminder</h2>
      <p>Please keep your login details safe. Remember the email address and password you used to register, as you will need them to sign in again.</p>
    </div>
    <p className="reg-welcome-note">We encourage you to review your profile and ensure that your details are accurate and complete.</p>
    <button type="button" className="reg-primary reg-welcome-button" onClick={onContinue}>Create my profile →</button>
  </section>;
}
function RegistrationForm({
  editing = false,
  fixedRole = "",
  onDone,
  actor,
  initial,
  profile,
  state,
  run,
  refresh,
  busy,
}) {
  const entrance = useContext(EntranceContext);
  const site = useContext(OrganizationSiteContext);
  // Shown once, straight after a new account is created, before the details form.
  const [welcome, setWelcome] = useState(() => { try { return !editing && sessionStorage.getItem(WELCOME_KEY) === "1"; } catch { return false; } });
  const church = useContext(ChurchContext), brandName = useBrandName(), pagePath = usePagePath();
  const demo = useContext(DemoContext);
  const siteConfig = ORGANIZATION_SITES[site];
  const catalog = siteCatalog(state.catalog || catalogOf(state), site);
  const matchingIndex = useMemo(() => referenceIndex(peopleForSite(overlayReferences(rosterFrom(state, people), state), site).filter(p => inChurch(church, p))), [site, church, state.referencePeople, state.overrides, state.extraReferences, state.hidden]);
  // "Is this you?" looks through every record (office, 27 Nov): someone who moved to another church or
  // organization signs up on their new church's page and still finds their old record, which then moves with them.
  const everyoneIndex = useMemo(() => referenceIndex(overlayReferences(rosterFrom(state, people), state)), [state.referencePeople, state.overrides, state.extraReferences, state.hidden]);
  // Paystack checkout leaves the page; the pastors typed on the way are kept
  // for this tab so the person returns to the payment step with them.
  const checkoutDraftKey = `kc-checkout-draft:${state.year}:${actor.id}`;
  const [checkoutDraft] = useState(() => {
    try { return demo ? null : JSON.parse(sessionStorage.getItem(checkoutDraftKey) || 'null'); } catch { return null; }
  });
  const [data, setData] = useState(() => ({
      ...{
        entrance,
        role: fixedRole || profile?.role || "pastor",
        gender: "",
        title: "",
        name: "",
        firstName: "",
        lastName: "",
        denomination: church?.denomination || "",
        // Office, 19 Dec: a bishop signing up from a First Love Movement church's page starts in its group.
        ...(groupOfChurch(church?.denomination) ? { orderGroups: startingGroups(state.pageStructure || ORDER_STRUCTURE, "", groupOfChurch(church?.denomination)) } : {}),
        country: "",
        city: "",
        photoConfirmed: false,
        phone: "",
        dob: "",
        church: "",
        yearAppointed: "",
        yearOrdained: "",
        yearConsecrated: "",
        organization: church ? church.organization : site === "flow" ? "" : siteConfig?.organizations[0] || "",
        photo: "",
        bishopId: "",
        referenceId: "",
        bishopFirstName: "",
        bishopLastName: "",
      },
      ...initial,
      ...(demo?.details || {}),
      email: registrationEmail(actor.email, initial?.email),
    })),
    // Onboarding is one guided path: details → (bishops: pastors) → payment → review → confirm.
    [step, setStep] = useState(checkoutDraft ? "payment" : "details"),
    [rosterRows, setRosterRows] = useState(checkoutDraft?.rows || []),
    [slots, setSlots] = useState(() => checkoutDraft?.slots || (demo ? demo.pastors.map(p => ({ ...p })) : blankSlots(4))),
    [rosterError, setRosterError] = useState(""),
    [rates, setRates] = useState(null),
    [accurate, setAccurate] = useState(false),
    [consent, setConsent] = useState(false),
    [fileBusy, setFileBusy] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  // Existing records with this name; the registrant confirms from the photo and
  // the form is pre-filled with what Kuriake Castle already holds.
  const candidates = useMemo(() => {
    if (data.referenceId || dismissed || !data.firstName || !data.lastName) return [];
    return referenceMatches(everyoneIndex, { name: data.name, email: data.email, phone: data.phone }, data.role)
      .slice(0, 3)
      .map((m) => m.reference);
  }, [data.firstName, data.lastName, data.email, data.phone, data.role, data.referenceId, dismissed, everyoneIndex]);
  const adopt = (ref) =>
    setData((d) => {
      // Photo and phone are never taken from the old record: both are asked for afresh.
      const parts = splitName(ref.name);
      const next = { ...d, referenceId: ref.id, name: ref.name, firstName: parts.given, lastName: parts.surname, photoConfirmed: false };
      if (!d.country && ref.country) next.country = ref.country;
      if (!d.city && ref.city) next.city = ref.city;
      // Office, 29 Nov: a Reverend's title is filled in from the record, so the photo is edited in the right uniform.
      const title = recordTitle(ref, d);
      if (title) next.title = title;
      // Office, 22 Nov: what we hold is filled in for them to check and correct.
      if (!d.church && ref.branch) next.church = ref.branch;
      for (const k of ["yearAppointed", "yearOrdained", "yearConsecrated"]) if (!d[k] && ref[k]) next[k] = String(ref[k]);
      if (!church && (!d.organization || site) && catalog.organizations.includes(ref.organization)) next.organization = ref.organization;
      // Older records shout their denomination in capitals; match it to the list by normalised name.
      const listed = (catalog.denominations[next.organization] || []).find((d) => normalName(d) === normalName(ref.denomination));
      if (!next.denomination && listed) next.denomination = listed;
      if (d.role === "pastor" && ref.bishop && !d.bishopFirstName && !d.bishopLastName) {
        const parts = ref.bishop.trim().split(/\s+/);
        next.bishopFirstName = parts.slice(0, -1).join(" ") || parts[0];
        next.bishopLastName = parts.length > 1 ? parts.at(-1) : "";
        const bishop = signupBishopChoices(state.bishops || [], matchingIndex.all, next.organization).find(b => normalName(b.name) === normalName(ref.bishop));
        if (bishop) next.bishopId = bishop.id;
      }
      return next;
    });
  const branchRoster = useMemo(() => overlayReferences(rosterFrom(state, people), state), [state.referencePeople, state.overrides, state.extraReferences, state.hidden]);
  const registeredBishops = signupBishopChoices(state.bishops || [], overlayReferences(rosterFrom(state, people), state), data.organization)
    .filter(b => !siteConfig || siteConfig.organizations.includes(b.organization))
    .filter(b => !church?.denomination || church.names.has(normalName(b.denomination)));
  const chosenBishop = registeredBishops.find((b) => b.id === data.bishopId) || null;
  const pickBishop = (b) =>
    setData((d) => {
      const parts = (b?.name || "").trim().split(/\s+/);
      return {
        ...d,
        bishopId: b?.id || "",
        bishopFirstName: b ? parts.slice(0, -1).join(" ") : "",
        bishopLastName: b ? parts.at(-1) || "" : "",
        photoConfirmed: false,
      };
    });
  const set = (key, value) =>
    setData((d) => {
      const next = { ...d, [key]: value, photoConfirmed: false };
      if (key === "organization") {
        next.denomination = "";
        if (d.bishopId && (state.bishops || []).find((b) => b.id === d.bishopId)?.organization !== value) { next.bishopId = ""; next.bishopFirstName = ""; next.bishopLastName = ""; }
        // FLOW's members are listed in Accra, Ghana (office, 19 Nov).
        if (value === "FLOW") { next.city = "Accra"; next.country = "Ghana"; }
      }
      if (key === "firstName" || key === "lastName")
        next.name = [next.firstName, next.lastName].filter(Boolean).join(" ");
      return next;
    });
  const fees = feesOf(state);
  // TEST (office, 21 Nov): a test account has no payment step.
  const steps = editing || state.testAccount
    ? ["details", "review"]
    : ["details", "payment", "review"]; // bishops no longer list their pastors when registering (17 Nov)
  const review = step === "review";
  const stepLabel = { details: "Your details", pastors: "Pastors Under Your Oversight", payment: "Payment", review: "Review" };
  const next = () => setStep(steps[Math.min(steps.indexOf(step) + 1, steps.length - 1)]);
  const back = () => setStep(steps[Math.max(steps.indexOf(step) - 1, 0)]);
  const currency = currencyFor(data.country);
  useEffect(() => {
    if (step !== "payment" || !currency || currency === "USD") return;
    let live = true;
    loadRates().then((value) => live && setRates(value));
    return () => { live = false; };
  }, [step, currency]);
  const rate = rateFor(rates, currency);
  // This year's record for the person (a draft once the payment step saves it).
  const mine = state.registrations.find((r) => r.userId === actor.id && r.year === state.year);
  useEffect(() => {
    if (checkoutDraft && mine?.payment === "verified") setStep("review");
  }, [checkoutDraft, mine?.payment]);
  async function save() {
    await run(async () => {
      await api.action(actor, "save", data);
      await refresh();
    }, "Draft saved. You can return to finish it.");
  }
  async function send() {
    const ok = await run(async () => {
      if (!editing && !state.testAccount && !paymentReady(mine)) throw Error("Complete your payment before confirming your registration.");
      await api.action(actor, editing ? "update" : "submit", { ...data, consentedAt: data.consentedAt || new Date().toISOString() });
      // The pastors and the payment proof gathered on the way are sent right after.
      if (!editing && rosterRows.length) await api.action(actor, "addRoster", { rows: rosterRows });
      await refresh();
    }, editing ? "Your details are updated." : "Thank you. Your registration has been received and is being processed.");
    if (ok) try { sessionStorage.removeItem(checkoutDraftKey); } catch {}
    if (ok && editing) onDone?.();
  }
  if (welcome) return <WelcomeCard onContinue={() => { try { sessionStorage.removeItem(WELCOME_KEY); } catch {} setWelcome(false); window.scrollTo(0, 0); }} />;
  return (
    <>
      <div className="reg-page-heading">
        <div>
          <h1>
            {step === "review"
              ? "Review your details"
              : step === "pastors"
                ? "Pastors Under Your Oversight"
                : step === "payment"
                  ? "Annual Good Standing Renewal Fee"
                  : editing
                    ? "Update my details"
                    : "Roll of Good Standing"}
          </h1>
          <p>
            {step === "review"
              ? "Check that all the information below is correct before submitting."
              : step === "pastors"
                ? "Add the pastors under your oversight. When they register, they will automatically be linked to you."
                : step === "payment"
                  ? "Pay by card or Mobile Money, or send money using an app."
                  : `Complete your ${state.year} annual renewal to remain on the Roll of Good Standing.`}
          </p>
        </div>
        <Badge status="draft">
          {`0${steps.indexOf(step) + 1} / ${stepLabel[step]}`}
        </Badge>
      </div>
      <div className="reg-form-layout">
        <aside className="reg-form-aside">
          <div className="reg-upload-card">
            {/* The picture area is the upload control: tap it to choose a photo. */}
            <label className={`reg-upload-target ${fileBusy ? "busy" : ""}`}>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label="Photo in official attire"
                disabled={fileBusy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file)
                    run(async () => {
                      setFileBusy(true);
                      try {
                        const key = await api.upload(actor, file);
                        setData((d) => ({ ...d, photo: key, photoCheck: { verdict: "checking", note: "" }, photoConfirmed: false }));
                        // The attire check runs after the upload and never blocks it.
                        checkAttire(file, { role: data.role, gender: data.gender, organization: data.organization, title: titleFor(data) }).then((result) => setData((d) => (d.photo === key ? { ...d, photoCheck: result } : d)));
                      } finally {
                        setFileBusy(false);
                      }
                    });
                }}
              />
              {data.photo ? (
                <Media
                  path={data.photo}
                  alt="Your uploaded portrait"
                  className="reg-upload-preview"
                />
              ) : (
                <div className="reg-silhouette" aria-hidden="true">
                  <svg viewBox="0 0 120 150">
                    <circle cx="60" cy="48" r="30" />
                    <path d="M10 150c0-34 22-56 50-56s50 22 50 56z" />
                  </svg>
                  <span>Tap to upload your photo</span>
                </div>
              )}
              <span className="reg-upload-hint">
                {fileBusy ? "Uploading…" : data.photo ? "Photo uploaded · tap to replace it" : "JPG, PNG or WebP · up to 5 MB"}
              </span>
            </label>
            <AttireNotice check={data.photoCheck} onChoose={() => document.querySelector('input[aria-label="Photo in official attire"]')?.click()} />
            {/* The photo instructions belong to the details step; later steps just show the photo. */}
            {step === "details" && <figure className="reg-attire-example">
              <img src={`${base}/${attireExample(data).file}`} alt={attireExample(data).alt} />
              <figcaption>
                <b>{attireExample(data).caption}</b>
                Face the camera against a plain white background, with your face fully visible. You must be wearing {expectedAttire(data).words}.
                {titleFor(data) === "Rev." ? " Selfies, casual clothing or photos showing only the collar will not be accepted." : " Selfies and casual clothing will not be accepted."}
              </figcaption>
            </figure>}
          </div>
          <div className="reg-amount">
            <span>Annual Good Standing Renewal Fee</span>
            <strong>
              ${fees[data.role]}
              <small>USD</small>
            </strong>
            {step === "payment" && rate > 0 ? <em className="reg-amount-local">Approximately {localAmount(fees[data.role], rate, currency)} in {data.country.trim().replace(/(^|\s)\S/g, (c) => c.toUpperCase())}</em> : null}
            <p>
              {titleCase(data.role)} · {state.year}
            </p>
            <hr />
            <a className="reg-refund-link" href={`${base}/refunds/`} target="_blank" rel="noreferrer"><b>Non-refundable</b> · Read the refund policy ↗</a>
          </div>
        </aside>
        <section className="reg-card reg-form-card">
          {step === "details" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  // A listed record that may be them needs an answer first (19 Nov).
                  if (candidates.length) throw Error("Please tell us whether the record shown under your name is you: choose “Yes, this is me” or “This is not me”.");
                  validateProfile(data, actor.email, { catalog });
                  // Continue also saves the draft (19 Nov): someone who stops at the payment
                  // step finds their photo and details still there when they come back.
                  if (!editing && (!mine || mine.status === "draft")) { await api.action(actor, "save", data); await refresh(); }
                  setData((d) => ({ ...d, photoConfirmed: false }));
                  setAccurate(false);
                  next();
                });
              }}
            >
              <div className="reg-section-head">
                <h2>Your Details</h2>
                <span>All fields are required</span>
              </div>
              <div className="reg-fields">
                <Field
                  label="Ministerial title"
                >
                  <select
                    value={`${data.role === "bishop" ? "bishop" : "pastor"}|${titleFor(data)}`}
                    onChange={(e) => { const [role, title] = e.target.value.split("|"); setData((d) => ({ ...d, role, title: title || "", photoConfirmed: false })); }}
                    disabled={(profile?.role || fixedRole) === "bishop" && data.gender !== "female"}
                  >
                    {(profile?.role || fixedRole) !== "bishop" && PASTOR_TITLES.filter((t) => t !== "Lady Rev." || data.gender === "female").map((t) => <option key={t} value={`pastor|${t}`}>{t}</option>)}
                    {(profile?.role || fixedRole) !== "pastor" && (data.gender === "female" ? BISHOP_TITLES_FEMALE : ["Bishop"]).map((t) => <option key={t} value={`bishop|${t}`}>{t}</option>)}
                  </select>
                </Field>
                {(!site || site === "flow") && !church && <Field label={site === "flow" ? "Group" : "Organization"}>
                  <select
                    value={data.organization}
                    onChange={(e) => set("organization", e.target.value)}
                    required
                  >
                    <option value="">{site === "flow" ? "Select group" : "Select organization"}</option>
                    {catalog.organizations.map((o) => (
                      <option key={o} value={o}>{site === "flow" ? FLOW_GROUPS[o] : orgLabel(o)}</option>
                    ))}
                  </select>
                </Field>}
                {/* Office, 27 Nov: once they choose their existing record, the name is the record's;
                    a change of name goes through the office. */}
                <Field label="First name">
                  <input
                    required
                    maxLength={80}
                    value={data.firstName}
                    onChange={(e) => set("firstName", e.target.value)}
                    readOnly={Boolean(data.referenceId)}
                    autoComplete="given-name"
                  />
                </Field>
                <Field label="Last name">
                  <input
                    required
                    maxLength={80}
                    value={data.lastName}
                    onChange={(e) => set("lastName", e.target.value)}
                    readOnly={Boolean(data.referenceId)}
                    autoComplete="family-name"
                  />
                </Field>
                {data.referenceId && <div className="reg-field wide reg-small" style={{ display: "block" }}>Your name is taken from your existing record. If your name has changed (for example after marriage), finish signing up, then change it under <b>Edit my details</b>.</div>}
                <Field
                  label="Gender"
                >
                  <select required value={data.gender} onChange={(e) => set("gender", e.target.value)}>
                    <option value="">Select</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                  </select>
                </Field>
                {(candidates.length > 0 || data.referenceId) && (
                  <div className="reg-is-this-you reg-field wide">
                    {data.referenceId ? (
                      <p>
                        Thank you for confirming. Your existing record will be updated with the
                        details you give here. Check them below.{" "}
                        {/* Office, 19 Dec: a pastor on our records signing up as a bishop. */}
                        {data.role === "bishop" && everyoneIndex.byId.get(data.referenceId)?.role === "pastor" && <>Our records show you as a pastor; the office will confirm you as a bishop.{" "}</>}
                        <button type="button" className="reg-text" onClick={() => set("referenceId", "")}>
                          Not me
                        </button>
                      </p>
                    ) : (
                      <>
                        <p><b>Is this you?</b> We already have a record with this name. If it is you, choose <b>Yes, this is me</b> so your existing record is updated instead of a new one being made.</p>
                        <div className="reg-candidates">
                          {candidates.map((ref) => (
                            <div key={ref.id} className="reg-candidate">
                              <Portrait person={ref} />
                              <div>
                                <b>{ref.name}</b>
                                <small>
                                  {[ref.role !== data.role && titleFor(ref), ref.denomination, ref.city, ref.country].filter(Boolean).join(" · ")}
                                </small>
                                <button type="button" className="reg-primary" onClick={() => adopt(ref)}>
                                  Yes, this is me
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                        <button type="button" className="reg-text" onClick={() => { if (confirm(candidates.length === 1 ? `Are you sure you are not ${candidates[0].name}? If this is you, choose “Yes, this is me” instead.` : "Are you sure none of these is you? If one is you, choose “Yes, this is me” on it instead.")) setDismissed(true); }}>
                          {candidates.length === 1 ? "This is not me" : "None of these are me"}
                        </button>
                      </>
                    )}
                  </div>
                )}
                <Field label="Email address">
                  <input
                    type="email"
                    required
                    readOnly={!actor.email.endsWith("@drogs.invalid")}
                    value={data.email}
                    onChange={(e) => set("email", e.target.value)}
                    autoComplete="email"
                  />
                </Field>
                <Field
                  label="WhatsApp number"
                  hint="Include your country code, e.g. +233 24 123 4567. Registration updates will be sent to you on WhatsApp."
                >
                  <input
                    required
                    type="tel"
                    value={data.phone}
                    onChange={(e) => set("phone", e.target.value)}
                    autoComplete="tel"
                  />
                </Field>
                <Field label="Date of birth">
                  <input
                    required
                    type="date"
                    min="1900-01-01"
                    max={new Date(Date.now() - 86400000)
                      .toISOString()
                      .slice(0, 10)}
                    value={data.dob}
                    onChange={(e) => set("dob", e.target.value)}
                    autoComplete="bday"
                  />
                </Field>
                {church && <Field label="Denomination"><input value={caps(data.denomination || church.config.name)} readOnly /></Field>}
                {!church && (catalog.denominations[data.organization] || []).length > 0 && (
                  <Field label="Denomination" wide={Boolean(data.addingDenomination)}>
                    <select
                      value={data.addingDenomination ? NEW_DENOMINATION : data.denomination}
                      onChange={(e) => e.target.value === NEW_DENOMINATION
                        ? setData((d) => ({ ...d, addingDenomination: true, denomination: d.newDenomination || "", photoConfirmed: false }))
                        : setData((d) => ({ ...d, addingDenomination: false, newDenomination: "", newDenominationGroup: "", newDenominationLogo: "", denomination: e.target.value, photoConfirmed: false }))}
                      required
                    >
                      <option value="">Select denomination</option>
                      {offeredChurches(data.organization, catalog.denominations[data.organization] || [], data.denomination).map((d) => (
                        <option key={d} value={d}>{caps(d)}</option>
                      ))}
                      {data.role === "bishop" && <option value={NEW_DENOMINATION}>My denomination is not listed…</option>}
                    </select>
                    {data.role === "bishop" && data.addingDenomination && (
                      <NewDenomination value={data} organization={data.organization} catalog={catalog} actor={actor}
                        onChange={(patch) => setData((d) => ({ ...d, ...patch, denomination: patch.newDenomination ?? d.newDenomination ?? "", photoConfirmed: false }))}
                        onPick={(name) => setData((d) => ({ ...d, addingDenomination: false, newDenomination: "", newDenominationGroup: "", newDenominationLogo: "", denomination: name, photoConfirmed: false }))} />
                    )}
                  </Field>
                )}
                <Field label="Country where you currently serve">
                  <input
                    required
                    value={data.country}
                    onChange={(e) => set("country", e.target.value)}
                    // Not filled from the browser's saved address: where someone serves is often not
                    // where they live, and a silent change would show the wrong currency at payment.
                    autoComplete="off"
                  />
                </Field>
                <Field label="City">
                  <input
                    required
                    value={data.city}
                    onChange={(e) => set("city", e.target.value)}
                    autoComplete="off"
                  />
                </Field>
                {/* Office, 22 Nov: branch and years are asked of everyone, so the records are complete. */}
                <BranchField roster={branchRoster} denomination={data.denomination || church?.denomination} value={data.church || ""} onChange={(v) => set("church", v)} required />
                <YearFields data={data} set={set} />
                {data.role === "bishop" && (
                  <Field label="Your groups on the Order of Bishops" wide>
                    <OrderGroupsPicker structure={state.pageStructure || ORDER_STRUCTURE} value={data.orderGroups ?? startingGroups(state.pageStructure || ORDER_STRUCTURE, data.referenceId, groupOfChurch(data.denomination || church?.denomination))} onChange={(v) => set("orderGroups", v)} branch={branchName(data.denomination || church?.config?.name, data.country)} />
                  </Field>
                )}
                {data.role === "pastor" && (
                  <Field label="Your bishop" wide hint={data.organization === "FLOW"
                    ? "Mother Nina Masuku is currently the available bishop for FLOW."
                    : "Type your bishop’s name and choose them from the list. Your bishop will be asked to confirm you."}>
                    <BishopSearch choices={registeredBishops} value={data.bishopId} onPick={pickBishop} />
                    <MemberWarnings items={memberWarnings(catalogOf(state), data, data.role === "pastor" ? chosenBishopRecord(state, data.bishopId, chosenBishop) : null)} />
                  </Field>
                )}
              </div>
              <div className="reg-form-actions">
                <button
                  type="button"
                  className="reg-secondary"
                  onClick={save}
                  disabled={busy || fileBusy}
                >
                  Save draft
                </button>
                <button className="reg-primary" disabled={busy || fileBusy || attireBlocked(data.photoCheck)} title={attireBlocked(data.photoCheck) ? "Upload a photo in your official attire to continue" : undefined}>
                  {editing ? "Review changes →" : "Continue →"}
                </button>
              </div>
            </form>
          ) : step === "pastors" ? (
            <div>
              <div className="reg-section-head">
                <div>
                  <h2>Add pastors under your oversight</h2>
                  <p>
                    Enter each pastor’s <b>full name</b> and <b>date of birth</b> below. Each pastor will add their own photo when they register.
                  </p>
                </div>
              </div>
              <PastorSlots slots={slots} setSlots={setSlots} />
              <details className="reg-upload-alt">
                <summary>Have a list of pastors in a spreadsheet? Upload it here</summary>
                <Field label="Upload a spreadsheet" hint="Excel (.xlsx, .xls) or CSV: full name in the first column, date of birth (day/month/year) in the second. The rows above fill in from the file.">
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      readSpreadsheet(file)
                        .then((t) => {
                          const rows = parseRoster(t).map((r) => ({ name: r.name, dob: /^\d{4}-\d{2}-\d{2}$/.test(r.dob) ? r.dob : "" }));
                          setSlots((cur) => { const kept = cur.filter((r) => r.name.trim() || r.dob); const merged = [...kept, ...rows]; return merged.length < 4 ? [...merged, ...blankSlots(4 - merged.length)] : merged; });
                          setRosterError("");
                        })
                        .catch((err) => setRosterError(err.message));
                    }}
                  />
                </Field>
              </details>
              {rosterError && <p role="alert" className="reg-status-message unclaimed">{rosterError}</p>}
              <p className="reg-small">{filledSlots(slots).length ? `${uniqueRows(filledSlots(slots)).length} pastor${uniqueRows(filledSlots(slots)).length === 1 ? "" : "s"} ready to submit. You will see them again on the review page before confirming.` : "No pastors added yet."}</p>
              <div className="reg-form-actions">
                <button type="button" className="reg-secondary" onClick={back}>← Back</button>
                <button
                  type="button"
                  className="reg-primary"
                  disabled={!slotsComplete(slots)}
                  title={slotsComplete(slots) ? undefined : "Finish or clear the highlighted rows first"}
                  onClick={() => { setRosterRows(uniqueRows(filledSlots(slots))); next(); }}
                >
                  Continue →
                </button>
              </div>
            </div>
          ) : step === "payment" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (paymentReady(mine)) next();
              }}
            >
              {mine?.payment === "verified" ? (
                <div className="reg-status-message confirmed"><h3>Thank you for your commitment.</h3><p>Your ${fees[data.role]} USD annual commitment has been received. Review your profile and confirm your registration.</p></div>
              ) : <PaymentOptions
                current={{ ...mine, amount: fees[data.role], year: state.year, data }} actor={actor} run={run} refresh={refresh}
                beforeSave={async () => { await api.action(actor, "save", data); try { sessionStorage.setItem(checkoutDraftKey, JSON.stringify({ rows: rosterRows, slots })); } catch {} }}
                paystackKey={state.paystackKey || ""}
                demo={demo?.payment}
              />}
              <div className="reg-form-actions">
                <button type="button" className="reg-secondary" onClick={back}>← Back</button>
                {paymentReady(mine) ? <button className="reg-primary" disabled={busy}>Review your details →</button> : <span className="reg-small">Complete your payment, or submit your receipt, to continue.</span>}
              </div>
            </form>
          ) : (
            <>
              <section
                className="reg-attire-review"
                aria-label="Confirm your official portrait"
              >
                <h2>Confirm your photo</h2>
                <p>
                  Your photo must show you wearing {expectedAttire(data).words}. Your face must be fully visible, facing the camera, against a plain white background.{" "}
                  {titleFor(data) === "Rev." ? "Photos showing only the collar, selfies or casual clothing will not be accepted." : "Selfies and casual clothing will not be accepted."}
                </p>
                <div className="reg-photo-comparison">
                  <figure>
                    <Media
                      path={data.photo}
                      alt="Your uploaded photo for confirmation"
                    />
                    <figcaption>Your uploaded photo</figcaption>
                  </figure>
                  <figure>
                    <img src={`${base}/${attireExample(data).file}`} alt={attireExample(data).alt} />
                    <figcaption>{attireExample(data).caption}</figcaption>
                  </figure>
                </div>
                <label className="reg-check">
                  <input
                    type="checkbox"
                    checked={data.photoConfirmed === true}
                    onChange={(e) =>
                      setData((d) => ({
                        ...d,
                        photoConfirmed: e.target.checked,
                      }))
                    }
                  />
                  {data.role === "bishop"
                    ? "I confirm this is me wearing my official red jacket, with my face fully visible against a plain white background."
                    : "I confirm this is me in official pastoral attire, with my face fully visible against a plain white background."}
                </label>
                <button
                  type="button"
                  className="reg-text reg-choose-other"
                  onClick={() => {
                    set("photoConfirmed", false);
                    setStep("details");
                  }}
                >
                  Choose a different photo
                </button>
              </section>
              <ProfileDetails record={{ data }} directory={state.directory} />
              {!editing && state.testAccount && (
                <section className="reg-review-block"><h3>Payment</h3><p className="reg-small">Test account: no payment needed.</p></section>
              )}
              {!editing && !state.testAccount && (
                <section className="reg-review-block">
                  <h3>Payment</h3>
                  {mine?.payment === "verified" ? (
                    <p>${fees[data.role]} USD paid by card or mobile money. <Badge status="verified" /></p>
                  ) : mine?.proof && mine?.payment === "pending" ? <p>Receipt submitted. Payment is awaiting office verification. <Badge status="pending" /></p> : <p className="reg-small">Submit your payment receipt before continuing.</p>}
                  <button type="button" className="reg-text" onClick={() => setStep("payment")}>Change</button>
                </section>
              )}
              <label className="reg-check">
                <input
                  type="checkbox"
                  checked={accurate}
                  onChange={(e) => setAccurate(e.target.checked)}
                />
                I confirm that these details are accurate and this photograph is
                mine.
              </label>
              <label className="reg-check">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                <span>
                  I consent to Kuriake Castle displaying my name, title, photograph,
                  organization, denomination, city and country on the public Roll
                  of Good Standing. My email address, phone number and date of
                  birth will remain private and will only be used by the office
                  and my bishop to verify my registration. I have read the{" "}
                  <a href={`${base}/privacy/`} target="_blank" rel="noreferrer">Privacy Policy</a>{" "}
                  and <a href={`${base}/terms/`} target="_blank" rel="noreferrer">Terms</a>.
                </span>
              </label>
              <p className="reg-small">
                The Annual Good Standing Renewal Fee is ${fees[data.role]} USD and is
                generally non-refundable, subject to the <a href={`${base}/refunds/`} target="_blank" rel="noreferrer">Refund Policy</a> and applicable law.
              </p>
              <div className="reg-form-actions">
                <button
                  className="reg-secondary"
                  onClick={back}
                >
                  ← Back
                </button>
                <button
                  className="reg-primary"
                  onClick={send}
                  disabled={!accurate || !consent || !data.photoConfirmed || busy}
                >
                  {editing ? "Submit changes →" : "Confirm and submit →"}
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    </>
  );
}
// Back from Paystack's checkout: the server confirms the reference with Paystack
// before anything is recorded.
function PaystackReturn({ actor, run, refresh }) {
  const [reference, setReference] = useState(() => {
    const query = new URLSearchParams(location.search);
    return query.get('paystack_return') === '1' ? query.get('reference') || query.get('trxref') || '' : '';
  });
  const [status, setStatus] = useState('idle');
  const started = useRef(false);
  async function verify() {
    setStatus('checking');
    const ok = await run(async () => { await api.paystackVerify(reference); await refresh(actor); }, 'Payment confirmed. Please review your details and confirm your registration.');
    setStatus(ok ? 'done' : 'failed');
    if (ok) {
      const url = new URL(location.href);
      for (const key of ['paystack_return', 'reference', 'trxref']) url.searchParams.delete(key);
      history.replaceState(null, '', url);
      setReference('');
    }
  }
  useEffect(() => { if (reference && !started.current) { started.current = true; verify(); } }, [reference]);
  if (!reference) return null;
  return <div className="reg-alert" role="status">{status === 'checking' ? 'Confirming your payment…' : 'Your payment has not been confirmed yet. Please check it before paying again.'}{status === 'failed' && <button type="button" onClick={verify}>Check payment again</button>}</div>;
}
function Payment({ current, actor, run, refresh, paystackKey = "" }) {
  const [rates, setRates] = useState(null);
  const currency = currencyFor(current.data.country);
  useEffect(() => {
    if (!currency || currency === "USD") return;
    let live = true;
    loadRates().then((value) => live && setRates(value));
    return () => { live = false; };
  }, [currency]);
  const rate = rateFor(rates, currency);
  return (
    <section className="reg-card reg-payment">
      <span className="reg-eyebrow">ANNUAL GOOD STANDING RENEWAL FEE</span>
      <h2>
        ${current.amount}
        <small> USD</small>
      </h2>
      {rate > 0 && (
        <p className="reg-local-amount">
          Approximately {localAmount(current.amount, rate, currency)}
          <small>Estimate only.</small>
        </p>
      )}
      <p>
        {titleCase(current.data.role)} • {current.year}
      </p>
      <Badge status={current.payment} />
      {current.payment === "verified" ? (
        <div className="reg-status-message confirmed">
          <h3>Thank you for your commitment.</h3>
          <p>Your payment has been received.</p>
        </div>
      ) : current.status === "denied" ? <p className="reg-small">Contact the office about your registration before paying.</p> : (
        <PaymentOptions current={current} actor={actor} run={run} refresh={refresh} paystackKey={paystackKey} />
      )}
    </section>
  );
}
function ProfileDetails({ record, directory = [] }) {
  const p = record.data;
  return (
    <>
      <div className="reg-person-summary">
        <Media path={p.photo} alt={p.name} className="reg-avatar" />
        <div>
          <h2>{p.name}</h2>
          <p>
            {titleFor(p)} · {orgLabel(p.organization)}
          </p>
          {record.status && <Badge status={record.status} />}
        </div>
      </div>
      <dl className="reg-details">
        {[
          ["Email", p.email],
          ["Phone", p.phone],
          ["Date of birth", longDate(p.dob)],
          ["Denomination", caps(p.denomination || p.church) || "Not applicable"],
          ["Country", p.country || "—"],
          ["City", p.city || "—"],
          ...(p.role === "pastor"
            ? [
                [
                  "Bishop",
                  directory.find((b) => b.id === p.bishopId)?.name ||
                    `${p.bishopName || "Not given"} (as typed, not yet matched)`,
                ],
              ]
            : []),
          ...(record.submittedAt
            ? [["Submitted", new Date(record.submittedAt).toLocaleString()]]
            : []),
        ].map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
function Filters({ filter, setFilter, roles = false }) {
  return (
    <div className="reg-filters">
      <input
        aria-label="Search registrations"
        placeholder="Search by name, email or church"
        type="search"
        value={filter.q}
        onChange={(e) => setFilter({ ...filter, q: e.target.value })}
      />
      <select
        aria-label="Filter organization"
        value={filter.org}
        onChange={(e) => setFilter({ ...filter, org: e.target.value })}
      >
        <option value="">All organizations</option>
        {ORGANIZATIONS.map((o) => (
          <option key={o} value={o}>{orgLabel(o)}</option>
        ))}
      </select>
      {roles && (
        <select
          aria-label="Filter role"
          value={filter.role}
          onChange={(e) => setFilter({ ...filter, role: e.target.value })}
        >
          <option value="">All roles</option>
          <option value="bishop">Bishops</option>
          <option value="pastor">Pastors</option>
        </select>
      )}
    </div>
  );
}
const filtered = (records, f) =>
  records.filter(
    (r) =>
      (!f.org || r.data.organization === f.org) &&
      (!f.role || r.data.role === f.role) &&
      normalName([r.data.name, r.data.email, r.data.church].join(" ")).includes(
        normalName(f.q),
      ),
  );
const PAGE = 60;
// Bishops are few enough to show at once; pastors page in blocks of 300.
const pageFor = (role) => (role === "bishop" ? Infinity : 300);
const initials = (name) =>
  String(name || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0])
    .join("")
    .toUpperCase();
// A registration photo is private and fetched through a signed URL; an existing
// record's portrait is a published asset.
// Grids load a 240px thumbnail (a tenth of the weight of the 640px portrait); dialogs ask for the full file with `full`.
const thumbOf = (image) => image.replace(/^(assets\/(?:portraits|bishops|pastors))\/([^/]+)\.[^.]+$/, "$1/thumbs/$2.webp");
// To do (17 Nov). A bishop sees the pastors who named them and wait to be
// confirmed; the office sees pastors no bishop has confirmed, bishops waiting
// for approval and money-transfer receipts to check.
// Pastors find their bishop by typing part of the name (17 Nov): every bishop on
// our list, registered or not. The bishop is then asked to confirm them.
function BishopSearch({ choices, value, onPick }) {
  const chosen = choices.find((b) => b.id === value) || null;
  const [q, setQ] = useState("");
  const words = normalName(q).split(" ").filter(Boolean);
  const found = words.length ? choices.filter((b) => { const n = normalName(`${b.name} ${b.denomination}`); return words.every((w) => n.includes(w)); }).slice(0, 8) : [];
  useEffect(() => { if (choices.length === 1 && !chosen) onPick(choices[0]); }, [choices.length === 1 && choices[0]?.id, Boolean(chosen)]); // FLOW: Mother Nina is the one bishop
  return <div className="reg-bishop-search">
    {chosen ? <div className="reg-candidate chosen">
      <Portrait person={chosen} />
      <div><b>{chosen.label || `Bishop ${chosen.name}`}</b><small>{[caps(chosen.denomination), chosen.organization].filter(Boolean).join(" · ")}</small></div>
      {choices.length > 1 && <button type="button" className="reg-text" onClick={() => { onPick(null); setQ(""); }}>Change</button>}
    </div> : <>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Start typing your bishop’s name" aria-label="Search for your bishop" autoComplete="off" />
      {words.length > 0 && <ul className="reg-bishop-results" role="listbox">
        {found.length ? found.map((b) => <li key={b.id}><button type="button" onClick={() => { onPick(b); setQ(""); }}>
          <Portrait person={b} /><span><b>{b.label || `Bishop ${b.name}`}</b><small>{[caps(b.denomination), b.organization].filter(Boolean).join(" · ")}</small></span>
        </button></li>) : <li className="reg-small">No bishop found with that name. Check the spelling or try the surname.</li>}
      </ul>}
    </>}
  </div>;
}
const daysLeft = (n) => n === null ? "" : n <= 0 ? "due today" : n === 1 ? "1 day left" : `${n} days left`;
// TEST (office, 21 Nov): a test account's bishop has 30 minutes, so the time and minutes are shown.
const claimWhen = (r) => r.testAccount ? `${new Date(claimDeadline(r)).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} GMT (test)` : longDate(claimDeadline(r).slice(0, 10));
// Office, 12 Dec: the date a pastor must be confirmed by (an earlier deadline for everyone,
// their group or denomination, when there is one); removal still follows the week.
const confirmWhen = (r) => confirmEarly(r) ? longDate(confirmByOf(r).slice(0, 10)) : claimWhen(r);
const confirmLeft = (r) => confirmEarly(r) ? daysLeft(Math.max(0, Math.ceil((Date.parse(confirmByOf(r)) - Date.now()) / 86400000))) : claimLeft(r);
const claimLeft = (r) => { if (!r.testAccount) return daysLeft(claimDaysLeft(r)); const m = Math.max(0, Math.ceil((Date.parse(claimDeadline(r)) - Date.now()) / 60000)); return m === 1 ? "1 minute left" : `${m} minutes left`; };
// An Archbishop's new bishops to confirm (office, 22 Nov).
function NewBishopsTodo({ state, actor, perform }) {
  const waiting = todoFor(state, actor).bishopsToApprove;
  if (!waiting.length) return null;
  return <section className="reg-card reg-todo" aria-labelledby="todo-new-bishops">
    <h2 id="todo-new-bishops">New bishops to confirm <b className="reg-todo-count">{waiting.length}</b></h2>
    <p>{waiting.length === 1 ? "A bishop who is not on our records has" : `${waiting.length} bishops who are not on our records have`} registered. As an Archbishop, please confirm each one you know to be a bishop.</p>
    <ul className="reg-todo-list">{waiting.map((r) => <li key={r.userId}>
      <Portrait person={{ photo: r.data.photo, name: r.data.name }} className="reg-todo-photo" />
      <span><b>{titleFor(r.data)} {r.data.name}</b><small>{[r.data.denomination || r.data.church, [r.data.city, r.data.country].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</small>{r.submittedAt && <small>Registered {shortDateTime(r.submittedAt)}</small>}</span>
      <span className="reg-todo-actions">
        <button type="button" className="reg-primary" onClick={() => { if (confirm(`Confirm ${r.data.name} as a bishop? They will appear on the Order of Bishops once their payment is confirmed.`)) perform("approveBishop", { userId: r.userId }, `${r.data.name} is confirmed as a bishop.`); }}>Confirm</button>
        <button type="button" className="reg-text danger" onClick={() => { const note = prompt(`Why is ${r.data.name} not confirmed? They will be emailed this.`); if (note && note.trim()) perform("reviewBishop", { userId: r.userId, decision: "denied", note: note.trim() }, "Not confirmed. They have been told why."); }}>Not a bishop</button>
      </span>
    </li>)}</ul>
  </section>;
}
function BishopTodo({ state, actor, perform }) {
  const waiting = todoFor(state, actor).pastorsToConfirm;
  if (!waiting.length) return <><TransfersTodo state={state} actor={actor} perform={perform} /><NewBishopsTodo state={state} actor={actor} perform={perform} /></>;
  return <><TransfersTodo state={state} actor={actor} perform={perform} /><NewBishopsTodo state={state} actor={actor} perform={perform} /><section className="reg-card reg-todo" aria-labelledby="todo-bishop">
    <h2 id="todo-bishop">To do <b className="reg-todo-count">{waiting.length}</b></h2>
    <p>{waiting.length === 1 ? "A pastor has" : `${waiting.length} pastors have`} registered and named you as their bishop. Confirm each one who is under you by the date shown under their name. Anyone not confirmed by then is not in good standing.</p>
    <ul className="reg-todo-list">{waiting.map((r) => <li key={r.userId}>
      <Portrait person={{ photo: r.data.photo, name: r.data.name }} className="reg-todo-photo" />
      <span><b>{titleFor(r.data)} {r.data.name}</b><small>{[r.data.denomination || r.data.church, [r.data.city, r.data.country].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</small>{r.submittedAt && <small>Registered {shortDateTime(r.submittedAt)}</small>}{claimDeadline(r) && <small className="reg-todo-deadline">Confirm by {confirmWhen(r)} · {confirmLeft(r)}</small>}</span>
      <span className="reg-todo-actions">
        <button type="button" className="reg-primary" onClick={() => perform("claim", { userId: r.userId }, `${r.data.name} is confirmed under you.`)}>Confirm</button>
        <button type="button" className="reg-text danger" onClick={() => { if (confirm(`${r.data.name} is not your pastor? The office will find their bishop.`)) perform("declinePastor", { userId: r.userId }, "Sent back to the office."); }}>Not my pastor</button>
      </span>
    </li>)}</ul>
  </section></>;
}
// Office, 4 Dec: requests to move pastors from one bishop to another.
const TRANSFER_WORDS = { waiting: "Waiting for an answer", approved: "Agreed: moved", declined: "Declined", outdated: "No longer applies (moved meanwhile)", withdrawn: "Withdrawn", closed: "Closed (moved by the office)" };
function TransferList({ list, perform, office = false }) {
  const [busy, setBusy] = useState(false);
  const answer = (ids, approve) => { setBusy(true); perform("answerTransfer", { ids, approve }, approve ? (ids.length === 1 ? "Agreed. The pastor has been moved and told by email." : `Agreed. ${ids.length} pastors moved and told by email.`) : "Declined. The bishop who asked has been told.").finally(() => setBusy(false)); };
  return <>
    <ul className="reg-todo-list">{list.map((t) => <li key={t.id}>
      <Portrait person={{ photo: t.personPhoto, image: t.personImage, name: t.personName }} className="reg-todo-photo" />
      <span><b>{t.personTitle || "Pastor"} {t.personName}</b><small>{office ? <>From <b>{t.fromName || "no bishop"}</b> to <b>{t.toName}</b></> : <>{t.toName} asks to take this pastor</>}</small><small>Asked {shortDateTime(t.at)}{t.note ? ` · “${t.note}”` : ""}</small></span>
      <span className="reg-todo-actions">
        <button type="button" className="reg-primary" disabled={busy} onClick={() => answer([t.id], true)}>Agree</button>
        <button type="button" className="reg-text danger" disabled={busy} onClick={() => answer([t.id], false)}>Decline</button>
      </span>
    </li>)}</ul>
    {list.length > 1 && <p><button type="button" className="reg-secondary" disabled={busy} onClick={() => { if (confirm(`Agree to all ${list.length}? Each pastor is moved and told by email.`)) answer(list.map((t) => t.id), true); }}>Agree to all {list.length}</button></p>}
  </>;
}
function TransfersTodo({ state, actor, perform }) {
  const list = todoFor(state, actor).transfersToAnswer;
  if (!list.length) return null;
  return <section className="reg-card reg-todo" aria-labelledby="todo-transfers">
    <h2 id="todo-transfers">Pastors another bishop has asked for <b className="reg-todo-count">{list.length}</b></h2>
    <p>{list.length === 1 ? "Another bishop has asked for a pastor who is under you." : `Other bishops have asked for ${list.length} pastors who are under you.`} Agree and the pastor moves to them; decline and the pastor stays with you. If you do not answer within 7 days, the office will decide.</p>
    <TransferList list={list} perform={perform} />
  </section>;
}
// A bishop asks for pastors who are under another bishop (the Bishop Kwabena / Bishop Sompa case).
function AskForPastors({ state, actor, perform }) {
  const [q, setQ] = useState(""), [picked, setPicked] = useState([]), [note, setNote] = useState("");
  const me = state.profiles?.find((p) => p.id === actor.id);
  const refs = useMemo(() => rosterFrom(state, people), [state]);
  const all = useMemo(() => pastorsWithBishops(state, refs), [state, refs]);
  if (!me?.bishopApproved) return null;
  const myKey = me.referenceId || me.id;
  const mine = (state.transfers || []).filter((t) => t.toAccount === actor.id).sort((a, b) => b.at.localeCompare(a.at));
  const asked = new Set(mine.filter((t) => t.status === "waiting").map((t) => t.personId));
  const found = normalName(q).length < 3 ? [] : all.filter((p) => p.bishopKey !== myKey && (normalName(p.name).includes(normalName(q)) || normalName(p.bishopName).includes(normalName(q)))).slice(0, 40);
  const chosen = all.filter((p) => picked.includes(p.id));
  const toggle = (id) => setPicked((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
  return <section className="reg-card reg-ask-pastors" aria-labelledby="ask-pastors">
    <h2 id="ask-pastors">Ask for pastors under another bishop</h2>
    <p className="reg-small">For pastors who have come under you but are still listed under another bishop. Find them by their name or their bishop's name, tick them and send the request. Their bishop agrees or declines; after 7 days without an answer, the office decides.</p>
    <input type="search" className="reg-ask-search" placeholder="Pastor's name, or their bishop's name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find pastors" />
    {normalName(q).length >= 3 && !found.length && <p className="reg-small">No pastor found.</p>}
    {found.length > 0 && <ul className="reg-ask-list">{found.map((p) => <li key={p.id}><label>
      <input type="checkbox" checked={picked.includes(p.id)} disabled={asked.has(p.id)} onChange={() => toggle(p.id)} />
      <Portrait person={p} className="reg-todo-photo" />
      <span><b>{p.title} {p.name}</b><small>{p.bishopName ? `Under ${p.bishopName}` : "No bishop"}{asked.has(p.id) ? " · already asked" : ""}</small></span>
    </label></li>)}</ul>}
    {chosen.length > 0 && <div className="reg-ask-send">
      <p><b>{chosen.length === 1 ? "1 pastor chosen" : `${chosen.length} pastors chosen`}:</b> {chosen.map((p) => p.name).join(", ")}</p>
      <textarea rows={2} placeholder="A short note for their bishop (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      <button type="button" className="reg-primary" onClick={() => perform("requestPastors", { ids: picked, note }, "Request sent. Their bishop has been emailed.").then((ok) => { if (ok) { setPicked([]); setNote(""); setQ(""); } })}>Send request</button>
    </div>}
    {mine.length > 0 && <>
      <h3>Your requests</h3>
      <ul className="reg-ask-mine">{mine.slice(0, 50).map((t) => <li key={t.id}><span><b>{t.personName}</b> <small>from {t.fromName || "no bishop"} · {shortDateTime(t.at)}</small></span><span className={`reg-ask-status ${t.status}`}>{TRANSFER_WORDS[t.status] || t.status}{t.status === "waiting" && <> · <button type="button" className="reg-text" onClick={() => perform("cancelTransfer", { ids: [t.id] }, "Request withdrawn.")}>Withdraw</button></>}</span></li>)}</ul>
    </>}
  </section>;
}
// Office: inside a bishop's record. Before he is brought down or removed, his pastors go to
// another bishop: one for all, or a different one for each.
function MovePastors({ person: b, state, perform }) {
  const key = b.id.startsWith("new:") ? b.id.slice(4) : b.id; // a bishop who signed up new: his account
  const refs = useMemo(() => rosterFrom(state, people), [state]);
  const choices = useMemo(() => bishopChoices(state, refs), [state, refs]);
  const pastors = useMemo(() => pastorsUnderBishop(state, refs, key), [state, refs, key]);
  const [open, setOpen] = useState(false), [all, setAll] = useState(""), [each, setEach] = useState({});
  const requests = (state.transfers || []).filter((t) => t.status === "waiting" && (t.fromKey === key || t.toKey === key));
  if (!pastors.length && !requests.length) return null;
  const others = choices.filter((c) => c.key !== key);
  const target = (id) => each[id] || all;
  const ready = pastors.filter((p) => target(p.id));
  const pick = (value, onChange, label) => <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}><option value="">Choose a bishop…</option>{others.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}</select>;
  return <section className="reg-move-pastors">
    <h3>His pastors <b>{pastors.length}</b></h3>
    {!open ? <>
      <p className="reg-small">To bring him down to Reverend or Pastor, or to remove him, move his pastors to another bishop first.</p>
      {pastors.length > 0 && <button type="button" className="reg-secondary" onClick={() => setOpen(true)}>Move his pastors</button>}
    </> : <>
      <label className="reg-move-all"><span>Move all to</span>{pick(all, setAll, "Move all to")}</label>
      <p className="reg-small">Or choose a different bishop for any one of them:</p>
      <ul className="reg-move-list">{pastors.map((p) => <li key={p.id}><span><b>{p.title} {p.name}</b>{p.waiting && <small> · waiting for him to confirm them</small>}</span>{pick(each[p.id] || "", (v) => setEach((x) => ({ ...x, [p.id]: v })), `Bishop for ${p.name}`)}</li>)}</ul>
      <p className="reg-office-actions">
        <button type="button" className="reg-primary" disabled={!ready.length} onClick={() => {
          const names = new Map(others.map((c) => [c.key, c.name]));
          if (!confirm(`Move ${ready.length === 1 ? "1 pastor" : `${ready.length} pastors`}?\n\n${ready.map((p) => `${p.name} → ${names.get(target(p.id))}`).join("\n")}\n\nEach pastor is told by email.`)) return;
          perform("movePastors", { moves: ready.map((p) => ({ id: p.id, to: target(p.id) })) }, ready.length === 1 ? "1 pastor moved and told by email." : `${ready.length} pastors moved and told by email.`).then((ok) => { if (ok) { setOpen(false); setAll(""); setEach({}); } });
        }}>Move {ready.length || ""} {ready.length === 1 ? "pastor" : "pastors"}</button>
        <button type="button" className="reg-text" onClick={() => setOpen(false)}>Cancel</button>
      </p>
    </>}
    {requests.length > 0 && <>
      <h3>Requests to move pastors <b>{requests.length}</b></h3>
      <TransferList list={requests} perform={perform} office />
    </>}
  </section>;
}
// Office, 4 Dec: how many pastors are still waiting for their bishop, by removal day.
function DeadlineSummary({ list }) {
  const groups = deadlineGroups(list);
  const today = new Date().toISOString().slice(0, 10);
  return <div className="reg-deadline-summary">
    <p><b>{list.length.toLocaleString()} {list.length === 1 ? "pastor is" : "pastors are"} still waiting for their bishop to confirm them.</b> Removed if not confirmed:</p>
    <ul>{groups.map(({ day, count }) => <li key={day || "none"}><span>{day ? `${day === today ? "Today, " : ""}${longDate(day)}` : "No deadline set"}</span><b>{count.toLocaleString()}</b></li>)}</ul>
  </div>;
}
function OfficeTodo({ state, actor, onOpen, perform }) {
  const todo = todoFor(state, actor);
  const refById = new Map([...overlayReferences(people, state), ...(state.extraReferences || [])].map((p) => [p.id, p]));
  const groups = [
    ["Pastors waiting for their bishop", "Unclaimed", todo.pastorsToConfirm, (r) => `under ${r.data.bishopName || "no bishop named"}${claimDeadline(r) ? ` · removed ${claimWhen(r)} if not confirmed (${claimLeft(r)})` : ""}`],
    ["Bishops waiting for approval", "Approvals", todo.bishopsToApprove, (r) => r.data.denomination || r.data.organization || ""],
    ["Receipts to check (money transfer app)", "Payments", todo.receiptsToCheck, (r) => `${titleCase(r.data.role)} · transaction ${r.transactionId || "not given"}${r.receiptProblems?.length ? ` · ${r.receiptProblems[0]}` : ""}`],
  ];
  return <section className="reg-card reg-todo" aria-labelledby="todo-office">
    <h2 id="todo-office">To do {todo.total > 0 ? <b className="reg-todo-count">{todo.total}</b> : null}</h2>
    {!todo.total ? <p className="reg-small">Nothing waiting. New registrations and receipts will appear here.</p> : <div className="reg-todo-groups">{groups.filter(([, , list]) => list.length).map(([title, view, list, note]) => <div key={view} className="reg-todo-group">
      <h3>{title} <b>{list.length}</b></h3>
      {view === "Unclaimed" && <DeadlineSummary list={list} />}
      <ul>{list.slice(0, 6).map((r) => <li key={r.userId}><b>{r.data.name}</b> <small>{note(r)}</small></li>)}{list.length > 6 && <li><small>and {list.length - 6} more</small></li>}</ul>
      <button type="button" className="reg-text" onClick={() => onOpen(view)}>Open {title.toLowerCase().replace(/ \(.*\)/, "")} →</button>
    </div>)}</div>}
    {deadlineOf(state).scheduled.length > 0 && <div className="reg-todo-group">
      <h3>Deadlines coming up <b>{deadlineOf(state).scheduled.length}</b></h3>
      <ul>{[...deadlineOf(state).scheduled].sort((a, b) => a.date.localeCompare(b.date)).map((g) => <li key={`${g.kind}:${g.name}`}><b>{g.name}</b> <small>{new Date(`${g.date}T12:00:00Z`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })} · applies by itself at the end of that day (midnight GMT)</small></li>)}</ul>
      <p className="reg-small">Change or remove a date in Settings › Deadline for one group or denomination.</p>
    </div>}
    {todo.transfersDue.length > 0 && <div className="reg-todo-group reg-dupes">
      <h3>Pastor move requests for the office <b>{todo.transfersDue.length}</b></h3>
      <p className="reg-small">A bishop asked for these pastors and their bishop has not answered in 7 days (or has no account). Agree to move each pastor, or decline.</p>
      {perform && <TransferList list={todo.transfersDue} perform={perform} office />}
    </div>}
    {todo.heldPeople.length > 0 && <div className="reg-todo-group reg-dupes">
      <h3>Possible blocked people <b>{todo.heldPeople.length}</b></h3>
      <p className="reg-small">Their name is close to someone on your Blocked people list (Settings). They are held off the pages until you decide.</p>
      <ul>{todo.heldPeople.map((r) => { const b = (state.blocked || []).find((x) => x.id === r.blockHold); return <li key={r.userId} className="reg-dupe">
        <span className="reg-dupe-pair">
          <span><Portrait person={{ photo: r.data.photo, name: r.data.name }} /><b>{r.data.name}</b><small>Registered · {[r.data.denomination, [r.data.city, r.data.country].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</small></span>
          <span><b>{b?.name || "On the list"}</b><small>Blocked list{b?.note ? ` · ${b.note}` : ""}</small></span>
        </span>
        {perform && <span className="reg-todo-actions">
          <button type="button" className="reg-primary" onClick={() => perform("allowHeld", { userId: r.userId }, `${r.data.name} is allowed.`)}>Not the same person: allow</button>
          <button type="button" className="reg-text danger" onClick={() => { if (confirm(`Block ${r.data.name}? The site will stop working for them.`)) perform("blockHeld", { userId: r.userId }, `${r.data.name} is blocked.`); }}>Same person: block</button>
        </span>}
      </li>; })}</ul>
    </div>}
    {todo.possibleDuplicates.length > 0 && <div className="reg-todo-group reg-dupes">
      <h3>Possible duplicates <b>{todo.possibleDuplicates.length}</b></h3>
      <p className="reg-small">These people registered as new, but we may already have them on our list under another name (a fuller name, or a name that has changed), found by the same phone, email, date of birth or face. Link keeps their new details, including their new name, and the photo we have.</p>
      <ul>{todo.possibleDuplicates.map((r) => { const ref = refById.get(r.possibleRecord); if (!ref) return null; return <li key={r.userId} className="reg-dupe">
        <span className="reg-dupe-pair">
          <span><Portrait person={{ photo: r.data.photo, name: r.data.name }} /><b>{r.data.name}</b><small>Registered · {[r.data.city, r.data.country].filter(Boolean).join(", ")}</small>{r.possibleRecordBy === "face" && <small className="reg-dupe-why">Same face, different name</small>}</span>
          <span><Portrait person={ref} /><b>{ref.name}</b><small>On our list · {[ref.denomination, ref.city || ref.country].filter(Boolean).join(" · ")}</small></span>
        </span>
        {perform && <span className="reg-todo-actions">
          <button type="button" className="reg-primary" onClick={() => perform("linkRecord", { userId: r.userId, referenceId: ref.id }, `${r.data.name} is now linked to ${ref.name}.`)}>Link</button>
          <button type="button" className="reg-text" onClick={() => perform("notSamePerson", { userId: r.userId, referenceId: ref.id }, "Kept as two different people.")}>Not the same person</button>
        </span>}
      </li>; })}</ul>
    </div>}
  </section>;
}
function Portrait({ person, className = "", full = false }) {
  if (person.photo)
    return (
      <Media path={person.photo} alt={person.name} className={className} />
    );
  if (person.image) {
    const src = `${base}/${full ? person.image : thumbOf(person.image)}`;
    return (
      <PortraitImage
        media={person.image}
        className={className}
        style={{ cssText: portraitStyle(person.image) }}
        src={src}
        fallbackSrc={full ? undefined : `${base}/${person.image}`}
        alt={person.name}
      />
    );
  }
  if (person.standing === false)
    return (
      <div className={`reg-placeholder reg-unconfirmed ${className}`} role="img" aria-label={`${person.name} · not yet confirmed`}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7v1H4z" /></svg>
      </div>
    );
  return (
    <div className={`reg-placeholder ${className}`} aria-label={person.name}>
      {initials(person.name) || "◯"}
    </div>
  );
}
// Red means: a bishop has not registered yet, or a pastor has not been claimed yet.
const statusWords = (p) =>
  p.role === "bishop"
    ? p.updated
      ? "Registered this year"
      : "Not yet registered"
    : p.updated
      ? "Claimed by their bishop"
      : "Not yet claimed";
function Dot({ person }) {
  const words = statusWords(person);
  return (
    <span
      className={`reg-dot ${person.updated ? "updated" : "stale"}`}
      title={words}
    >
      <span className="reg-visually-hidden">{words}</span>
    </span>
  );
}
const personMatches = (p, f) =>
  (!f.org || p.organization === f.org) &&
  inGroup(p, f.group) && // the record's own group or an Order of Bishops group (29 Nov)
  (!f.denomination || (f.denomination === NO_DENOMINATION ? p.denominationListed === false : p.denomination === f.denomination)) &&
  (!f.country || p.country === f.country) &&
  (!f.state ||
    (f.state === "updated" && p.updated) ||
    (f.state === "stale" && !p.updated)) &&
  (!f.q ||
    normalName(`${p.name} ${p.city} ${p.country} ${p.denomination} ${p.group || ""}`).includes(
      normalName(f.q),
    ));
function DirectoryFilters({ filter, setFilter, options, site = "" }) {
  const set = (patch) => setFilter({ ...filter, ...patch });
  return (
    <div className="reg-filters">
      <input
        aria-label="Search people"
        placeholder="Search by name, city or denomination"
        type="search"
        value={filter.q}
        onChange={(e) => set({ q: e.target.value })}
      />
      {!site && <select
        aria-label="Filter organization"
        value={filter.org}
        onChange={(e) =>
          set({ org: e.target.value, group: "", denomination: "", country: "" })
        }
      >
        <option value="">All organizations</option>
        {options.organization.map((o) => (
          <option key={o} value={o}>{orgLabel(o)}</option>
        ))}
      </select>}
      {"group" in filter && (
        <select
          aria-label="Filter group"
          value={filter.group}
          onChange={(e) => set({ group: e.target.value, denomination: "" })}
        >
          <option value="">All groups</option>
          {options.group.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
      )}
      <select
        aria-label="Filter denomination"
        value={filter.denomination}
        onChange={(e) => set({ denomination: e.target.value })}
      >
        <option value="">All denominations</option>
        {options.unlisted > 0 && <option value={NO_DENOMINATION}>No denomination · {options.unlisted.toLocaleString()}</option>}
        {options.denomination.map((d) => (
          <option key={d} value={d}>{caps(d)}</option>
        ))}
      </select>
      {"country" in filter && (
        <select
          aria-label="Filter country"
          value={filter.country}
          onChange={(e) => set({ country: e.target.value })}
        >
          <option value="">All countries</option>
          {options.country.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      )}
      {"state" in filter && (
        <select
          aria-label="Filter updated people"
          value={filter.state}
          onChange={(e) => set({ state: e.target.value })}
        >
          <option value="">Everyone</option>
          <option value="updated">Registered · claimed</option>
          <option value="stale">Not yet registered · claimed</option>
        </select>
      )}
    </div>
  );
}
// Choices come from the records in view, so an organization narrows the
// denominations and countries offered.
const filterOptions = (list, org, group = "") => {
  const scope = list.filter((p) => (!org || p.organization === org) && inGroup(p, group));
  const unique = (field, from) =>
    [...new Set(from.map((p) => p[field]).filter(Boolean))].sort();
  return {
    organization: unique("organization", list),
    // Every group of the organization stays offered after one is picked (19 Nov).
    group: groupNames(list.filter((p) => !org || p.organization === org)), // with the Order of Bishops groups (29 Nov)
    // Only denominations that still exist; the rest fall under "No denomination".
    denomination: unique("denomination", scope.filter((p) => p.denominationListed !== false)),
    unlisted: scope.filter((p) => p.denominationListed === false).length,
    country: unique("country", scope),
  };
};
// The same duplicate rule the server applies, so the preview matches what will be kept.
const uniqueRows = (rows) =>
  rows.filter((r, i) => !rows.slice(0, i).some((x) => namesAlike(x.name, r.name) && dobClose(x.dob, r.dob)));
// A sheet of blank rows to fill in: full name and date of birth per pastor.
// Empty rows are ignored; a spreadsheet can fill rows too; more rows on demand.
const blankSlots = (n) => Array.from({ length: n }, () => ({ name: "", dob: "" }));
function PastorSlots({ slots, setSlots, count = 4 }) {
  const update = (i, key, value) => setSlots((rows) => rows.map((r, k) => (k === i ? { ...r, [key]: value } : r)));
  const problem = (r) => {
    if (!r.name.trim() && !r.dob) return "";
    if (r.name.trim().split(/\s+/).length < 2) return "Full name needed (first and last).";
    if (!r.dob) return "Date of birth needed.";
    return "";
  };
  return (
    <div className="reg-slots">
      <div className="reg-slot head" aria-hidden="true"><span>#</span><span>Pastor’s full name</span><span>Date of birth</span></div>
      {slots.map((r, i) => (
        <div key={i} className={`reg-slot ${problem(r) ? "bad" : r.name.trim() && r.dob ? "ok" : ""}`}>
          <span className="reg-slot-n">{i + 1}</span>
          <input aria-label={`Pastor ${i + 1} full name`} value={r.name} onChange={(e) => update(i, "name", e.target.value)} placeholder="Full name" autoComplete="off" />
          <input aria-label={`Pastor ${i + 1} date of birth`} type="date" value={r.dob} onChange={(e) => update(i, "dob", e.target.value)} max={new Date().toISOString().slice(0, 10)} />
          {problem(r) && <small className="reg-slot-error">{problem(r)}</small>}
        </div>
      ))}
      <button type="button" className="reg-text" onClick={() => setSlots((rows) => [...rows, ...blankSlots(count)])}>+ Add {count} more rows</button>
    </div>
  );
}
// Rows that are actually filled in, as the list expects them.
const filledSlots = (slots) => slots.filter((r) => r.name.trim() && r.dob).map((r) => ({ name: r.name.trim().replace(/\s+/g, " "), dob: r.dob }));
const slotsComplete = (slots) => slots.every((r) => (!r.name.trim() && !r.dob) || (r.name.trim().split(/\s+/).length >= 2 && r.dob));
// A clean, read-only look at rows about to be submitted: name and date of birth.
function RowsTable({ rows, title, onRemove }) {
  if (!rows.length) return null;
  return (
    <div className="reg-rows">
      {title && <p className="reg-rows-title">{title} <b>{rows.length}</b></p>}
      <div className="reg-rows-scroll">
        <table>
          <thead><tr><th>#</th><th>Full name</th><th>Date of birth</th>{onRemove && <th />}</tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}><td>{i + 1}</td><td>{r.name}</td><td>{longDate(r.dob)}</td>{onRemove && <td><button type="button" className="reg-text danger" onClick={() => onRemove(i)} aria-label={`Remove ${r.name}`}>×</button></td>}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
// Given names in normal weight, the surname bold: lists are ordered by surname.
function PersonName({ name }) {
  const { given, surname } = splitName(name);
  return <>{given && <span className="reg-given">{given} </span>}{surname}</>;
}
function PeopleGrid({ list, limit, onMore, onOpen, dots = true, compact = false, counts = null, showConfirmed = false }) {
  return (
    <>
      <div className={`reg-people-grid ${compact ? "compact" : ""}`}>
        {list.slice(0, limit).map((p) => p.standing === false ? (
          <button className="reg-person-card reg-dark" key={p.id} onClick={() => onOpen(p)} aria-label={`${p.role === "bishop" ? "Bishop" : "Pastor"} ${p.n || ""} · not yet approved`}>
            <span className="reg-person-portrait">
              {p.n && <span className="reg-person-n">{p.n}</span>}
              <Portrait person={p} />
            </span>
          </button>
        ) : (
          <button
            className="reg-person-card"
            key={p.id}
            onClick={() => onOpen(p)}
          >
            <span className="reg-person-portrait">
              {p.n && <span className="reg-person-n">{p.n}</span>}
              <Portrait person={p} />
            </span>
            <div className="reg-person-name">
              <h3><PersonName name={p.name} /></h3>
              {p.role === "bishop" && counts?.get(p.id) > 0 && <span className="reg-count-pill">{overseeing(counts.get(p.id))}</span>}
              {dots && <Dot person={p} />}
              {showConfirmed && <small className="reg-confirmed-at">{p.confirmedAt ? `Confirmed ${gmtDateTime(p.confirmedAt)}` : "Not yet confirmed"}</small>}
              {dots && p.denominationListed === false && <small className="reg-no-denomination">No denomination{p.denomination ? ` · was ${p.denomination}` : ""}</small>}
            </div>
          </button>
        ))}
      </div>
      {list.length > limit && (
        <button className="reg-secondary full" onClick={onMore}>
          Show more · {(list.length - limit).toLocaleString()} remaining
        </button>
      )}
    </>
  );
}
const directoryHeading = (role) =>
  `${role === "bishop" ? "Bishops’" : "Pastors’"} Roll of Good Standing`;
// Members open each roll from the sidebar; the tab name doubles as the heading.
const ROLL_TABS = ["Bishops in Good Standing", "Pastors in Good Standing"];
// Rev. and Lady Rev. (any spelling of Reverend).
const isReverend = (p) => /^(lady\s+)?rev/i.test(String(p.title || "").trim());
const rollTabRole = (tab) => (tab === ROLL_TABS[0] ? "bishop" : tab === ROLL_TABS[1] ? "pastor" : null);
// Office, 11 Dec: the years before this one. The first year on this site (2027) began from
// our original list, everyone on the pages then, who were in good standing for 2026.
const FIRST_SITE_YEAR = 2027;
function PastYears({ state, role, setRole, perform, actor }) {
  const years = [];
  for (let y = state.year - 1; y >= FIRST_SITE_YEAR - 1; y--) years.push(y);
  const [year, setYear] = useState(years[0]);
  if (!years.length) return <Empty title="No past years yet">Each year's records appear here once the next year begins.</Empty>;
  return <>
    <label className="reg-sort">Year{" "}
      <select value={year} onChange={(e) => setYear(Number(e.target.value))}>{years.map((y) => <option key={y} value={y}>{y}</option>)}</select>
    </label>
    <Directory key={year} state={state} year={year} role={role} setRole={setRole} perform={perform} actor={actor} mode="past" />
  </>;
}
function Directory({ state, year, role, setRole, perform, actor, mode = "original" }) {
  const [filter, setFilter] = useState({
      q: "",
      org: "",
      group: "",
      denomination: "",
      state: "",
    }),
    [limit, setLimit] = useState(PAGE),
    [selectedId, setSelectedId] = useState(null),
    [order, setOrder] = useState("name"); // office, 3 Dec: pastors by when they were confirmed
  const all = useMemo(() => {
    const catalog = catalogOf(state);
    const refs = rosterFrom(state, people);
    if (mode === "past") {
      // The original list was everyone on the pages: all in good standing for the year before the site.
      const original = new Set(refs.map((p) => p.id)), removed = officeRemoved(state);
      const before = year < FIRST_SITE_YEAR;
      const list = directoryPeople(state, refs, year)
        .filter((p) => !removed.has(p.id) && (!before || original.has(p.id)))
        // Office, 11 Dec: both those in good standing that year and those who never came into it.
        .map((p) => ({ ...p, updated: before || (inGoodStanding(p.registration) && !p.registration.hidden), denominationListed: denominationListed(catalog, p) }));
      return withOrderGroups(list, state.pageStructure || ORDER_STRUCTURE, state.orderChoices || orderChoicesOf(state));
    }
    // Office, 11 Dec: anyone a deadline took off the pages leaves the existing records too;
    // they are in the past years' records.
    const gone = mode === "original" ? new Set(deadlineHidden(state, refs)) : new Set();
    const everyone = withOrderGroups(directoryPeople(state, refs, year).filter((p) => !gone.has(p.id)).map((p) => ({ ...p, denominationListed: denominationListed(catalog, p) })), state.pageStructure || ORDER_STRUCTURE, state.orderChoices || orderChoicesOf(state));
    // The registered view is what the public roll counts (office, 1 Dec): people in good
    // standing (confirmed and the payment confirmed, not held), not only confirmed.
    return mode === "registered"
      ? everyone.filter((p) => inGoodStanding(p.registration) && !p.registration.hidden)
      : everyone;
  }, [state, year, mode]);
  // The open record follows the live list, so office edits show at once and a deleted record closes.
  const selected = selectedId ? all.find((p) => p.id === selectedId) || null : null;
  const setSelected = (p) => setSelectedId(p ? p.id : null);
  const trail = useTrail(selected, setSelected);
  const scope = useMemo(
    () => all.filter((p) => personMatches(p, filter)),
    [all, filter],
  );
  const byConfirmed = role === "pastor" && order !== "name";
  const list = useMemo(() => {
    const chosen = scope.filter((p) => inRole(p, role));
    if (!byConfirmed) return chosen.sort(byRank);
    // Not yet confirmed go last; earliest or latest first.
    const t = (p) => (p.confirmedAt ? Date.parse(p.confirmedAt) : null);
    return chosen.sort((a, b) => (t(a) == null) - (t(b) == null) || (order === "first" ? t(a) - t(b) : t(b) - t(a)) || byRank(a, b));
  }, [scope, role, order, byConfirmed]);
  // The Pastors view lists the bishops too; the good-standing boxes count pastors only.
  const shown = role === "pastor" ? list.filter((p) => p.role === "pastor" || isLay(p)) : list;
  // Office, 12 Dec: "in good standing" is as the public pages and the deadlines have it
  // (confirmed and paid), so every count in Admin agrees. Past years keep their own.
  const okIds = useMemo(() => deadlineGoodIds(state, rosterFrom(state, people)), [state]);
  const standing = (p) => mode === "past" ? p.updated : okIds.has(p.id.startsWith("new:") ? `u:${p.id.slice(4)}` : p.id);
  useEffect(() => setLimit(pageFor(role)), [filter, role]);
  const options = useMemo(
    () => filterOptions(all, filter.org, filter.group),
    [all, filter.org, filter.group],
  );
  // Pastors a bishop confirmed on this cycle's annual list.
  const linkedPastors = (bishop) => {
    const account =
      bishop.registration?.userId ||
      state.profiles.find((x) => x.bishopApproved && x.referenceId === bishop.id)?.id;
    if (!account) return [];
    const keys = new Set([bishop.id, account]);
    const ids = new Set(
      state.rosters
        .filter((r) => r.year === year && r.bishopId === account && r.status === "active" && r.referenceId)
        .map((r) => r.referenceId),
    );
    // Pastors linked to an old record, plus anyone who registered and was claimed under this bishop this year.
    return all.filter(
      (q) =>
        q.role === "pastor" &&
        (ids.has(q.id) || (q.registration?.status === "confirmed" && keys.has(q.registration.data.bishopId))),
    );
  };
  const [adding, setAdding] = useState(false);
  return (
    <>
      {perform && mode !== "past" && (
        <div className="reg-office-bar">
          <button className="reg-secondary" onClick={() => setAdding(true)}>
            {mode === "registered" ? "+ Add a person to the roll" : "+ Add a record"}
          </button>
        </div>
      )}
      {adding && (
        <Dialog title={mode === "registered" ? "Add a person to the roll" : "Add a record"} onClose={() => setAdding(false)}>
          <AddPersonForm state={state} mode={mode} onDone={() => setAdding(false)} perform={perform} actor={actor} />
        </Dialog>
      )}
      <div className="reg-stats">
        {[
          ["Bishops", scope.filter((p) => p.role === "bishop" && !isLay(p)).length],
          ["Lay Presidents", scope.filter(isLay).length],
          ["Pastors", scope.filter((p) => p.role === "pastor" || isLay(p)).length],
          ["Bishops and pastors", scope.length],
          // Office, 10 Dec: only the people of the view shown (the Pastors view also lists bishops).
          [
            (role === "bishop" ? "Bishops in good standing" : "Pastors in good standing") + (mode === "past" ? ` in ${year}` : ""),
            shown.filter(standing).length,
          ],
          [
            (role === "bishop" ? "Bishops not in good standing" : "Pastors not in good standing") + (mode === "past" ? ` in ${year}` : ""),
            shown.filter((p) => !standing(p)).length,
          ],
          // Office, 14 Dec: the pastors in good standing split by title, next to the combined count.
          ...(role === "pastor" ? [
            ["Reverends in good standing" + (mode === "past" ? ` in ${year}` : ""), shown.filter((p) => standing(p) && isReverend(p)).length],
            ["Pastors (not Rev.) in good standing" + (mode === "past" ? ` in ${year}` : ""), shown.filter((p) => standing(p) && !isReverend(p)).length],
          ] : []),
        ].map(([label, n]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{n.toLocaleString()}</strong>
          </div>
        ))}
      </div>
      <DirectoryFilters
        filter={filter}
        setFilter={setFilter}
        options={options}
      />
          <div className="reg-switch" role="group" aria-label="Role">
            {[
              ["bishop", "Bishops"],
              ["pastor", "Pastors"],
            ].map(([value, label]) => (
              <button
                key={value}
                aria-label={label}
                aria-pressed={role === value}
                className={role === value ? "active" : ""}
                onClick={() => setRole(value)}
              >
                {label}{" "}
                <strong>
                  {countRole(scope, value).toLocaleString()}
                </strong>
              </button>
            ))}
          </div>
          {role === "pastor" && (
            <label className="reg-sort">
              Order{" "}
              <select value={order} onChange={(e) => setOrder(e.target.value)}>
                <option value="name">By name</option>
                <option value="first">First confirmed first</option>
                <option value="latest">Latest confirmed first</option>
              </select>
            </label>
          )}
          {list.length ? (
            <PeopleGrid
          compact={role === "pastor"}
              showConfirmed={byConfirmed}
              list={list}
              limit={limit}
              onMore={() => setLimit((n) => n + 300)}
              onOpen={setSelected}
            />
          ) : (
            <Empty title={`No ${role === "bishop" ? "bishops" : "pastors"} found`}>
              Try changing your search or filters.
            </Empty>
          )}
      {selected && (
        <Dialog title={selected.name} onClose={trail.close} onBack={trail.back} backLabel={trail.backLabel} {...stepper(list, selected, trail.step)}>
          <RecordDetails
            person={selected}
            under={linkedPastors(selected)}
            onOpen={trail.open}
            perform={perform}
            state={state}
            actor={actor}
          />
        </Dialog>
      )}
    </>
  );
}
function PhotoSummary({ progress, onSelect }) {
  if (!progress) return null;
  return <>
    <div className="reg-photo-stats" role="group" aria-label="Pastor photo progress" aria-live="polite">
      {[
        ['Missing photos', progress.missing, 'missing', 'Need a photo on file'],
        ['Photos to replace', progress.replace, 'replace', 'Flagged photos still awaiting an update'],
        ['Missing photos added', progress.added, null, `From the submitted-roster baseline of ${progress.originalMissing.toLocaleString()}`],
        ['Replacement photos updated', progress.replaced, null, 'New photos supplied for flagged records'],
      ].map(([label, count, status, detail]) => <button type="button" key={label} disabled={!status} onClick={() => onSelect?.(status)}>
        <span>{label}</span><strong>{count.toLocaleString()}</strong><small>{detail}</small>
      </button>)}
    </div>
    {progress.removedFromOriginal > 0 && <p className="reg-photo-note">{progress.removedFromOriginal} records from the original missing list were merged or removed. These are separate from photos added.</p>}
  </>;
}
function PhotoTasks({ state, progress, filter, setFilter, perform, actor, refresh }) {
  const [q, setQ] = useState(''), [bishop, setBishop] = useState(''), [limit, setLimit] = useState(50), [selectedId, setSelectedId] = useState(null);
  const all = useMemo(() => directoryPeople({ ...state, hidden: [] }, rosterFrom(state, people), state.year), [state]);
  const missing = new Set(progress.missingIds), replace = new Set(progress.replaceIds);
  const tasks = all.filter(p => missing.has(p.id) || replace.has(p.id));
  const bishops = [...new Set(tasks.map(p => p.bishop || 'Office to assign'))].sort();
  const list = tasks.filter(p => (filter === 'all' || (filter === 'missing' ? missing.has(p.id) : replace.has(p.id))) &&
    (!bishop || (p.bishop || 'Office to assign') === bishop) && (!q || normalName(`${p.name} ${p.bishop} ${p.branch} ${p.city} ${p.country} ${p.id}`).includes(normalName(q)))).sort(bySurname);
  const selected = selectedId && all.find(p => p.id === selectedId);
  useEffect(() => setLimit(50), [q, bishop, filter]);
  // Office, 14 Dec: the face check's finds: two records that seem to show the same person.
  const matches = (state.faceMatches || []).filter(m => m.status === 'open').map(m => ({ ...m, pa: all.find(p => p.id === m.a), pb: all.find(p => p.id === m.b) })).filter(m => m.pa && m.pb);
  return <>
    {matches.length > 0 && <section className="reg-face-matches">
      <h3>Same face on two records ({matches.length})</h3>
      <p className="reg-small">The face check thinks these two records show the same person. Open each one: replace the wrong photo, or mark them as different people.</p>
      <div className="reg-table-wrap"><table className="reg-table"><thead><tr><th>Record</th><th>Record</th><th><span className="reg-visually-hidden">Actions</span></th></tr></thead><tbody>
        {matches.map(m => <tr key={`${m.a}|${m.b}`}>
          {[m.pa, m.pb].map(p => <td key={p.id}><button type="button" className="reg-face-person" onClick={() => setSelectedId(p.id)}><Portrait person={p} /><span><b>{p.name}</b><small>{p.bishop ? `Bishop ${p.bishop}` : 'Office to assign'}</small><small>{p.id}</small></span></button></td>)}
          <td><button type="button" className="reg-secondary" onClick={() => perform('faceMatch', { a: m.a, b: m.b, status: 'different' }, 'Marked as different people.')}>Different people</button></td>
        </tr>)}
      </tbody></table></div>
    </section>}
    <PhotoSummary progress={progress} onSelect={setFilter} />
    <div className="reg-photo-tools">
      <div className="reg-switch" role="group" aria-label="Photo task type">
        {['all', 'missing', 'replace'].map(status => <button type="button" key={status} aria-pressed={filter === status} className={filter === status ? 'active' : ''} onClick={() => setFilter(status)}>{status === 'all' ? 'All photo tasks' : status === 'missing' ? 'Missing photos' : 'Photos to replace'}</button>)}
      </div>
      <button type="button" className="reg-secondary" onClick={refresh}>Refresh counts</button>
    </div>
    <div className="reg-filters">
      <input type="search" aria-label="Search photo tasks" placeholder="Search pastor, branch or record ID" value={q} onChange={e => setQ(e.target.value)} />
      <select aria-label="Filter photo tasks by bishop" value={bishop} onChange={e => setBishop(e.target.value)}><option value="">All bishops / overseers</option>{bishops.map(b => <option key={b}>{b}</option>)}</select>
    </div>
    <p>{list.length.toLocaleString()} {list.length === 1 ? 'pastor' : 'pastors'} in this view</p>
    {list.length ? <div className="reg-table-wrap"><table className="reg-table reg-photo-tasks"><thead><tr><th>Photo</th><th>Pastor</th><th>Bishop / overseer</th><th>Photo task</th><th><span className="reg-visually-hidden">Actions</span></th></tr></thead><tbody>
      {list.slice(0, limit).map(p => <tr key={p.id}>
        <td><Portrait person={p} /></td>
        <td><b>{p.name}</b><small>{[p.branch, placeOf(p)].filter(Boolean).join(' · ')}</small><small>{p.id}</small></td>
        <td>{p.bishop || 'Office to assign'}</td>
        <td>{missing.has(p.id) ? 'Missing photo' : <><b>Replace photo</b>{photoTask(p, state).codes.map(code => <small key={code}>{PHOTO_REASONS[code]}</small>)}</>}</td>
        <td><button type="button" className="reg-secondary" onClick={() => setSelectedId(p.id)}>{missing.has(p.id) ? 'Add photo' : 'Replace photo'}</button></td>
      </tr>)}
    </tbody></table></div> : <Empty title="No photo tasks found">Try another filter, or refresh the counts.</Empty>}
    {list.length > limit && <button className="reg-secondary full" onClick={() => setLimit(n => n + 50)}>Show more · {(list.length-limit).toLocaleString()} remaining</button>}
    {selected && <Dialog title={selected.name} onClose={() => setSelectedId(null)}><RecordDetails person={selected} state={state} perform={perform} actor={actor} onOpen={p => setSelectedId(p.id)} /></Dialog>}
  </>;
}
function PhotoReviewControls({ person, state, perform }) {
  const [open, setOpen] = useState(false), [reason, setReason] = useState('LOW');
  const task = photoTask(person, state);
  if (person.role !== 'pastor' || person.organization === 'FLOW') return null;
  return <section className="reg-office-editor">
    <h3>Photo task</h3>
    <p>{task.status === 'missing' ? 'Missing photo' : task.status === 'replace' ? 'Photo needs replacement' : 'No outstanding photo task'}</p>
    {task.codes.map(code => <p key={code} className="reg-photo-note">{PHOTO_REASONS[code]}</p>)}
    {task.status !== 'missing' && <div className="reg-office-actions">
      <button type="button" className="reg-secondary" onClick={() => setOpen(!open)}>Mark photo for replacement</button>
      {task.status === 'replace' && <button type="button" className="reg-secondary" onClick={() => perform('reviewPhoto', { referenceId: person.id, status: 'ok' }, 'This photo is marked acceptable.')}>Photo is acceptable</button>}
    </div>}
    {open && <div className="reg-fields"><Field label="Reason to replace photo"><select value={reason} onChange={e => setReason(e.target.value)}>{Object.entries(PHOTO_REASONS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></Field><div className="reg-form-actions"><button type="button" className="reg-primary" onClick={() => perform('reviewPhoto', { referenceId: person.id, status: 'replace', codes: [reason] }, 'Photo added to the replacement list.').then(ok => ok && setOpen(false))}>Save photo task</button></div></div>}
  </section>;
}
function RecordDetails({ person: p, under = [], onOpen, perform, state, actor }) {
  // Office, 3 Dec: a signed-in person opening someone's record is recorded (once in ten
  // minutes), and a screenshot key pressed meanwhile names whose record was on screen.
  useEffect(() => {
    if (!p?.id) return;
    setOpenRecord(p);
    if (actor?.id) api.reportView({ what: "opened", person: p.id, personName: p.name, page: `${location.pathname}${location.search}`.slice(0, 300) });
    return () => setOpenRecord(null);
  }, [p?.id, actor?.id]);
  const changed = (field) =>
    p.recorded && p.recorded[field] && p.recorded[field] !== p[field];
  const r = p.registration;
  const canChoose = Boolean(r && r.data?.photo && p.image && perform);
  const showing = r?.displayPhoto === "upload" && r?.photoByOffice ? "upload" : "reference"; // our photo unless the office picked the upload
  return (
    <>
      <div className="reg-record-hero centred">
        <Portrait person={p} className="reg-record-photo large" full />
        {r?.photoChangedAt && <p className="reg-attire-flag warn">Photo changed after approval · {shortDateTime(r.photoChangedAt)}</p>}
        {r?.data?.photoCheck && attireWords(r.data.photoCheck) && (
          <p className={`reg-attire-flag ${r.data.photoCheck.verdict === "ok" ? "ok" : "warn"}`}>{attireWords(r.data.photoCheck)}</p>
        )}
        {r?.autoPhoto && !r.photoByOffice && <p className="reg-attire-flag ok">Edited automatically to the official look{r.autoPhotoAt ? ` · ${shortDateTime(r.autoPhotoAt)}` : ""}{perform && <> · <button type="button" className="reg-text" onClick={() => perform("choosePhoto", { userId: r.userId, source: p.image ? "reference" : "upload" }, "The roll now shows the photo from before the automatic edit.")}>Show the photo from before</button> · <button type="button" className="reg-text" onClick={() => perform("choosePhoto", { userId: r.userId, source: "again" }, "A fresh edit has been asked for. It appears in about a minute.")}>Edit again</button></>}</p>}
        {r?.autoPhoto && r.photoByOffice && perform && <p className="reg-attire-flag warn">The roll shows the photo from before the automatic edit. <button type="button" className="reg-text" onClick={() => perform("choosePhoto", { userId: r.userId, source: "edited" }, "The roll now shows the edited photo.")}>Use the edited photo</button></p>}
        {!r?.autoPhoto && r?.data?.photo && r.status !== "draft" && perform && !p.image && <p className="reg-small"><button type="button" className="reg-text" onClick={() => perform("choosePhoto", { userId: r.userId, source: "again" }, "The photo will be edited to the official look in about a minute.")}>Edit this photo to the official look</button></p>}
        {r?.autoPhotoNote && <p className="reg-attire-flag warn">{r.autoPhotoNote}</p>}
        {r?.autoPhotoError && !r.autoPhoto && <p className="reg-attire-flag warn">Automatic photo edit did not work{r.autoPhotoFailed ? " (gave up after 3 tries)" : " (will try again)"}: {r.autoPhotoError}</p>}
        {canChoose && (
          <div className="reg-photo-choice">
            <p>Which photo should the roll show?</p>
            {[
              ["upload", "New upload", { photo: r.data.photo, name: p.name }],
              ["reference", "Existing photo", { image: p.image, name: p.name }],
            ].map(([source, label, person]) => (
              <button
                key={source}
                className={showing === source ? "active" : ""}
                onClick={() =>
                  perform(
                    "choosePhoto",
                    { userId: r.userId, source },
                    `The roll now shows the ${label.toLowerCase()}.`,
                  )
                }
              >
                <Portrait person={person} />
                <span>
                  {label}
                  {showing === source ? " · showing" : ""}
                </span>
              </button>
            ))}
          </div>
        )}
        <div>
          <span className="reg-eyebrow">{(p.title || p.role).toUpperCase()}</span>
          <h2>{p.name}</h2>
          <p className="reg-record-country">
            {placeOf(p)}
          </p>
          {p.denomination && (
            <p className="reg-record-denomination">
              <DenominationLogo person={p} catalog={catalogOf(state)} />
              <span>{caps(p.denomination)}</span>
            </p>
          )}
          {normalName(orgLabel(p.organization)) !== normalName(p.denomination || "") && normalName(p.organization) !== normalName(p.denomination || "") && (
            <p className="reg-record-line">{orgLabel(p.organization)}</p>
          )}
          <span className={`reg-badge ${p.updated ? "verified" : "unclaimed"}`}>
            {statusWords(p)}
          </span>
        </div>
      </div>
      <dl className="reg-details">
        {[
          // Everything the roster holds on this person.
          ["Record", p.id],
          ["Title", p.title || "—"],
          ["Organization", p.organization || "—"],
          ["Denomination", caps(p.denomination) || "—"],
          ["Branch", p.branch || "—"],
          ["City", p.city || "—"],
          ["Country", p.country || "—"],
          ["Email", p.email || "—"],
          ["Phone", p.phone || "—"],
          ["Photo on file", p.image || p.photo ? "Yes" : "No"],
          ...(changed("email")
            ? [["Previous email on record", p.recorded.email]]
            : []),
          ...(changed("phone")
            ? [["Previous phone on record", p.recorded.phone]]
            : []),
          ...(p.role === "pastor" ? [["Bishop", p.bishop || "Not recorded"], ["Confirmed", p.confirmedAt ? `${gmtDateTime(p.confirmedAt)} · ${p.confirmedHow}` : "Not yet"]] : []),
          ...(p.updatedAt
            ? [["Updated", new Date(p.updatedAt).toLocaleString()]]
            : []),
          ...(p.registration
            ? [
                ["Registration", statusLabel[p.registration.status]],
                ["Payment", statusLabel[p.registration.payment]],
                // Then every field they typed on the form this year.
                ...Object.entries(p.registration.data || {})
                  .filter(
                    ([k, v]) =>
                      v !== "" && v != null && typeof v !== "object" &&
                      !["photo", "photoConfirmed", "referenceId", "bishopId", "firstName", "lastName", "role"].includes(k),
                  )
                  .map(([k, v]) => [
                    `Submitted ${fieldLabel[k] || k}`,
                    typeof v === "boolean" ? (v ? "Yes" : "No") : String(v),
                  ]),
              ]
            : []),
        ].map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {p.role === "bishop" && (
        <PastorsUnder bishop={p} extra={under} onOpen={onOpen} dots from={state ? overlayReferences(publicRosterFrom(state, people), state) : undefined} />
      )}
      {perform && state && (p.registration
        ? <OfficeEditor registration={p.registration} state={state} perform={perform} actor={actor} />
        : <ReferenceEditor person={p} state={state} perform={perform} actor={actor} />)}
      {perform && state && <PhotoReviewControls person={p} state={state} perform={perform} />}
      {perform && state && actor?.office && p.role === "bishop" && <MovePastors person={p} state={state} perform={perform} />}
      {actor?.office && api.viewLogAvailable && <WhoLooked person={p.id} />}
    </>
  );
}
// ---- Office editing ----------------------------------------------------
// Every detail of a registration is editable by the office; each save is one
// `officeEdit` action and lands in History with what changed.
function OfficeEditor({ registration: r, state, perform, actor }) {
  const [open, setOpen] = useState(false),
    [form, setForm] = useState(null),
    [note, setNote] = useState(""),
    [confirmDelete, setConfirmDelete] = useState(false),
    [busyPhoto, setBusyPhoto] = useState(false);
  const catalog = state.catalog || catalogOf(state);
  const d = r.data;
  const initial = useRef(null);
  const begin = () => { initial.current = { firstName: d.firstName || "", lastName: d.lastName || "", title: d.title || "", gender: d.gender || "", organization: d.organization || "", denomination: d.denomination || "", phone: d.phone || "", dob: d.dob || "", country: d.country || "", city: d.city || "", church: d.church || "", yearAppointed: d.yearAppointed || "", yearOrdained: d.yearOrdained || "", yearConsecrated: d.yearConsecrated || "", email: d.email || "", bishopId: d.bishopId || "", bishopFirstName: d.bishopFirstName || "", bishopLastName: d.bishopLastName || "", role: d.role }; setForm(initial.current); setOpen(true); };
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v, ...(k === "organization" ? { denomination: "" } : {}) }));
  const save = () => perform("officeEdit", { userId: r.userId, data: changedFields(initial.current, form) }, "Details updated.").then((ok) => ok && setOpen(false));
  const statuses = d.role === "bishop" ? ["confirmed", "pending", "denied"] : ["confirmed", "unclaimed", "removed"];
  const roster = overlayReferences(rosterFrom(state, people), state);
  const bishops = [...new Map([...roster.filter((p) => p.role === "bishop"), ...(state.bishops || [])].map((p) => [p.id, p])).values()];
  return (
    <section className="reg-office-editor">
      <h3>Office tools</h3>
      <div className="reg-office-actions">
        <button type="button" className="reg-secondary" onClick={() => (open ? setOpen(false) : begin())}>{open ? "Close editor" : "Edit details"}</button>
        <label className={`reg-secondary reg-file-button ${busyPhoto ? "busy" : ""}`}>
          {busyPhoto ? "Uploading…" : "Replace photo"}
          <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busyPhoto} onChange={(e) => {
            const file = e.target.files?.[0]; e.target.value = "";
            if (!file) return;
            setBusyPhoto(true);
            api.upload(actor, file, "portrait").then((key) => perform("officeEdit", { userId: r.userId, data: { photo: key } }, "Photo replaced.")).finally(() => setBusyPhoto(false));
          }} />
        </label>
        {!state.chair && <button type="button" className="reg-secondary" onClick={() => perform("setVisibility", { userId: r.userId, hidden: !r.hidden }, r.hidden ? "Shown on the public roll again." : "Hidden from the public roll.")}>
          {r.hidden ? "Show on public roll" : "Hide from public roll"}
        </button>}
        {r.payment === "verified" ? (
          r.paymentMethod !== "paystack" && <button type="button" className="reg-secondary" onClick={() => perform("markPaid", { userId: r.userId, paid: false }, "Marked unpaid.")}>Mark unpaid</button>
        ) : (
          <button type="button" className="reg-secondary" onClick={() => perform("markPaid", { userId: r.userId, paid: true, note: note || "Received by the office" }, r.status === "draft" ? "Marked as paid. Their sign-up is finished if nothing is missing." : "Marked as paid.")}>Mark paid (other means)</button>
        )}
        {/* Office, 8 Dec: paid but never pressed the final Submit. */}
        {r.status !== "draft" && r.missingAtFinish && <p className="reg-side-note">Finished for them after payment. Still missing: <b>{r.missingAtFinish}</b> They were emailed to fill it in; you can also use Edit details.</p>}
        {r.status === "draft" && r.payment === "verified" && <button type="button" className="reg-primary" onClick={() => { if (confirm(`Finish ${d.name}'s sign-up for them? It is submitted exactly as if they had pressed Submit themselves.`)) perform("officeSubmit", { userId: r.userId }, `${d.name}'s sign-up is finished.`); }}>Finish sign-up for them</button>}
      </div>
      <div className="reg-office-actions">
        <label className="reg-inline">Status
{r.status === "draft" ? <b>Sign-up not finished (not submitted yet)</b> :           <select value={r.status} onChange={(e) => perform("setStatus", { userId: r.userId, status: e.target.value }, `Status set to ${statusLabel[e.target.value] || e.target.value}.`)}>
            {statuses.map((x) => <option key={x} value={x}>{statusLabel[x] || x}</option>)}
          </select>}
        </label>
        {r.payment !== "verified" && <input className="reg-inline-input" placeholder="Payment note (e.g. cash, 12 Oct)" value={note} onChange={(e) => setNote(e.target.value)} />}
        {state.chair ? null : !confirmDelete ? (
          <button type="button" className="reg-text danger" onClick={() => setConfirmDelete(true)}>Delete this registration</button>
        ) : (
          <span className="reg-confirm-inline">Delete {d.name}’s {r.year} registration? Their account stays.
            <button type="button" className="reg-secondary danger" onClick={() => perform("deleteRegistration", { userId: r.userId }, "Registration deleted.")}>Yes, delete</button>
            <button type="button" className="reg-text" onClick={() => setConfirmDelete(false)}>Keep</button>
          </span>
        )}
      </div>
      {open && form && (
        <div className="reg-fields reg-office-form">
          <Field label="Ministerial category"><select disabled={Boolean(state.chair)} value={form.role} onChange={(e) => set("role", e.target.value)}><option value="bishop">Bishop</option><option value="pastor">Pastor</option></select></Field>
          {form.role === "pastor" && <Field label="Title"><select value={titleFor(form)} onChange={(e) => set("title", e.target.value)}>{PASTOR_TITLES.filter((t) => t !== "Lady Rev." || form.gender === "female").map((t) => <option key={t}>{t}</option>)}</select></Field>}
          <Field label="Organization"><select value={form.organization} onChange={(e) => set("organization", e.target.value)}><option value="">Select</option>{catalog.organizations.map((o) => <option key={o} value={o}>{orgLabel(o)}</option>)}</select></Field>
          <Field label="First name"><input readOnly={Boolean(state.chair)} title={state.chair ? "Only the office can change a name" : undefined} value={form.firstName} onChange={(e) => set("firstName", e.target.value)} /></Field>
          <Field label="Last name"><input readOnly={Boolean(state.chair)} title={state.chair ? "Only the office can change a name" : undefined} value={form.lastName} onChange={(e) => set("lastName", e.target.value)} /></Field>
          <Field label="Gender"><select value={form.gender} onChange={(e) => set("gender", e.target.value)}><option value="">Select</option><option value="male">Male</option><option value="female">Female</option></select></Field>
          <Field label="Email address"><input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} /></Field>
          <Field label="WhatsApp number"><input value={form.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
          <Field label="Date of birth"><input type="date" value={form.dob} onInput={(e) => set("dob", e.target.value)} onChange={(e) => set("dob", e.target.value)} /></Field>
          {(catalog.denominations[form.organization] || []).length > 0 && (
            <Field label="Denomination"><select value={form.denomination} onChange={(e) => set("denomination", e.target.value)}><option value="">Select</option>{catalog.denominations[form.organization].map((x) => <option key={x} value={x}>{caps(x)}</option>)}</select></Field>
          )}
          <Field label="Country"><TextChoice value={form.country} options={[...new Set(roster.map((x) => x.country).filter(Boolean))].sort()} onChange={(v) => set("country", v)} /></Field>
          <Field label="City"><input value={form.city} onChange={(e) => set("city", e.target.value)} /></Field>
          <Field label="Church / branch"><input value={form.church} onChange={(e) => set("church", e.target.value)} /></Field>
          {/* The years, as for a listed record (22 Nov). */}
          <Field label="Year appointed"><input inputMode="numeric" value={form.yearAppointed} onChange={(e) => set("yearAppointed", e.target.value)} /></Field>
          {needsOrdained(form) && <Field label="Year ordained"><input inputMode="numeric" value={form.yearOrdained} onChange={(e) => set("yearOrdained", e.target.value)} /></Field>}
          {form.role === "bishop" && <Field label="Year consecrated"><input inputMode="numeric" value={form.yearConsecrated} onChange={(e) => set("yearConsecrated", e.target.value)} /></Field>}
          {form.role === "pastor" && (
            <>
              <Field label="Bishop"><Choice value={form.bishopId} options={bishops.map((b) => b.id)} labelOf={(id) => bishops.find((b) => b.id === id)?.name || id} onChange={(v) => set("bishopId", v)} blank="None" /></Field>
              <Field label="Bishop first name"><input value={form.bishopFirstName} onChange={(e) => set("bishopFirstName", e.target.value)} /></Field>
              <Field label="Bishop surname"><input value={form.bishopLastName} onChange={(e) => set("bishopLastName", e.target.value)} /></Field>
            </>
          )}
          <div className="reg-form-actions wide">
            <button type="button" className="reg-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="button" className="reg-primary" onClick={save}>Save changes</button>
          </div>
        </div>
      )}
    </section>
  );
}
// Corrections to a record from the original data: fields, hide/show, delete/restore.
// A select that always offers the record's current value, even when it is
// not in the list, so opening the editor never silently changes a field.
function Choice({ value, options, onChange, labelOf = (v) => v, blank = "", ...rest }) {
  const all = value && !options.includes(value) ? [value, ...options] : options;
  return (
    <select {...rest} value={value} onChange={(e) => onChange(e.target.value)}>
      {blank !== null && <option value="">{blank}</option>}
      {all.map((o) => <option key={o} value={o}>{labelOf(o)}</option>)}
    </select>
  );
}
// Offer known spellings while allowing the office to correct a country not yet on the roll.
function TextChoice({ value, options, onChange, ...rest }) {
  const listId = useId();
  return <><input {...rest} value={value} list={listId} onChange={(e) => onChange(e.target.value)} /><datalist id={listId}>{options.map((option) => <option key={option} value={option} />)}</datalist></>;
}
const TITLES = ["Bishop", "Archbishop", "Pastor", "Rev.", "Lady Rev.", "Reverend", "Dr", "Mother", "Episcopal Sister", "Lady Pastor", "Lay President"];
function ReferenceEditor({ person: p, state, perform, actor }) {
  const [open, setOpen] = useState(false),
    [form, setForm] = useState(null);
  const hidden = (state.hidden || []).includes(p.id), deleted = Boolean((state.overrides || {})[p.id]?.deleted);
  const initial = useRef(null);
  const begin = () => { initial.current = { ...Object.fromEntries(REFERENCE_FIELDS.filter((f) => f !== "photo").map((f) => [f, p[f] || ""])), orderGroup: p.orderGroup || "" }; setForm(initial.current); setOpen(true); };
  const set = (f) => (v) => setForm((x) => ({ ...x, [f]: v, ...(f === "organization" ? { denomination: "" } : {}) }));
  const [busyPhoto, setBusyPhoto] = useState(false), [photoProblem, setPhotoProblem] = useState("");
  // Choices: the office's organizations and denominations, plus whatever the
  // original data already uses, so old spellings stay selectable.
  const catalog = state.catalog || catalogOf(state);
  const roster = overlayReferences(rosterFrom(state, people), state);
  const unique = (list) => [...new Set(list.filter(Boolean))].sort();
  const denominations = form && unique([...(catalog.denominations[form.organization] || []), ...roster.filter((x) => x.organization === form.organization).map((x) => x.denomination)]);
  const countries = unique(roster.map((x) => x.country));
  const bishops = unique([...roster.filter((x) => x.role === "bishop" && !x.deleted).map((x) => x.name), ...(state.bishops || []).map((b) => b.name)]); // new bishops too (22 Nov)
  return (
    <section className="reg-office-editor">
      <h3>Office tools · original record</h3>
      <div className="reg-office-actions">
        <button type="button" className="reg-secondary" onClick={() => (open ? setOpen(false) : begin())}>{open ? "Close editor" : "Edit record"}</button>
        <label className={`reg-secondary reg-file-button ${busyPhoto ? "busy" : ""}`}>
          {busyPhoto ? "Uploading…" : p.photo || p.image ? "Replace photo" : "Add photo"}
          <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busyPhoto} onChange={(e) => {
            const file = e.target.files?.[0]; e.target.value = ""; if (!file) return; setBusyPhoto(true);
            setPhotoProblem("");
            api.upload(actor, file, "portrait").then((key) => perform("editReference", { referenceId: p.id, fields: { photo: key } }, "Photo updated.")).catch((err) => setPhotoProblem(err.message || "The photo could not be uploaded.")).finally(() => setBusyPhoto(false));
          }} />
        </label>
        {photoProblem && <small className="reg-error-text" role="alert">{photoProblem}</small>}
        {!state.chair && <button type="button" className="reg-secondary" onClick={() => perform("hideReference", { referenceId: p.id, hidden: !hidden }, hidden ? "Shown on the public roll again." : "Hidden from the public roll.")}>{hidden ? "Show on public roll" : "Hide from public roll"}</button>}
        {!state.chair && <button type="button" className={`reg-secondary ${deleted ? "" : "danger"}`} onClick={() => perform("deleteReference", { referenceId: p.id, deleted: !deleted }, deleted ? "Record restored." : "Record deleted from the directory.")}>{deleted ? "Restore record" : "Delete record"}</button>}
      </div>
      {open && form && (
        <div className="reg-fields reg-office-form">
          <Field label="Full name"><input readOnly={Boolean(state.chair)} title={state.chair ? "Only the office can change a name" : undefined} value={form.name} onChange={(e) => set("name")(e.target.value)} /></Field>
          {!state.chair && <Field label="Ministerial category"><Choice value={form.role} options={["bishop", "pastor"]} labelOf={(value) => value === "bishop" ? "Bishop" : "Pastor"} onChange={set("role")} blank={null} /></Field>}
          <Field label="Title"><Choice value={form.title} options={TITLES} onChange={set("title")} blank={null} /></Field>
          <Field label="Gender"><Choice value={form.gender} options={["male", "female"]} labelOf={(value) => value === "male" ? "Male" : "Female"} onChange={set("gender")} blank="Not recorded" /></Field>
          <Field label="Date of birth"><input type="date" value={form.dob} onInput={(e) => set("dob")(e.target.value)} onChange={(e) => set("dob")(e.target.value)} /></Field>
          <Field label="Email address"><input type="email" value={form.email} onChange={(e) => set("email")(e.target.value)} /></Field>
          <Field label="WhatsApp number"><input value={form.phone} onChange={(e) => set("phone")(e.target.value)} /></Field>
          <Field label="Organization"><Choice value={form.organization} options={catalog.organizations} onChange={set("organization")} labelOf={orgLabel} blank="Choose…" /></Field>
          <Field label="Denomination"><Choice value={form.denomination} options={denominations} onChange={set("denomination")} blank="None" /></Field>
          <Field label="Group"><Choice value={form.group} options={Object.keys(catalog.groups || {}).filter((g) => !form.organization || catalog.groups[g].organization === form.organization)} onChange={set("group")} blank="By denomination" /></Field>
          <Field label="City"><input value={form.city} onChange={(e) => set("city")(e.target.value)} /></Field>
          <Field label="Country"><TextChoice value={form.country} options={countries} onChange={set("country")} /></Field>
          {form.role !== "bishop" && (
            <Field label="Bishop"><Choice value={form.bishop} options={bishops} onChange={set("bishop")} blank="None listed" /></Field>
          )}
          {/* Office, 19 Dec: a lay president is not on the Order pages; his group says where he and his pastors count. */}
          {form.title === "Lay President" && (
            <Field label="Group (lay president)"><Choice value={form.orderGroup} options={orderGroupOptions(state.pageStructure || ORDER_STRUCTURE).filter((s) => !/council|para-church/i.test(s.name)).flatMap((s) => s.options.map((o) => o.name))} onChange={set("orderGroup")} blank="None" /></Field>
          )}
          <Field label="Branch"><input value={form.branch} onChange={(e) => set("branch")(e.target.value)} /></Field>
          <Field label="Year appointed"><input inputMode="numeric" value={form.yearAppointed} onChange={(e) => set("yearAppointed")(e.target.value)} /></Field>
          <Field label="Year ordained"><input inputMode="numeric" value={form.yearOrdained} onChange={(e) => set("yearOrdained")(e.target.value)} /></Field>
          <Field label="Year consecrated"><input inputMode="numeric" value={form.yearConsecrated} onChange={(e) => set("yearConsecrated")(e.target.value)} /></Field>
          <div className="reg-form-actions wide">
            <button type="button" className="reg-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="button" className="reg-primary" onClick={() => perform("editReference", { referenceId: p.id, fields: changedFields(initial.current, form) }, "Record updated.").then((ok) => ok && setOpen(false))}>Save changes</button>
          </div>
        </div>
      )}
    </section>
  );
}
// A person added by the office: straight onto this year's roll, or into the original data.
function AddPersonForm({ state, mode, perform, onDone, actor }) {
  const catalog = state.catalog || catalogOf(state);
  const [f, setF] = useState({ role: "pastor", firstName: "", lastName: "", gender: "", organization: catalog.organizations[0] || "", denomination: "", city: "", country: "", phone: "", email: "", dob: "", bishopId: "", bishop: "", title: "" });
  const [file, setFile] = useState(null), [preview, setPreview] = useState(""), [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  const set = (k, v) => setF((x) => ({ ...x, [k]: v, ...(k === "organization" ? { denomination: "" } : {}) }));
  const roster = overlayReferences(rosterFrom(state, people), state);
  const unique = (list) => [...new Set(list.filter(Boolean))].sort();
  const countries = unique(roster.map((x) => x.country));
  const bishopNames = unique([...roster.filter((x) => x.role === "bishop").map((x) => x.name), ...(state.bishops || []).map((b) => b.name)]); // new bishops too (22 Nov)
  const choose = (e) => {
    const next = e.target.files?.[0]; e.target.value = "";
    if (!next) return;
    if (preview) URL.revokeObjectURL(preview);
    setFile(next); setPreview(URL.createObjectURL(next)); setProblem("");
  };
  const submit = async () => {
    setBusy(true); setProblem("");
    try {
      const photo = file ? await api.upload(actor, file, "portrait") : "";
      const ok = mode === "registered"
        ? await perform("addPerson", { data: { ...f, photo } }, "Added to the roll.")
        : await perform("addReference", { fields: { role: f.role, name: `${f.firstName} ${f.lastName}`.trim(), title: f.title, organization: f.organization, denomination: f.denomination, city: f.city, country: f.country, bishop: f.bishop, photo } }, "Added to the original data.");
      if (ok) onDone();
    } catch (err) { setProblem(err.message || "The photo could not be uploaded."); } finally { setBusy(false); }
  };
  return (
    <div className="reg-fields reg-office-form">
      <Field label="Ministerial category"><select value={f.role} onChange={(e) => set("role", e.target.value)}><option value="bishop">Bishop</option><option value="pastor">Pastor</option></select></Field>
      <Field label="Organization"><select value={f.organization} onChange={(e) => set("organization", e.target.value)}>{catalog.organizations.map((o) => <option key={o} value={o}>{orgLabel(o)}</option>)}</select></Field>
      <Field label="First name"><input value={f.firstName} onChange={(e) => set("firstName", e.target.value)} /></Field>
      <Field label="Last name"><input value={f.lastName} onChange={(e) => set("lastName", e.target.value)} /></Field>
      {mode === "registered" && <Field label="Gender"><select value={f.gender} onChange={(e) => set("gender", e.target.value)}><option value="">Select</option><option value="male">Male</option><option value="female">Female</option></select></Field>}
      {(catalog.denominations[f.organization] || []).length > 0 && (
        <Field label="Denomination"><select value={f.denomination} onChange={(e) => set("denomination", e.target.value)}><option value="">Select</option>{catalog.denominations[f.organization].map((x) => <option key={x} value={x}>{caps(x)}</option>)}</select></Field>
      )}
      <Field label="Country"><Choice value={f.country} options={countries} onChange={(v) => set("country", v)} blank="Choose…" /></Field>
      <Field label="City"><input value={f.city} onChange={(e) => set("city", e.target.value)} /></Field>
      {mode === "registered" ? (
        <>
          <Field label="Email (optional)"><input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} /></Field>
          <Field label="WhatsApp number (optional)"><input value={f.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
          <Field label="Date of birth (optional)"><input type="date" value={f.dob} onChange={(e) => set("dob", e.target.value)} /></Field>
          {f.role === "pastor" && <Field label="Bishop (optional)"><select value={f.bishopId} onChange={(e) => set("bishopId", e.target.value)}><option value="">None</option>{(state.bishops || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>}
        </>
      ) : (
        <>
          <Field label="Title"><Choice value={f.title || (f.role === "bishop" ? "Bishop" : "Pastor")} options={TITLES} onChange={(v) => set("title", v)} blank={null} /></Field>
          {f.role === "pastor" && <Field label="Bishop (optional)"><Choice value={f.bishop} options={bishopNames} onChange={(v) => set("bishop", v)} blank="None listed" /></Field>}
        </>
      )}
      <div className="reg-field wide reg-add-photo">
        <label>Photo</label>
        <div className="reg-add-photo-row">
          {preview ? <img src={preview} alt="" className="reg-add-photo-preview" /> : <div className="reg-placeholder reg-add-photo-preview">◯</div>}
          <label className="reg-secondary reg-file-button">
            {file ? "Choose a different photo" : "Choose a photo"}
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={choose} />
          </label>
          {file && <button type="button" className="reg-text" onClick={() => { URL.revokeObjectURL(preview); setFile(null); setPreview(""); }}>Remove</button>}
        </div>
        <small>JPG, PNG or WebP, under 5 MB. Optional; a placeholder shows until a photo is added.</small>
      </div>
      {problem && <p className="reg-field wide reg-error-text" role="alert">{problem}</p>}
      <div className="reg-form-actions wide">
        <button type="button" className="reg-secondary" onClick={onDone} disabled={busy}>Cancel</button>
        <button type="button" className="reg-primary" onClick={submit} disabled={busy}>{busy ? "Adding…" : "Add"}</button>
      </div>
    </div>
  );
}
// A list row's name, date of birth and (office) owning bishop.
function RosterRowEditor({ row, state, office, perform, onDone }) {
  const [name, setName] = useState(row.name), [dob, setDob] = useState(row.dob || ""), [bishopId, setBishopId] = useState("");
  const owner = (state.bishops || []).find((b) => b.accountId === row.bishopId);
  return (
    <div className="reg-fields reg-office-form">
      <Field label="Full name"><input value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Date of birth"><input type="date" value={dob} onChange={(e) => setDob(e.target.value)} /></Field>
      {office && (
        <Field label="Move to another bishop" hint={owner ? `Currently under ${owner.name}.` : undefined}>
          <select value={bishopId} onChange={(e) => setBishopId(e.target.value)}><option value="">Keep current bishop</option>{(state.bishops || []).filter((b) => b.accountId !== row.bishopId).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
        </Field>
      )}
      <div className="reg-form-actions wide">
        <button type="button" className="reg-secondary" onClick={onDone}>Cancel</button>
        <button type="button" className="reg-primary" onClick={async () => {
          const ok = await perform("editRoster", { id: row.id, name, dob }, "List entry updated.");
          if (ok && bishopId) await perform("moveRoster", { id: row.id, bishopId }, "Pastor moved to the other bishop’s list.");
          if (ok) onDone();
        }}>Save</button>
      </div>
    </div>
  );
}
// Members search the published roster: portrait, name, title, country,
// denomination, branch and who oversees whom. Contact details and dates of
// birth are removed before the roster reaches the browser.
// Pastors under no bishop (not on any bishop's submitted list) stay off the roll until a bishop names them; the office sees them under Review → Unclaimed.
// Pastors whose record names this bishop as overseer (typo-tolerant). A bishop
// nobody named has no pastors listed; a pastor who named nobody sits under no one.
const bishopPastors = (bishop, from) => ({
  list: pastorsOf(bishop, from),
  heading: "Pastors under their oversight",
});
function PastorsUnder({ bishop, extra = [], onOpen, dots = false, from }) {
  const [limit, setLimit] = useState(24);
  const roster = useContext(RosterContext);
  const flow = useContext(OrganizationSiteContext) === "flow";
  const named = bishopPastors(bishop, from || roster.filter(p => !p.unclaimed));
  const seen = new Set(extra.map((q) => q.id));
  const list = [...extra, ...named.list.filter((q) => !seen.has(q.id))].sort(byRank);
  if (!list.length) return <section className="reg-record-group"><h3>{flow ? "No pastors listed" : "No pastors under their oversight"}</h3></section>;
  return (
    <section className="reg-record-group">
      <h3>{flow ? "Pastors" : <>{named.heading} · {list.length.toLocaleString()}</>}</h3>
      <div className="reg-thumb-grid">
        {list.slice(0, limit).map((q) => q.standing === false ? (
          <button key={q.id} type="button" className="reg-thumb-dark" onClick={() => onOpen?.(q)} disabled={!onOpen} aria-label="Pastor · not yet approved"><Portrait person={q} /></button>
        ) : (
          <button key={q.id} onClick={() => onOpen?.(q)} disabled={!onOpen}>
            <Portrait person={q} />
            <span className="reg-thumb-name">
              <b>{q.name}</b>
              {dots && <Dot person={q} />}
            </span>
            <small>{[q.branch && normalName(q.branch) !== normalName(q.city || "") ? q.branch : "", placeOf(q)].filter(Boolean).join(" · ")}</small>
          </button>
        ))}
      </div>
      {list.length > limit && (
        <button
          className="reg-secondary full"
          onClick={() => setLimit((n) => n + 24)}
        >
          Show more · {(list.length - limit).toLocaleString()} remaining
        </button>
      )}
    </section>
  );
}
function PublicRecord({ person: p, onOpen, from, pastors = true, catalog = null, count = 0, oversight = false }) {
  const site = useContext(OrganizationSiteContext);
  const showOversight = site !== "flow" || oversight;
  return (
    <>
      <div className="reg-record-hero">
        <Portrait person={p} className="reg-record-photo" full />
        <div>
          <span className="reg-eyebrow">{(p.title || p.role).toUpperCase()}</span>
          <h2>{p.name}</h2>
          <p className="reg-record-country">
            {placeOf(p)}
          </p>
          {p.standing !== undefined && (
            <p className={`reg-record-line reg-standing ${p.standing ? "good" : "pending"}`}>{p.standing ? "In Good Standing" : "Standing not yet confirmed"}</p>
          )}
          {site !== "flow" && p.role === "bishop" && count > 0 && <p className="reg-record-line"><span className="reg-count-pill">{overseeing(count)}</span></p>}
          {p.denomination && (
            <p className="reg-record-denomination">
              <DenominationLogo person={p} catalog={catalog || catalogOf(null)} />
              <span>{caps(p.denomination)}</span>
            </p>
          )}
          {p.role === "pastor" && p.branch && (
            <p className="reg-record-line">Branch · {p.branch}</p>
          )}
          {(p.yearAppointed || p.yearOrdained || (p.role === "bishop" && p.yearConsecrated)) && (
            <p className="reg-record-line reg-record-years">
              {[p.yearAppointed && `Appointed ${p.yearAppointed}`, p.yearOrdained && `Ordained ${p.yearOrdained}`, p.role === "bishop" && p.yearConsecrated && `Consecrated ${p.yearConsecrated}`].filter(Boolean).join(" · ")}
            </p>
          )}
          {showOversight && p.role === "pastor" && (
            <p className="reg-record-line">
              Bishop · {p.bishop || "Not recorded"}
            </p>
          )}
        </div>
      </div>
      {showOversight && pastors && p.role === "bishop" && p.pastors ? (
        <section className="reg-record-group">
          <h3>{site === "flow" ? (p.pastors.length ? "Pastors" : "No pastors listed") : (p.pastors.length ? "Pastors under their oversight" : "No pastors under their oversight")}</h3>
          {p.pastors.length > 0 && (
            <div className="reg-thumb-grid">
              {p.pastors.map((q) => q.standing === false || (!q.registered && !q.photo) ? (
                <button key={q.id} type="button" className="reg-thumb-dark" onClick={() => onOpen?.({ ...q, standing: false })} disabled={!onOpen} aria-label="Pastor · not yet approved"><Portrait person={{ ...q, standing: false }} /></button>
              ) : (
                <button key={q.id} disabled>
                  <Portrait person={q} />
                  <span className="reg-thumb-name"><b>{q.name}</b></span>
                  <small>{q.registered ? placeOf(q) || "Registered" : "Not yet registered"}</small>
                </button>
              ))}
            </div>
          )}
        </section>
      ) : showOversight && pastors && p.role === "bishop" ? (
        <PastorsUnder bishop={p} onOpen={onOpen} from={from} />
      ) : null}
    </>
  );
}
// Organization directories open directly to the Pastors view; the
// central directory keeps its two doors. Both use the current live roster.
function PublicDirectory({ data, embedded = false, role: fixedRole = null }) {
  const fallback = useContext(RosterContext);
  const site = useContext(OrganizationSiteContext);
  const church = useContext(ChurchContext);
  // Built once per data load, not per render: the people, then the bishop → pastor index (the
  // expensive matching), then the lit/dark flags which are the only part the face switch changes.
  const people = useMemo(() => (data.source === "roll" ? data.roll : overlayReferences(publicRosterFrom(data, fallback), data)), [data.referencePeople, fallback, data.source, data.roll, data.catalog, data.year, data.hidden, data.overrides, data.extraReferences]);
  // New sign-ups (not on our list) are part of the roll, so they join their bishop's group too (22 Nov).
  const base = useMemo(() => {
    if (data.source === "roll") return people;
    if (data.photos === "confirmed") return withStanding(people, data.roll || []);
    // Every photo shown: the new sign-ups on the roll still join the list (22 Nov).
    const ids = new Set(people.map((p) => p.id));
    return [...people, ...(data.roll || []).filter((r) => !r.referenceId || !ids.has(r.referenceId)).map((r) => ({ ...r, standing: true }))];
  }, [people, data.source, data.photos, data.roll]);
  const index = useMemo(() => new Map([...pastorsByBishop(peopleForSite(base, site).filter(p => inChurch(church, p)))].map(([id, qs]) => [id, qs.map((q) => q.id)])), [base, site, church]);
  const list = useMemo(() => {
    return withOrderGroups(peopleForSite(base, site).filter(p => inChurch(church, p)).map((p) => ({ ...p, denomination: caps(p.denomination), ...(data.catalog ? { denominationListed: denominationListed(data.catalog, p) } : {}) })), data.pageStructure || ORDER_STRUCTURE, data.orderChoices || {});
  }, [base, data.catalog, data.pageStructure, data.orderChoices, site, church]);
  const [role, setRole] = useState(fixedRole || (site && !embedded ? "pastor" : null)),
    [q, setQ] = useState("");
  const legend = data.photos === "confirmed" && (
    <p className="reg-roll-legend">A photograph appears once a bishop or pastor is in good standing.</p>
  );
  if (!role)
    return (
      <section className={`reg-doors ${embedded ? "embedded" : ""} ${q ? "searching" : ""}`}>
        {!embedded && <h1 className="reg-doors-title">Roll of Good Standing</h1>}
        <input
          type="search"
          className="reg-doors-search"
          aria-label="Search people"
          placeholder="Search by name, city or denomination"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {q ? (
          <SearchResults list={list} q={q} onPick={(r) => { setRole(r); }} />
        ) : (
        <div className="reg-doors-grid">
          {[
            ["bishop", "Bishops"],
            ["pastor", "Pastors"],
          ].map(([value, label]) => (
            <button key={value} className="reg-door" onClick={() => setRole(value)}>
              <span>{label}</span>
              <small className="reg-door-hint">Click here to see all {label.toLowerCase()} in good standing</small>
            </button>
          ))}
        </div>
        )}
        {!embedded && !q && <GoodStandingNotice />}
      </section>
    );
  return (
    <section className={embedded ? "" : "reg-public-list"}>
      {!embedded && <h1 className="reg-doors-title">Roll of Good Standing</h1>}
      {!embedded && legend}
      <div className="reg-member-roll">
        <MemberDirectory role={role || "bishop"} setRole={setRole} roll={list} index={index} initialQuery={q} switcher={!fixedRole} counts={embedded} circles={!embedded} />
      </div>
    </section>
  );
}
// Results for the single search box on the doors page: names first.
function SearchResults({ list, q }) {
  const [selectedId, setSelectedId] = useState(null);
  const selected = list.find(p => p.id === selectedId) || null;
  const setSelected = p => setSelectedId(p?.id || null);
  const trail = useTrail(selected, setSelected);
  const words = normalName(q);
  const matchesName = p => words.split(/\s+/).every(word => normalName(p.name).includes(word));
  const byName = list.filter(matchesName);
  const elsewhere = list.filter(
    (p) => !matchesName(p) && normalName(`${p.city} ${p.country} ${p.denomination} ${p.group || ""}`).includes(words),
  );
  const shown = [...byName, ...elsewhere].slice(0, 60);
  return (
    <div className="reg-search-results">
      <p className="reg-small">
        {byName.length.toLocaleString()} name{byName.length === 1 ? "" : "s"}
        {elsewhere.length ? ` · ${elsewhere.length.toLocaleString()} by place or denomination` : ""}
      </p>
      {shown.length ? (
        <PeopleGrid list={shown} limit={60} onMore={() => {}} onOpen={trail.open} dots={false} />
      ) : (
        <Empty title="No one matches">Try another spelling.</Empty>
      )}
      {selected && (
        <Dialog title={selected.name} onClose={trail.close} onBack={trail.back} backLabel={trail.backLabel} {...stepper(shown, selected, trail.step)}>
          <PublicRecord person={selected} onOpen={trail.open} from={list} />
        </Dialog>
      )}
    </div>
  );
}
// Bishops are pastors too, so the pastors' list carries everyone; the bishops' list only bishops.
const inRole = (p, role) => (role === "lay" ? isLay(p) : role === "pastor" || (p.role === role && !isLay(p))); // the Bishops view is bishops only; lay presidents lead the Pastors view
const countRole = (list, role) => list.filter((p) => (role === "lay" ? isLay(p) : role === "pastor" ? p.role === "pastor" || isLay(p) : p.role === role && !isLay(p))).length; // lay presidents count among the pastors, never among the bishops (Joshua, 13 Oct)
// The pastors shown under a bishop: the list they uploaded this year (lit once registered with a photo), then pastors whose record names them.
// Each line of the bishop's list is the pastor's own card when we have it (19 Nov),
// with our photo and their good standing, so nobody shows dark or twice.
const pastorsUnder = (b, byBishop, byId = null) => {
  const uploaded = (b.pastors || []).map((q) => byId?.get(q.referenceId) || byId?.get(q.accountId) || ({ id: q.id, role: "pastor", name: q.name, photo: q.photo || "", image: q.image || "", city: q.city || "", country: q.country || "", standing: Boolean(q.registered && (q.photo || q.image)), bishop: b.name }));
  return [...uploaded, ...(byBishop.get(b.id) || []).filter((q) => !uploaded.some((u) => u.id === q.id || namesAlike(u.name, q.name)))];
};
const overseeing = (n) => (n ? <>Overseeing <b>{n}</b> pastor{n === 1 ? "" : "s"}</> : "");
// Split-site homepages show two plain lines beneath the directory link. The
// central directory retains its existing notice.
function GoodStandingNotice({ compact = false }) {
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  const one = "bishop or pastor", many = "bishops and pastors";
  return (
    <section className={`reg-standing-notice ${compact ? "compact" : ""} ${open ? "open" : ""}`} aria-label="Roll of Good Standing">
      {compact ? <div className="reg-standing-intro">
        <h2>What It Means To Be In Good Standing</h2>
        <button type="button" className="reg-standing-arrow" aria-label={open ? "Collapse good standing explanation" : "Expand good standing explanation"} aria-expanded={open} aria-controls={detailsId} onClick={() => setOpen(!open)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </button>
      </div> : <><h2>Roll of Good Standing</h2><h3>What It Means To Be In Good Standing</h3></>}
      <div id={detailsId}>
      <p className="reg-standing-preview">A Bishop or pastor is of good standing when he or she fulfills the requirements, expectations, and responsibilities of the office as determined. Such a Bishop or minister is entitled to exercise all rights, privileges, titles, and functions attached to that ministerial office.</p>
      {open && (<>
      <h3>What It Means To Not Be In Good Standing</h3>
      <p>A Bishop or pastor who is not in good standing is not entitled to exercise the rights, privileges, titles, or functions attached to that ministerial office for the period in which they remain not in good standing.</p>
      <p>While a Bishop or pastor is not in good standing in their office, the following restrictions apply:</p>
      <ul>
        <li>You may not use the title or designation of the office in which you are not in good standing.</li>
        <li>You may not present or describe yourself as holding the office of a {one} whether privately, publicly, professionally, online, or in official correspondence.</li>
        <li>You may not attend meetings, councils, conferences, or other forums specifically reserved for {many} of good standing.</li>
        <li>You may not wear or use official garments, insignia, identification, jewellery, or other items specifically assigned to {many}.</li>
        <li>You may not exercise privileges or receive courtesies that are specifically attached to {many}.</li>
        <li>You may not perform functions or services that are reserved for {many}.</li>
        <li>You may be required to withdraw from official communication channels, including WhatsApp groups, mailing lists, directories, and other forums reserved for {many}.</li>
        <li>Your name will not appear on the Roll of {many} in Good Standing.</li>
      </ul>
      <h3>Restoration To Good Standing</h3>
      <p>Being not in good standing does not necessarily mean permanent removal from ministry or permanent loss of office.</p>
      <p>A Bishop or minister may be restored to good standing when the requirements and expectations of the office have been satisfied.</p>
      <p>Upon restoration, the minister's name may be returned to the Roll of ministers in Good Standing, together with the rights, functions, recognition, and privileges applicable to that office.</p>
      </>)}
      </div>
      {!compact && <button type="button" className="reg-text reg-read-more" aria-expanded={open} aria-controls={detailsId} onClick={() => setOpen(!open)}>{open ? "Show less" : "Read more"}</button>}
    </section>
  );
}
function MemberDirectory({ role, setRole, roll = [], index = null, initialQuery = "", switcher = true, counts = true, circles = true }) {
  const site = useContext(OrganizationSiteContext);
  const [filter, setFilter] = useState({
      q: initialQuery,
      org: "",
      group: "",
      denomination: "",
      country: "",
    }),
    [limit, setLimit] = useState(PAGE),
    [selectedId, setSelectedId] = useState(null);
  // Surname order, numbered once for the whole list so a search keeps each person's number.
  const numbered = useMemo(
    () => [...roll.filter((p) => inRole(p, role))].sort(byRank).map((p, i) => ({ ...p, n: i + 1 })),
    [roll, role],
  );
  const list = useMemo(
    () => numbered.filter((p) => personMatches(p, filter)),
    [numbered, filter],
  );
  // FLOW presents two independent sections, including when searching or filtering.
  // Keep the saved oversight relationships intact for the office and central site.
  const flowSections = useMemo(() => {
    if (site !== "flow" || role !== "pastor") return null;
    const bishops = list.filter(p => p.role === "bishop" && !isLay(p));
    const pastors = list.filter(p => p.role !== "bishop" || isLay(p));
    return { bishops, pastors, order: [...bishops, ...pastors] };
  }, [site, role, list]);
  useEffect(() => setLimit(pageFor(role)), [filter, role]);
  const options = useMemo(
    () => ({ ...filterOptions(roll, filter.org, filter.group), ...(site === "flow" ? { group: Object.values(FLOW_GROUPS) } : {}) }),
    [roll, filter.org, filter.group, site],
  );
  // The pastors' side groups pastors under their bishop while no search or filter is active.
  const filtering = Boolean(filter.q || filter.org || filter.group || filter.denomination || filter.country);
  // Bishop → pastors as roll entries. The public page hands in the id index so it survives the face switch; elsewhere it is built here.
  const rollById = useMemo(() => new Map(roll.map((p) => [p.id, p])), [roll]);
  const byBishop = useMemo(() => {
    const byId = new Map(roll.map((p) => [p.id, p]));
    const ids = index || new Map([...pastorsByBishop(roll)].map(([id, qs]) => [id, qs.map((q) => q.id)]));
    return new Map([...ids].map(([id, list]) => [id, list.map((i) => byId.get(i)).filter(Boolean)]));
  }, [roll, index]);
  const grouped = useMemo(() => {
    if (site === "flow" || role !== "pastor" || filtering) return null;
    const bishopsSorted = [...roll.filter((p) => p.role === "bishop")].sort(byOversight).map((p, i) => ({ ...p, n: i + 1 })); // lay presidents first (they oversee), then the bishops
    const taken = new Set(), blocks = [];
    for (const b of bishopsSorted) {
      const list = pastorsUnder(b, byBishop, rollById).filter((q) => !taken.has(q.id)).sort(byRank);
      list.forEach((q) => taken.add(q.id));
      blocks.push({ bishop: b, pastors: list });
    }
    // As on the Bishops tab (19 Nov): a pastor's number is their place in surname
    // order among all the pastors, wherever they are shown on the page.
    const pastorRank = new Map(roll.filter((q) => q.role === "pastor" || isLay(q)).sort(byRank).map((q, i) => [q.id, i + 1]));
    const number = (q) => ({ ...q, n: pastorRank.get(q.id) ?? q.n });
    // Approved bishops with pastors lead; every other bishop (not yet approved, or without pastors) sits at the very bottom as a circle.
    const withPastors = blocks.filter((x) => x.pastors.length && x.bishop.standing !== false).map((x) => ({ ...x, pastors: x.pastors.map(number) }));
    const alone = blocks.filter((x) => !x.pastors.length || x.bishop.standing === false).map((x) => x.bishop);
    // Every pastor shows, as on the Bishops tab (19 Nov): those whose bishop is not
    // in good standing yet are listed below, not hidden with their bishop.
    const inBlocks = new Set(withPastors.flatMap((x) => x.pastors.map((q) => q.id)));
    const rest = roll.filter((q) => q.role === "pastor" && !inBlocks.has(q.id)).sort(byRank).map(number);
    // The order people appear on screen, so the dialog's arrows move to the neighbour.
    const order = [...withPastors.flatMap((x) => [x.bishop, ...x.pastors]), ...alone, ...rest];
    return { withPastors, alone, rest, order };
  }, [roll, role, filtering, byBishop, site]);
  const pastorCount = useMemo(() => new Map(roll.filter((p) => p.role === "bishop").map((b) => [b.id, pastorsUnder(b, byBishop, rollById).length])), [roll, byBishop]);
  // Resolve an open profile against each refreshed list as well: holding the
  // old person object would leave its name/photo unchanged inside the dialog.
  const currentPeople = useMemo(() => new Map([
    ...roll, ...roll.filter(p => p.role === "bishop").flatMap(b => pastorsUnder(b, byBishop, rollById)),
  ].map(p => [p.id, p])), [roll, byBishop]);
  const selected = currentPeople.get(selectedId) || null;
  const setSelected = p => setSelectedId(p?.id || null);
  const trail = useTrail(selected, setSelected);
  const unapproved = selected?.standing === false;
  // Which sequence the dialog arrows step through: the grid as shown, or one bishop's pastors.
  const [stepList, setStepList] = useState(null);
  const pick = (seq) => (p) => { setStepList(seq); setSelected(p); };
  const openUnder = (bishop) => (q) => { setStepList(pastorsOf(bishop, roll).sort(byRank)); trail.open(q); };
  const steps = stepList || flowSections?.order || (grouped ? grouped.order : list);
  return (
    <>
      {switcher && <div className="reg-toggle" role="group" aria-label="Bishops or pastors">
        {(site && site !== "flow" ? [
          ["pastor", "Pastors"],
          ["bishop", "Bishops"],
        ] : [
          ["bishop", "Bishops"],
          ["pastor", "Pastors"],
        ]).map(([value, label]) => (
          <button
            key={value}
            aria-label={label}
            aria-pressed={role === value}
            className={role === value ? "active" : ""}
            onClick={() => setRole(value)}
          >
            {label}
            {counts && <b>{countRole(roll, value).toLocaleString()}</b>}
          </button>
        ))}
      </div>}
      <DirectoryFilters
        filter={filter}
        setFilter={setFilter}
        options={options}
        site={site}
      />
      {flowSections && list.length ? (
        <div className="reg-flow-directory">
          {flowSections.bishops.length > 0 && (
            <section aria-label="Bishops">
              <h2 className="reg-group-heading">Bishops</h2>
              <div className="reg-circles">
                {flowSections.bishops.map(b => (
                  <button key={b.id} type="button" className="reg-circle-item" onClick={() => pick(null)(b)} aria-label={b.standing === false ? `Bishop ${b.n} · not yet approved` : b.name}>
                    <span className="reg-person-n">{b.n}</span>
                    <Portrait person={b} className="reg-circle" />
                    {b.standing !== false && <small><PersonName name={b.name} /></small>}
                  </button>
                ))}
              </div>
            </section>
          )}
          {flowSections.pastors.length > 0 && (
            <section aria-label="Pastors">
              <h2 className="reg-group-heading">Pastors</h2>
              <PeopleGrid list={flowSections.pastors} limit={limit} onMore={() => setLimit(n => n + 300)} onOpen={pick(null)} dots={false} />
            </section>
          )}
        </div>
      ) : grouped ? (
        <div className="reg-grouped">
          {grouped.withPastors.map(({ bishop: b, pastors: ps }) => (
            <section key={b.id} className={`reg-bishop-block ${b.standing === false ? "dark" : ""}`}>
              <button type="button" className="reg-bishop-head" onClick={() => pick(grouped.order)(b)}>
                <span className="reg-person-n">{b.n}</span>
                <Portrait person={b} className="reg-circle" />
                {b.standing !== false && (
                  <span className="reg-bishop-who">
                    <b><PersonName name={b.name} /></b>
                    <small>{[caps(b.denomination), placeOf(b)].filter(Boolean).join(" · ")}</small>
                    <span className="reg-count-pill">{overseeing(ps.length)}</span>
                  </span>
                )}
              </button>
              {ps.length > 0 && <PeopleGrid list={ps} limit={ps.length} onOpen={pick(grouped.order)} dots={false} />}
            </section>
          ))}
          {circles && grouped.alone.length > 0 && (
            <section className="reg-bishop-block plain">
              <h3 className="reg-group-heading">Bishops</h3>
              <div className="reg-circles">
                {grouped.alone.map((b) => (
                  <button key={b.id} type="button" className="reg-circle-item" onClick={() => pick(grouped.order)(b)}>
                    <span className="reg-person-n">{b.n}</span>
                    <Portrait person={b} className="reg-circle" />
                    {b.standing !== false && <small><PersonName name={b.name} /></small>}
                  </button>
                ))}
              </div>
            </section>
          )}
          {grouped.rest.length > 0 && (
            <section className="reg-bishop-block plain">
              <h3 className="reg-group-heading">Pastors</h3>
              <PeopleGrid list={grouped.rest} limit={limit} onMore={() => setLimit((n) => n + 300)} onOpen={pick(grouped.order)} dots={false} />
            </section>
          )}
        </div>
      ) : list.length ? (
        <PeopleGrid
          list={list}
          limit={limit}
          onMore={() => setLimit((n) => n + 300)}
          onOpen={pick(null)}
          dots={false}
          counts={site === "flow" ? null : pastorCount}
        />
      ) : (
        <Empty title={roll.length ? "No one matches this search" : "The roll is filling up"}>
          {roll.length
            ? "Try another name, denomination or country."
            : "Bishops and pastors appear here as they register this year."}
        </Empty>
      )}
      {selected && unapproved && (
        <Dialog title={`${selected.role === "bishop" ? "Bishop" : "Pastor"}${selected.n ? ` · No. ${selected.n}` : ""}`} onClose={trail.close}>
          <p className="reg-unapproved">This {selected.role === "bishop" ? "bishop" : "pastor"} has not yet been approved.</p>
        </Dialog>
      )}
      {selected && !unapproved && (
        <Dialog title={selected.name} onClose={trail.close} onBack={trail.back} backLabel={trail.backLabel} {...stepper(steps, selected, trail.step)}>
          <PublicRecord person={selected} onOpen={selected.role === "bishop" ? openUnder(selected) : trail.open} from={roll} count={selected.role === "bishop" ? pastorCount.get(selected.id) : 0} oversight={site === "flow" && role === "bishop"} />
        </Dialog>
      )}
    </>
  );
}
function ReviewQueue({ records, floating = [], state, perform, actor, office, canEdit }) {
  const [filter, setFilter] = useState({ q: "", org: "" }),
    [selectedId, setSelectedId] = useState(null),
    [bishopId, setBishopId] = useState(""),
    [rosterId, setRosterId] = useState("");
  const selected = records.find((r) => r.userId === selectedId);
  const bishops = state.bishops || [];
  const bishop =
    selected && bishops.find((b) => b.id === selected.data.bishopId);
  const claimable = Boolean(bishop?.accountId) || (!office && !bishop);
  const candidates = selected
    ? state.rosters.filter(
        (r) =>
          (bishop ? r.bishopId === bishop.accountId : true) &&
          r.year === selected.year &&
          r.status === "active" &&
          !r.pastorId,
      )
    : [];
  // Yellow: the list nearly matches (wrong birthday, or a changed surname). Red: nothing like them on the list.
  const hintsFor = (r) => nearMatches(state, r);
  const reasonText = { name: "same name, different birthday", first: "same birthday and first name, different surname", several: "more than one entry fits" };
  const shown = filtered(records, filter);
  const groups = [
    ["Possible matches", "review", shown.filter((r) => hintsFor(r).length), "The name or birthday on the bishop’s list is close. Open one to link it."],
    ["No match on the list", "unclaimed", shown.filter((r) => !hintsFor(r).length), "Nothing on the bishop’s list resembles these registrations."],
  ];
  const selectedHints = selected ? hintsFor(selected) : [];
  const q = normalName(filter.q);
  const floatingShown = floating.filter((p) => (!filter.org || p.organization === filter.org) && (!q || normalName(`${p.name} ${p.denomination} ${p.unclaimed}`).includes(q))).sort(bySurname);
  return (
    <>
      <Filters filter={filter} setFilter={setFilter} />
      {floatingShown.length > 0 && (
        <section className="reg-queue-group unclaimed">
          <h3>
            Pastors Without A Bishop <b>{floatingShown.length}</b>
          </h3>
          <p className="reg-small">On the roll but on no bishop’s list. They stay out of the public directory until a bishop names them on a submitted sheet.</p>
          <div className="reg-queue">
            {floatingShown.map((p) => (
              <div key={p.id} className="reg-queue-row unclaimed">
                <Portrait person={p} className="reg-avatar small" />
                <div>
                  <h3>{p.name}</h3>
                  <p>
                    {titleFor(p)} · {p.denomination || orgLabel(p.organization)}{placeOf(p) ? ` · ${placeOf(p)}` : ""}
                  </p>
                  <small>{p.unclaimed}</small>
                </div>
                <Badge status="unclaimed">No Bishop</Badge>
              </div>
            ))}
          </div>
        </section>
      )}
      {groups.map(([label, tone, list, help]) =>
        list.length ? (
          <section key={label} className={`reg-queue-group ${tone}`}>
            <h3>
              {label} <b>{list.length}</b>
            </h3>
            <p className="reg-small">{help}</p>
            <div className="reg-queue">
              {list.map((r) => {
                const hints = hintsFor(r);
                return (
                  <button
                    key={r.userId}
                    className={`reg-queue-row ${tone}`}
                    onClick={() => {
                      setSelectedId(r.userId);
                      setBishopId("");
                      setRosterId(hints.length === 1 ? hints[0].row.id : "");
                    }}
                  >
                    <Media path={r.data.photo} alt="" className="reg-avatar small" />
                    <div>
                      <h3>{r.data.name}</h3>
                      <p>
                        {orgLabel(r.data.organization)} · {r.data.denomination || r.data.church}{r.entrance === "appointments" ? " · Pastoral appointment" : ""}{r.data.photoCheck && r.data.photoCheck.verdict !== "ok" && r.data.photoCheck.verdict !== "skipped" ? ` · ${attireWords(r.data.photoCheck)}` : ""}
                      </p>
                      <small>
                        Bishop:{" "}
                        {bishops.find((b) => b.id === r.data.bishopId)?.name ||
                          `${r.data.bishopName || "not given"} (typed, not matched)`}
                        {hints.length ? ` · list has “${hints[0].row.name}” (${reasonText[hints[0].reason]})` : ""}
                      </small>
                    </div>
                    <Badge status={tone === "review" ? "pending" : "unclaimed"}>{tone === "review" ? "Check the list" : "No match"}</Badge>
                    <span>Review →</span>
                  </button>
                );
              })}
            </div>
          </section>
        ) : null,
      )}
      {!records.length && !floating.length && (
        <Empty title="No unclaimed pastors">
          Pastors who cannot be matched to a bishop’s list will appear here for review.
          <br /><small>Yellow = Possible match · Red = No match found</small>
        </Empty>
      )}
      {records.length > 0 && !filtered(records, filter).length && !floatingShown.length && (
        <Empty title="No matching results">
          Try another name or organization.
        </Empty>
      )}
      {selected && (
        <Dialog
          title="Review Unclaimed registration"
          onClose={() => setSelectedId(null)}
        >
          <ProfileDetails record={selected} directory={state.directory} />
          {office && <OfficeEditor registration={selected} state={state} perform={perform} actor={actor} />}
          {selectedHints.length > 0 && (
            <div className="reg-status-message pending">
              <b>The list nearly matches</b>
              <ul className="reg-hints">
                {selectedHints.map(({ row, reason }) => (
                  <li key={row.id}>
                    <b>{row.name}</b> · born {row.dob ? row.dob.split("-").reverse().join("/") : "—"} — {reasonText[reason]}.{" "}
                    <button type="button" className="reg-text" onClick={() => setRosterId(row.id)}>Link to this entry</button>
                  </li>
                ))}
              </ul>
              <p>Registered as {selected.data.name}, born {selected.data.dob ? selected.data.dob.split("-").reverse().join("/") : "—"}.</p>
            </div>
          )}
          <div className="reg-status-message unclaimed">
            <b>Not yet matched</b>
            <p>
              {bishop?.accountId
                ? "Check the registration against this bishop’s list. A spelling difference can be resolved by linking the correct entry below."
                : office
                  ? "No bishop has claimed this pastor yet. Assign one below, or wait for a bishop to confirm them."
                  : `This pastor named “${selected.data.bishopName || "no bishop"}” but that did not match an approved bishop. If they are under your oversight, confirm them below to add them to your list.`}
            </p>
          </div>
          {canEdit && (
            <>
              {office && (
                <div className="reg-card inset">
                  <Field label="Assign or correct supervising bishop">
                    <select
                      value={bishopId}
                      onChange={(e) => setBishopId(e.target.value)}
                    >
                      <option value="">Select a registered bishop</option>
                      {bishops
                        .map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                    </select>
                  </Field>
                  <button
                    className="reg-secondary"
                    disabled={!bishopId}
                    onClick={() =>
                      perform(
                        "assignBishop",
                        { userId: selected.userId, bishopId },
                        "Supervising bishop updated.",
                      )
                    }
                  >
                    Assign bishop
                  </button>
                </div>
              )}
              {claimable && (
                <>
                  <Field label="Link to annual list">
                    <select
                      value={rosterId}
                      onChange={(e) => setRosterId(e.target.value)}
                    >
                      <option value="">
                        Confirm and add as a new list entry
                      </option>
                      {candidates.map((r) => (
                        <option value={r.id} key={r.id}>
                          {r.name} · {r.email || r.phone}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <p className="reg-small">
                    Confirm only after checking this person belongs under{" "}
                    {bishop ? bishop.name : "your oversight"}. This adds them to
                    the directory and unlocks their payment.
                  </p>
                  <button
                    className="reg-primary full"
                    onClick={() =>
                      perform(
                        "claim",
                        { userId: selected.userId, rosterId },
                        "Pastor confirmed. Payment is now unlocked.",
                      )
                    }
                  >
                    Confirm pastor · unlock payment
                  </button>
                </>
              )}
            </>
          )}
        </Dialog>
      )}
    </>
  );
}
// Existing bishops whose names are alike this registrant's, best first.
const bishopSuggestionsFor = (r, references) =>
  references
    .filter((b) => namesAlike(b.name, r.data.name))
    .sort((a, b) => Number(b.id === r.data.referenceId) - Number(a.id === r.data.referenceId))
    .slice(0, 4);
const REVIEW_REASONS = [
  "Your photo does not meet the official attire requirement (red jacket for bishops, face fully visible, plain white background).",
  "Some of your details are incorrect or incomplete.",
  "Your organization or denomination is not right.",
  "Your date of birth or phone number looks wrong.",
  "Your pastor list needs correcting.",
];
// Bishops waiting on the office, plus everyone (bishops and pastors) already
// approved this year. Approved rows open read-only.
// What a bishop in Approvals is waiting for, in plain words (office, 27 Nov).
const approvalNeed = (r) => r.status === "draft"
  ? (r.payment === "unpaid" ? "Sign-up not finished: not paid or submitted" : "Sign-up not finished: not submitted")
  : r.status === "pending"
    ? (r.payment === "pending" && r.proof ? "New bishop to confirm · receipt to check" : "New bishop: needs your confirmation")
    : null;
function BishopApprovals({ records, directory = [], state, actor, perform, canEdit }) {
  const references = overlayReferences(rosterFrom(state, people), state).filter(p => p.role === "bishop");
  const index = referenceIndex(references);
  const [selectedId, setSelectedId] = useState(null),
    [ref, setRef] = useState(""),
    [confirmed, setConfirmed] = useState(false),
    [note, setNote] = useState(""),
    [reasons, setReasons] = useState([]),
    [view, setView] = useState("awaiting"),
    [q, setQ] = useState("");
  // The ticked reasons and the free note together make the message the bishop sees and is emailed.
  const message = [...reasons.map((r) => `• ${r}`), note.trim()].filter(Boolean).join("\n");
  // Office, 27 Nov: a sign-up still in progress (not paid or not submitted) is never shown
  // as waiting for the office: it has its own tab and no confirm button.
  const bucket = (r) =>
    r.status === "confirmed"
      ? "approved"
      : r.data.role !== "bishop"
        ? ""
        : r.status === "draft"
          ? "unfinished"
        : r.status === "denied"
          ? "denied"
          : r.resubmit
            ? "resubmit"
            : "awaiting";
  const term = normalName(q);
  const shown = records.filter(
    (r) =>
      bucket(r) === view &&
      (!term || normalName(`${r.data.name} ${r.data.email} ${r.data.denomination || ""}`).includes(term)),
  );
  const selected = records.find((r) => r.userId === selectedId);
  const reviewing = selected && selected.status !== "confirmed" && selected.status !== "draft";
  return (
    <>
      <div className="reg-switch" role="group" aria-label="Approvals">
        {[["awaiting", "Awaiting approval"], ["unfinished", "Sign-up not finished"], ["resubmit", "Needs resubmission"], ["denied", "Denied"], ["approved", "Approved"]].map(([value, label]) => (
          <button key={value} aria-pressed={view === value} className={view === value ? "active" : ""} onClick={() => setView(value)}>
            {label} <strong>{records.filter((r) => bucket(r) === value).length}</strong>
          </button>
        ))}
      </div>
      <input
        type="search"
        className="reg-doors-search"
        aria-label="Search approvals"
        placeholder="Search by name, email or denomination"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {shown.length ? (
        <div className="reg-queue">
          {shown.map((r) => (
            <button
              className="reg-queue-row"
              key={r.userId}
              onClick={() => {
                setSelectedId(r.userId);
                // Preselect the record the registrant confirmed, else the best name match.
                setRef(r.data.referenceId || bishopSuggestionsFor(r, references)[0]?.id || "");
                setConfirmed(false);
                setReasons([]);
                setNote("");
              }}
            >
              <Media path={r.data.photo} alt="" className="reg-avatar small" />
              <div>
                <h3>{r.data.name}</h3>
                <p>
                  {titleFor(r.data)} · {orgLabel(r.data.organization)} · {r.data.email}{r.entrance === "appointments" ? " · Pastoral appointment" : ""}{r.photoChangedAt ? " · Photo changed after approval" : ""}{r.data.photoCheck && r.data.photoCheck.verdict !== "ok" && r.data.photoCheck.verdict !== "skipped" ? ` · ${attireWords(r.data.photoCheck)}` : ""}
                  {state.profiles.find((p) => p.id === r.userId)?.autoApproved ? " · approved automatically: matched the submitted roster" : ""}
                </p>
              </div>
              <Badge status={r.status === "confirmed" ? "confirmed" : r.status === "denied" ? "denied" : r.status === "draft" ? "draft" : "pending"}>{r.resubmit ? "Asked to resubmit" : approvalNeed(r)}</Badge>
              <span>{r.status === "confirmed" ? "View →" : "Review →"}</span>
            </button>
          ))}
        </div>
      ) : (
        <Empty title={term ? "Nobody matches that search" : view === "awaiting" ? "No bishops awaiting approval" : view === "unfinished" ? "Nobody has a sign-up in progress" : view === "denied" ? "No denied registrations" : view === "approved" ? "Nobody has been approved yet" : "Nobody is waiting to resubmit"}>
          {view === "approved"
            ? "Bishops appear here once the office confirms them; pastors once their bishop confirms them."
            : "New bishop registrations that require approval will appear here."}
        </Empty>
      )}
      {selected && !reviewing && (
        <Dialog title={`${titleFor(selected.data)} ${selected.data.name}`} onClose={() => setSelectedId(null)}>
          {selected.status === "draft" && <p className="reg-status-message unclaimed"><b>Sign-up not finished.</b> {selected.data.name} has started signing up but has not {selected.payment === "unpaid" ? "paid and " : ""}submitted yet, so there is nothing for the office to confirm. {selected.data.referenceId ? "They chose their existing record, so they will be confirmed automatically once they pay and submit." : "Once they pay and submit, a new bishop will appear under Awaiting approval."}{selected.payment === "verified" ? <> <b>Their payment is in{selected.paymentMethod === "paystack" ? " (Paystack)" : ""}</b>{selected.finishProblem ? <>. The site tried to finish their sign-up for them, but something is missing: <b>{selected.finishProblem}</b> Fix this with Edit details below, then press <b>Finish sign-up for them</b>.</> : <>, so the site finishes their sign-up for them automatically within the hour.</>}</> : selected.paystackQuotes?.length ? <> They started a Paystack payment on {longDate(new Date((selected.paystackQuotes.at(-1).expiresAt || 0) - 15 * 60000).toISOString().slice(0, 10))}. If it went through, the site finds it with Paystack within 10 minutes and finishes their sign-up for them; if they paid another way, use <b>Mark paid (other means)</b> below.</> : null}</p>}
          <ProfileDetails record={selected} directory={directory} />
          {state && <OfficeEditor registration={selected} state={state} perform={perform} actor={actor} />}
        </Dialog>
      )}
      {reviewing && (
        <Dialog
          title="Verify bishop account"
          onClose={() => setSelectedId(null)}
        >
          <ProfileDetails record={selected} />
          {state && <OfficeEditor registration={selected} state={state} perform={perform} actor={actor} />}
          {(() => {
            const suggestions = bishopSuggestionsFor(selected, references);
            const chosen = index.byId.get(ref);
            const diffs = chosen
              ? [
                  ["Denomination", chosen.denomination, selected.data.denomination],
                  ["City", chosen.city, selected.data.city],
                  ["Country", chosen.country, selected.data.country],
                  ["Organization", chosen.organization, selected.data.organization],
                ].filter(([, was, now]) => was && now && normalName(was) !== normalName(now))
              : [];
            return (
              <div className="reg-is-this-you">
                <p>
                  {suggestions.length
                    ? selected.data.referenceId
                      ? "The bishop confirmed this is their existing record:"
                      : "Who we think this is, from the existing roster:"
                    : "No existing bishop has a name like this — likely a new bishop."}
                </p>
                {suggestions.length > 0 && (
                  <div className="reg-candidates">
                    {suggestions.map((b) => (
                      <div key={b.id} className={`reg-candidate ${ref === b.id ? "chosen" : ""}`}>
                        <Portrait person={b} />
                        <div>
                          <b>{b.name}</b>
                          <small>{[b.title, caps(b.denomination), b.city, b.country].filter(Boolean).join(" · ")}</small>
                          <button type="button" className="reg-secondary" onClick={() => setRef(ref === b.id ? "" : b.id)}>
                            {ref === b.id ? "Selected" : "This is them"}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {diffs.length > 0 && (
                  <div className="reg-compare">
                    {diffs.map(([label, was, now]) => (
                      <div key={label} className="changed">
                        <span>{label}</span>
                        <b>{was}</b>
                        <i>now {now}</i>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}
          <Field
            label="Or pick another existing bishop"
            hint="Linking the record keeps their history and photo together; leave as new if they are not in the roster."
          >
            <select value={ref} onChange={(e) => setRef(e.target.value)}>
              <option value="">New bishop — no existing reference</option>
              {references.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title} {b.name}
                </option>
              ))}
            </select>
          </Field>
          <label className="reg-check">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            I have verified this person’s identity and bishop role.
          </label>
          {selected.bishopNote && <p className="reg-status-message unclaimed">Last note: {selected.bishopNote}</p>}
          <button
            className="reg-primary full"
            disabled={!confirmed || !canEdit || selected.status === "confirmed"}
            onClick={() =>
              perform(
                "approveBishop",
                { userId: selected.userId, referenceId: ref },
                "Bishop confirmed. They now appear on the roll.",
              ).then((ok) => ok && setSelectedId(null))
            }
          >
            Confirm bishop
          </button>
          <fieldset className="reg-reasons">
            <legend>What needs to change? The bishop is emailed this at the address they registered with.</legend>
            {REVIEW_REASONS.map((text) => (
              <label key={text} className="reg-check">
                <input
                  type="checkbox"
                  checked={reasons.includes(text)}
                  onChange={(e) => setReasons(e.target.checked ? [...reasons, text] : reasons.filter((r) => r !== text))}
                />
                <span>{text}</span>
              </label>
            ))}
          </fieldset>
          <Field label="Anything else" hint="Optional. Added to the email and shown on their profile.">
            <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <div className="reg-review-buttons">
            <button className="reg-secondary" disabled={!canEdit || !message.trim()} onClick={() => perform("reviewBishop", { userId: selected.userId, decision: "resubmit", note: message }, "The bishop has been asked to resubmit and emailed the reasons.").then((ok) => ok && setSelectedId(null))}>
              Needs resubmission · email them
            </button>
            <button className="reg-secondary danger" disabled={!canEdit || !message.trim()} onClick={() => perform("reviewBishop", { userId: selected.userId, decision: "denied", note: message }, "Registration denied and the bishop emailed.").then((ok) => ok && setSelectedId(null))}>
              Deny
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
function Payments({ records, perform, canEdit }) {
  const [selectedId, setSelectedId] = useState(null),
    [note, setNote] = useState(""),
    [filter, setFilter] = useState({ q: "", org: "", role: "" });
  const rows = records.filter((r) => r.payment === "pending"),
    selected = rows.find((r) => r.userId === selectedId);
  return (
    <>
      <Filters filter={filter} setFilter={setFilter} roles />
      <div className="reg-stats">
        <div>
          <span>Payments to verify</span>
          <strong>{rows.length}</strong>
        </div>
        <div>
          <span>Verified payments · USD</span>
          <strong>
            $
            {records
              .filter((r) => r.payment === "verified")
              .reduce((a, r) => a + r.amount, 0)
              .toLocaleString()}
          </strong>
        </div>
      </div>
      {rows.length ? (
        <div className="reg-queue">
          {filtered(rows, filter).map((r) => (
            <button
              className="reg-queue-row"
              key={r.userId}
              onClick={() => {
                setSelectedId(r.userId);
                setNote("");
              }}
            >
              <Media path={r.data.photo} alt="" className="reg-avatar small" />
              <div>
                <h3>{r.data.name}</h3>
                <p>{orgLabel(r.data.organization)}</p>
                {r.receiptProblems?.length > 0 && <p className="reg-small reg-receipt-problems">Not confirmed automatically: {r.receiptProblems.join(" ")}</p>}
              </div>
              <b>${r.amount} USD</b>
              <span>Check proof →</span>
            </button>
          ))}
        </div>
      ) : (
        <Empty title="No payments awaiting verification">
          Uploaded proof of payment will appear here for verification.
        </Empty>
      )}
      {selected && (
        <Dialog title="Verify payment" onClose={() => setSelectedId(null)}>
          <h3>
            {selected.data.name} · ${selected.amount} USD
          </h3>
          <dl className="reg-details">
            <div><dt>Transaction ID</dt><dd><b>{selected.transactionId || "Not given"}</b></dd></div>
            <div><dt>Reference</dt><dd>{paymentReference(selected)}</dd></div>
            <div><dt>Payment method</dt><dd>{selected.paymentMethod === 'bank' ? 'Bank transfer' : selected.paymentMethod === 'app' ? 'Money transfer app to Mobile Money' : 'Mobile money'}</dd></div>
            <div><dt>Receipt check</dt><dd>{selected.receiptCheck?.verdict === 'receipt' ? 'Receipt details detected · payment still needs verification' : 'Manual review required'}</dd></div>
            {selected.receiptProblems?.length > 0 && <div><dt>Why it was not confirmed automatically</dt><dd className="reg-receipt-problems">{selected.receiptProblems.join(" ")}</dd></div>}
          </dl>
          <p>
            Find this reference on the bank or mobile-money statement. Compare the amount, date and recipient with the receipt and confirm that the funds reached the account before verifying.
          </p>
          <Media
            path={selected.proof}
            alt="Uploaded payment screenshot"
            className="reg-receipt"
          />
          <Field label="Office note">
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Required if replacement proof is needed"
            />
          </Field>
          <div className="reg-form-actions">
            <button
              className="reg-secondary"
              disabled={!canEdit || !note.trim()}
              onClick={() =>
                perform(
                  "reviewPayment",
                  { userId: selected.userId, result: "rejected", note },
                  "Replacement proof requested.",
                )
              }
            >
              Request replacement
            </button>
            <button
              className="reg-primary"
              disabled={!canEdit}
              onClick={() =>
                perform(
                  "reviewPayment",
                  { userId: selected.userId, result: "verified", note },
                  "Payment verified.",
                )
              }
            >
              Verify received payment
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
// A bishop's pasted list often names people Kuriake Castle already holds. The portrait
// and the recorded details are shown side by side so a person decides whether
// it is the same pastor; confirming links the record and makes the list's
// contact details the current ones.
function ReferenceReview({ rows, perform, canEdit }) {
  const church = useContext(ChurchContext), brandName = useBrandName();
  const [openId, setOpenId] = useState(null),
    [pick, setPick] = useState(""),
    [same, setSame] = useState(false);
  // Everyone already on the roll, to match the list's names against (the index
  // was never built here, so "My pastors" failed to open whenever a listed
  // pastor was not yet linked to a record).
  const index = useMemo(() => referenceIndex(people), []);
  const pending = useMemo(
    () =>
      rows
        .filter((r) => r.status === "active" && !r.referenceId)
        .map((row) => ({ row, matches: referenceMatches(index, row).filter((m) => inChurch(church, m.reference)) }))
        .filter((m) => m.matches.length),
    [rows, church, index],
  );
  const entry = pending.find((m) => m.row.id === openId);
  const chosen =
    entry && (entry.matches.find((m) => m.reference.id === pick) || entry.matches[0]);
  const reference = chosen?.reference;
  const row = entry?.row;
  const start = (m) => {
    setOpenId(m.row.id);
    setPick(m.matches[0].reference.id);
    setSame(false);
  };
  const differs = (a, b) => Boolean(a) && Boolean(b) && normalName(a) !== normalName(b);
  if (!pending.length) return null;
  return (
    <section className="reg-card reg-reference-review">
      <div className="reg-section-head">
        <div>
          <h2>Pastors already in {brandName}</h2>
          <p>
            {pending.length.toLocaleString()} on this list already appear in{" "}
            {brandName}. Confirm each person so their information is updated instead
            of a second entry being created.
          </p>
        </div>
      </div>
      <div className="reg-queue">
        {pending.slice(0, PAGE).map((m) => (
          <button
            key={m.row.id}
            className="reg-queue-row"
            disabled={!canEdit}
            onClick={() => start(m)}
          >
            <Portrait
              person={m.matches[0].reference}
              className="reg-avatar small"
            />
            <div>
              <h3>{m.row.name}</h3>
              <p>
                {m.matches[0].reference.title} ·{" "}
                {m.matches[0].reference.denomination ||
                  m.matches[0].reference.organization}
              </p>
              <small>
                {m.matches[0].contactMatch
                  ? "Email or phone also matches our record"
                  : "Name matches, contact details differ"}
              </small>
            </div>
            <Badge status={m.matches[0].contactMatch ? "verified" : "unclaimed"}>
              {m.matches[0].contactMatch ? "Likely the same person" : "Check"}
            </Badge>
            <span>Review →</span>
          </button>
        ))}
      </div>
      {pending.length > PAGE && (
        <small>
          Showing the first {PAGE}. Confirm these to reveal the rest.
        </small>
      )}
      {entry && reference && (
        <Dialog
          title="Is this the same person?"
          onClose={() => setOpenId(null)}
        >
          <div className="reg-person-summary">
            <Portrait person={reference} className="reg-avatar" />
            <div>
              <h2>{reference.name}</h2>
              <p>
                {reference.title} · {orgLabel(reference.organization)}
              </p>
              <small>{caps(reference.denomination)}</small>
            </div>
          </div>
          {entry.matches.length > 1 && (
            <Field label="Which pastor is this?">
              <select value={pick} onChange={(e) => setPick(e.target.value)}>
                {entry.matches.map((m) => (
                  <option key={m.reference.id} value={m.reference.id}>
                    {m.reference.name} ·{" "}
                    {m.reference.denomination || m.reference.organization} ·{" "}
                    {m.reference.city || "City not recorded"}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <div className="reg-compare">
            {[
              ["Name", reference.name, row.name],
              ["Email", reference.email, row.email],
              ["Phone", reference.phone, row.phone],
              ["City", reference.city, ""],
            ].map(([label, ours, theirs]) => (
              <div key={label} className={differs(ours, theirs) ? "changed" : ""}>
                <span>{label}</span>
                <b>{ours || "Not recorded"}</b>
                <i>{theirs && differs(ours, theirs) ? `now ${theirs}` : ""}</i>
              </div>
            ))}
          </div>
          {(differs(reference.email, row.email) ||
            differs(reference.phone, row.phone)) && (
            <p className="reg-status-message unclaimed">
              <b>Their contact details have changed</b>
              Confirming replaces the older email and phone with the details on
              your list.
            </p>
          )}
          <label className="reg-check">
            <input
              type="checkbox"
              checked={same}
              onChange={(e) => setSame(e.target.checked)}
            />
            <span>
              I have looked at the photo and confirm this is the same person as{" "}
              {row.name}.
            </span>
          </label>
          <button
            className="reg-primary full"
            disabled={!same || !canEdit}
            onClick={async () => {
              if (
                await perform(
                  "linkReference",
                  { rosterId: row.id, referenceId: reference.id },
                  `${reference.name} confirmed. ${brandName} now shows the details on your list.`,
                )
              )
                setOpenId(null);
            }}
          >
            Confirm and update their information
          </button>
          <button className="reg-text" onClick={() => setOpenId(null)}>
            Not the same person · keep as a new pastor
          </button>
        </Dialog>
      )}
    </section>
  );
}
// Turns an uploaded Excel or CSV file into the pasted-list text. Excel dates
// arrive as serial numbers; they are written back as day/month/year.
async function readSpreadsheet(file) {
  const XLSX = await import("xlsx");
  const book = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
  const sheet = book.Sheets[book.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: "" });
  const cell = (v) =>
    v instanceof Date // SheetJS builds local-midnight dates; read them in local time
      ? `${String(v.getDate()).padStart(2, "0")}/${String(v.getMonth() + 1).padStart(2, "0")}/${v.getFullYear()}`
      : typeof v === "number" && v > 20000 && v < 80000
        ? (() => { const d = new Date(Math.round((v - 25569) * 86400000)); return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`; })()
        : String(v ?? "").trim();
  const lines = rows.map((r) => r.map(cell)).filter((r) => r.some(Boolean)).map((r) => r.map((c) => (c.includes(",") ? `"${c.replaceAll('"', '""')}"` : c)).join(","));
  if (!lines.length) throw Error("That file has no rows.");
  return lines.join("\n");
}
function Roster({ state, year, actor, office, perform }) {
  const [bishopId, setBishopId] = useState(""),
    [q, setQ] = useState(""),
    [inputError, setInputError] = useState(""),
    [moreSlots, setMoreSlots] = useState(() => blankSlots(5)),
    [editRow, setEditRow] = useState(null),
    [remove, setRemove] = useState(null),
    [reason, setReason] = useState("Transferred"),
    [note, setNote] = useState(""),
    [carry, setCarry] = useState(false);
  const rows = state.rosters.filter(
    (r) =>
      r.year === year &&
      (!office || !bishopId || r.bishopId === bishopId) &&
      normalName(r.name).includes(normalName(q)),
  ).sort(bySurname);
  const own = state.rosters.filter(
    (r) => r.year === year && r.bishopId === actor.id,
  );
  return (
    <>
      <div className="reg-stats">
        <div>
          <span>Total pastors</span>
          <strong>{rows.filter((r) => r.status === "active").length}</strong>
        </div>
        <div>
          <span>Registered</span>
          <strong>
            {rows.filter((r) => r.status === "active" && r.pastorId).length}
          </strong>
        </div>
        <div>
          <span>Not yet registered</span>
          <strong>
            {rows.filter((r) => r.status === "active" && !r.pastorId).length}
          </strong>
        </div>
        <div>
          <span>Removed this year</span>
          <strong>{rows.filter((r) => r.status === "removed").length}</strong>
        </div>
      </div>
      <div className="reg-filters">
        <input
          type="search"
          aria-label="Search annual list"
          placeholder="Search pastor names"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {office && (
          <select
            aria-label="Filter bishop"
            value={bishopId}
            onChange={(e) => setBishopId(e.target.value)}
          >
            <option value="">All bishops</option>
            {(state.bishops || [])
              .map((b) => (
                <option key={b.id} value={b.accountId}>
                  {b.name}
                </option>
              ))}
          </select>
        )}
      </div>
      <ReferenceReview
        rows={rows}
        perform={perform}
        canEdit={year === state.year}
      />
      {rows.length ? (
        <div className="reg-table-scroll">
          <table className="reg-table">
            <thead>
              <tr>
                <th>Pastor</th>
                {office && <th>Bishop</th>}
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                // Once a pastor has claimed their place their own photo shows beside the name.
                const reg = r.pastorId && state.registrations.find((x) => x.userId === r.pastorId && x.year === year);
                const claimed = r.status === "active" && Boolean(r.pastorId);
                return (
                <tr key={r.id} className={r.status !== "active" ? "removed" : claimed ? "claimed" : "unclaimed"}>
                  <td>
                    <div className="reg-roster-person">
                      {reg?.data?.photo ? <Media path={reg.data.photo} alt="" className="reg-avatar small" /> : <span className="reg-avatar small reg-placeholder reg-unconfirmed" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7v1H4z" /></svg></span>}
                      <b>{r.name}</b>
                    </div>
                  </td>
                  {office && (
                    <td>
                      {
                        (state.bishops || []).find((b) => b.accountId === r.bishopId)
                          ?.name
                      }
                    </td>
                  )}
                  <td>
                    {r.status !== "active" ? (
                      <Badge status="removed">Removed · {r.reason}</Badge>
                    ) : claimed ? (
                      <Badge status="confirmed">Registered</Badge>
                    ) : (
                      <Badge status="unclaimed">Not yet registered</Badge>
                    )}
                    {r.note && <small>{r.note}</small>}
                  </td>
                  <td className="reg-row-actions">
                    {year === state.year && (
                      <button className="reg-text" onClick={() => setEditRow(r)}>Edit</button>
                    )}
                    {r.status === "active" && year === state.year && (
                      <button
                        className="reg-text danger"
                        onClick={() => {
                          setRemove(r);
                          setReason("Transferred");
                          setNote("");
                        }}
                      >
                        Remove
                      </button>
                    )}
                    {r.status !== "active" && year === state.year && (
                      <button className="reg-text" onClick={() => perform("restoreRoster", { id: r.id }, `${r.name} is back on the list.`)}>Restore</button>
                    )}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="No pastors added yet">
          {office ? "Pastors added by bishops will appear here." : "Add the pastors under your oversight. When they register, they will automatically be linked to you."}
        </Empty>
      )}
      {!office && year === state.year && (
        <section className="reg-card reg-roster-input">
          <div className="reg-section-head">
            <div>
              <h2>Add more pastors</h2>
              <p>
                Enter each pastor’s <b>full name</b> and <b>date of birth</b>, then add them. Each pastor will add their own photo when they register.
              </p>
            </div>
          </div>
          <PastorSlots slots={moreSlots} setSlots={setMoreSlots} count={5} />
          <div className="reg-form-actions">
            <small>{filledSlots(moreSlots).length ? `${filledSlots(moreSlots).length} ready to add.` : "Fill in a row, then add."}</small>
            <button
              type="button"
              className="reg-primary"
              disabled={!filledSlots(moreSlots).length || !slotsComplete(moreSlots)}
              onClick={() => perform("addRoster", { rows: filledSlots(moreSlots) }, "Pastors added to your list.").then((ok) => ok && setMoreSlots(blankSlots(5)))}
            >
              Add to my list →
            </button>
          </div>
          <details className="reg-upload-alt">
            <summary>Have a list of pastors in a spreadsheet? Upload it here</summary>
            <Field label="Upload a spreadsheet" hint="Excel (.xlsx, .xls) or CSV: full name in the first column, date of birth (day/month/year) in the second.">
              <input
                type="file"
                accept=".xlsx,.xls,.csv,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  readSpreadsheet(file)
                    .then((t) => perform("addRoster", { rows: parseRoster(t) }, "Pastors added to your list."))
                    .catch((err) => setInputError(err.message));
                }}
              />
            </Field>
          </details>
          {inputError && <p role="alert" className="reg-status-message unclaimed">{inputError}</p>}
          {state.rosters.some(
            (r) =>
              r.year === year - 1 &&
              r.bishopId === actor.id &&
              r.status === "active",
          ) && (
            <button className="reg-text" onClick={() => setCarry(true)}>
              Review and reconfirm last year’s active list →
            </button>
          )}
        </section>
      )}
      {editRow && (
        <Dialog title={`Edit ${editRow.name}`} onClose={() => setEditRow(null)}>
          <RosterRowEditor row={editRow} state={state} office={office} perform={perform} onDone={() => setEditRow(null)} />
        </Dialog>
      )}
      {remove && (
        <Dialog title={`Remove ${remove.name}`} onClose={() => setRemove(null)}>
          <p>
            This retains the record and its history. A linked pastor will no
            longer appear in this year’s active directory.
          </p>
          <Field label="Reason">
            <select value={reason} onChange={(e) => setReason(e.target.value)}>
              {["Transferred", "Resigned", "Dismissed", "Other"].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </Field>
          <Field label="Note">
            <textarea value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <button
            className="reg-primary"
            onClick={async () => {
              if (
                await perform(
                  "removeRoster",
                  { id: remove.id, reason, note },
                  "Annual list updated.",
                )
              )
                setRemove(null);
            }}
          >
            Confirm removal
          </button>
        </Dialog>
      )}
      {carry && (
        <Dialog
          title="Reconfirm last year’s list"
          onClose={() => setCarry(false)}
        >
          <p>
            Confirm that these pastors are still under your oversight for {year}
            . Remove any departed pastors after copying. Previously removed
            entries are excluded; accounts and payments are not copied.
          </p>
          <ul>
            {state.rosters
              .filter(
                (r) =>
                  r.year === year - 1 &&
                  r.bishopId === actor.id &&
                  r.status === "active",
              )
              .map((r) => (
                <li key={r.id}>{r.name}</li>
              ))}
          </ul>
          <button
            className="reg-primary"
            onClick={async () => {
              if (
                await perform(
                  "carryRoster",
                  {},
                  "Active pastors reconfirmed for this year.",
                )
              )
                setCarry(false);
            }}
          >
            Reconfirm listed pastors
          </button>
        </Dialog>
      )}
    </>
  );
}
// Review → Conflicts: what the structure says against what the record says, person by person.
function StructureConflicts({ conflicts }) {
  const [q, setQ] = useState("");
  const rows = conflicts.filter((c) => !q || `${c.name} ${c.message}`.toLowerCase().includes(q.toLowerCase()));
  if (!conflicts.length) return <Empty title="No conflicts">Every record agrees with the group and denomination structure.</Empty>;
  return (
    <section>
      <div className="reg-conflict-banner" role="alert"><b>{conflicts.length.toLocaleString()} {conflicts.length === 1 ? "record contradicts" : "records contradict"} the structure.</b> The structure under Denominations is the authority: correct the record, or correct the structure if it is the structure that is wrong.</div>
      <div className="reg-filters"><input type="search" aria-label="Search conflicts" placeholder="Search by name or issue" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <table className="reg-table reg-conflicts">
        <thead><tr><th>Person</th><th>The Structure Says</th><th>The Record Says</th><th>Issue</th></tr></thead>
        <tbody>{rows.slice(0, 500).map((c) => <tr key={`${c.id}-${c.kind}`}><td><b>{c.name}</b><br /><small>{c.role === "bishop" ? "Bishop" : "Pastor"} · {c.id}</small></td><td>{c.structure}</td><td className="reg-conflict-record">{c.record}</td><td>{c.message}</td></tr>)}</tbody>
      </table>
      {rows.length > 500 && <p className="reg-small">Showing the first 500 of {rows.length.toLocaleString()}. Narrow the search to see the rest.</p>}
    </section>
  );
}
function History({ state, records, office, actor, year, perform }) {
  const [next, setNext] = useState(false);
  return (
    <>
      <section className="reg-card">
        <h2>{year} registrations</h2>
        {records.length ? (
          <div className="reg-table-scroll">
            <table className="reg-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Registration</th>
                  <th>Payment</th>
                </tr>
              </thead>
              <tbody>
                {records
                  .filter((r) => office || r.userId === actor.id)
                  .map((r) => (
                    <tr key={r.userId}>
                      <td>{r.data.name}</td>
                      <td>{titleFor(r.data)}</td>
                      <td>
                        <Badge status={r.status} />
                      </td>
                      <td>
                        <Badge status={r.payment}>
                          {r.payment === "pending"
                            ? "Awaiting verification"
                            : null}
                        </Badge>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No registrations were recorded for {year}.</p>
        )}
      </section>
      <section className="reg-card reg-audit">
        <h2>Activity</h2>
        {state.audit
          .filter((a) => a.year === year)
          .slice()
          .reverse()
          .slice(0, 100)
          .map((a) => (
            <div key={a.id}>
              <b>
                {ACTION_LABELS[a.action] || a.action}
              </b>
              <time>{shortDateTime(a.at)}</time>
            </div>
          ))}
        {!state.audit.some((a) => a.year === year) && (
          <p>No activity recorded yet.</p>
        )}
      </section>
      {office && (
        <section className="reg-card">
          <h2>Start a new registration year</h2>
          <p>
            Existing accounts and previous records will be kept. Starting a new
            registration year will reset the registration and payment counts for the new year.
          </p>
          <button className="reg-secondary" onClick={() => setNext(true)}>
            Start {state.year + 1} registration
          </button>
        </section>
      )}
      {next && (
        <Dialog
          title={`Start ${state.year + 1} registration?`}
          onClose={() => setNext(false)}
        >
          <p>
            This will open a new registration year. Existing accounts and previous
            records will not be deleted. {state.year} closes to new submissions; bishops
            reconfirm their pastor lists and everyone registers and pays for the new year.
          </p>
          <p>
            Everyone who signed up new in {state.year} and is in good standing becomes an
            existing record, so they stay on every page. The green seal then shows only for
            those who register for {state.year + 1}.
          </p>
          <button className="reg-secondary" onClick={() => setNext(false)}>Cancel</button>{" "}
          <button
            className="reg-primary"
            onClick={async () => {
              if (
                await perform(
                  "openYear",
                  { year: state.year + 1 },
                  "New registration year started.",
                )
              )
                setNext(false);
            }}
          >
            Start {state.year + 1} registration
          </button>
        </Dialog>
      )}
    </>
  );
}

// A group chairman's own page (office, 13 Dec): the group's denominations (add, rename,
// change the logo) and handing over to the next chairman. Nothing here deletes.
function ChairGroup({ state, actor, perform, run }) {
  const chair = state.chair, catalog = catalogOf(state);
  const [renaming, setRenaming] = useState(""), [to, setTo] = useState(""), [added, setAdded] = useState(""), [next, setNext] = useState(""), [logoBusy, setLogoBusy] = useState("");
  const setLogo = (name, file) => { if (!file) return; setLogoBusy(name); run(async () => { const key = await api.upload(actor, file, "logo"); await perform("groupDenomination", { op: "logo", name, logo: key }, "Logo changed."); }).finally(() => setLogoBusy("")); };
  return (
    <div className="reg-settings-list reg-chair">
      <section className="reg-chair-box">
        <h3>Denominations in {chair.group}</h3>
        {chair.denominations.length === 0 && <p className="reg-small">No denominations found for your group yet.</p>}
        <ul className="reg-chair-list">
          {chair.denominations.map((d) => (
            <li key={d}>
              <span className="reg-chair-logo"><DenominationLogo person={{ denomination: d }} catalog={catalog} /></span>
              {renaming === d ? (
                <form className="reg-chair-rename" onSubmit={(e) => { e.preventDefault(); perform("groupDenomination", { op: "rename", name: d, to: to.trim() }, "Name changed everywhere it is used.").then(() => setRenaming("")); }}>
                  <input value={to} onChange={(e) => setTo(e.target.value)} aria-label={`New name for ${d}`} autoFocus />
                  <button type="submit" className="reg-primary" disabled={!to.trim() || to.trim() === d}>Save</button>
                  <button type="button" className="reg-text" onClick={() => setRenaming("")}>Cancel</button>
                </form>
              ) : (
                <>
                  <b>{d}</b>
                  <button type="button" className="reg-text" onClick={() => { setRenaming(d); setTo(d); }}>Change name</button>
                  <label className="reg-text reg-chair-upload">{logoBusy === d ? "Uploading…" : "Change logo"}<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => setLogo(d, e.target.files?.[0])} /></label>
                </>
              )}
            </li>
          ))}
        </ul>
        <form className="reg-chair-add" onSubmit={(e) => { e.preventDefault(); perform("groupDenomination", { op: "add", name: added.trim(), near: chair.denominations }, "Denomination added.").then(() => setAdded("")); }}>
          <input value={added} onChange={(e) => setAdded(e.target.value)} placeholder="New denomination’s name" aria-label="New denomination’s name" />
          <button type="submit" className="reg-secondary" disabled={!added.trim()}>Add denomination</button>
        </form>
      </section>
      <section className="reg-chair-box">
        <h3>Hand over to the next chairman</h3>
        {chair.handover ? (
          <p>Waiting for <b>{chair.handover.toName}</b> to accept. He has been sent an email. <button type="button" className="reg-text" onClick={() => perform("cancelChair", {}, "Handover cancelled.")}>Cancel the handover</button></p>
        ) : (
          <>
            <p className="reg-small">Choose a bishop of your group. He will be asked to accept; until he does, you stay the chairman. The office can also change the chairman.</p>
            <div className="reg-chair-add">
              <select value={next} onChange={(e) => setNext(e.target.value)} aria-label="Next chairman">
                <option value="">Choose a bishop…</option>
                {chair.bishops.map((b) => <option key={b.userId} value={b.userId}>{b.name}</option>)}
              </select>
              <button type="button" className="reg-secondary" disabled={!next} onClick={() => perform("offerChair", { userId: next }, "Handover sent. He will be asked to accept.")}>Hand over</button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
// A bishop asked to take over as chairman of his group (office, 13 Dec).
function ChairOffer({ offer, perform }) {
  return (
    <div className="reg-chair-box reg-chair-offer" role="status">
      <p><b>{offer.fromName || "The chairman"}</b> would like you to take over as chairman of <b>{offer.group}</b>. As chairman you look after your group’s bishops and pastors with the Group admin button on your account.</p>
      <div className="reg-chair-add">
        <button type="button" className="reg-primary" onClick={() => perform("acceptChair", { id: offer.id }, `You are now the chairman of ${offer.group}.`)}>Accept</button>
        <button type="button" className="reg-text" onClick={() => perform("declineChair", { id: offer.id }, "Declined.")}>Decline</button>
      </div>
    </div>
  );
}
