"use client";
import { useEffect, useState } from "react";
import * as api from "./client.js";
import { gmtDateTime } from "./format.mjs";

// Admin › Emails (office, 3 Dec). Every email the site sends has a reference code at its
// foot. A screenshot's code, typed here, shows who that email was really sent to.
const TONE = { arrived: "ok", sent: "neutral", waiting: "wait", "sending again": "wait", delayed: "wait", bounced: "bad", failed: "bad", "blocked by Resend": "bad", "not sent": "bad", "marked as spam": "bad", cancelled: "bad" };
const WORDS = { arrived: "Arrived", sent: "Sent", waiting: "Waiting to send", "sending again": "Sending again", delayed: "Delayed", bounced: "Bounced", failed: "Failed", "blocked by Resend": "Blocked by Resend", "not sent": "Not sent", "marked as spam": "Marked as spam", cancelled: "Cancelled" };
const isRef = (q) => /^\s*(KC-?)?[A-Z0-9]{6}\s*$/i.test(q) && /\d|^\s*KC/i.test(q);

export default function EmailLog({ run }) {
  const [q, setQ] = useState(""), [status, setStatus] = useState(""), [data, setData] = useState(null), [busy, setBusy] = useState(false);
  const load = async (check = false) => {
    setBusy(true);
    try { setData(await api.emailLog({ q, status, check })); }
    catch (error) { run?.(async () => { throw error; }); }
    finally { setBusy(false); }
  };
  useEffect(() => { const t = setTimeout(() => load(), 300); return () => clearTimeout(t); }, [q, status]);
  const rows = data?.rows || [];
  const single = isRef(q) && rows.length === 1 ? rows[0] : null;
  return (
    <div className="reg-email-log">
      <section className="reg-card">
        <h2>Emails</h2>
        <p className="reg-small">Every email the site sends carries its own six-character code, unlabelled and faint, in the <b>top-right corner of the dark blue banner</b> (for example <b>7F3Q2M</b>). Members also have one, in faint grey at the <b>bottom-right of their account pages</b>. Type a code from a screenshot here to see whose email or account it came from. You can also search by name, email address or subject. (Zoom in on the screenshot and turn up the brightness to read it.)</p>
        <div className="reg-email-search">
          <input type="search" placeholder="Code, name, email or subject" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search emails" />
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Show">
            <option value="">All emails</option>
            <option value="problem">Did not arrive</option>
            <option value="waiting">Waiting or delayed</option>
          </select>
          <button type="button" className="reg-secondary" disabled={busy} onClick={() => load(true)}>Check with Resend now</button>
        </div>
        {data && (
          <p className="reg-small reg-email-news">
            {data.webhook ? "Resend tells the site straight away when an email arrives, bounces or fails." : data.readingResend ? "The site checks with Resend every 10 minutes whether each email arrived." : "Not yet connected to Resend's delivery news: add the webhook signing secret in Settings › Email."}
            {" "}A failed email is sent again automatically (up to three times). A bounced address is not.
          </p>
        )}
        {data && (
          <div className="reg-stats">
            {[["Emails recorded", data.counts.total], ["Arrived", data.counts.arrived], ["Did not arrive", data.counts.problems]].map(([label, n]) => <div key={label}><span>{label}</span><strong>{n.toLocaleString()}</strong></div>)}
          </div>
        )}
      </section>
      {single && (
        <section className="reg-card reg-email-found">
          <span className="reg-eyebrow">{single.ref.replace(/^KC-/, "")}</span>
          <h3>{data.possible ? "Possible match: " : ""}This email was sent to {single.name || single.to_addr}</h3>
          {data.possible && <p className="reg-small">No email has exactly that code; this one differs only by letters that look alike on a blurred picture.</p>}
          <p>{single.name ? <>{single.to_addr} · </> : null}{gmtDateTime(single.created_at)}</p>
          <p><b>{single.subject}</b></p>
          <p><span className={`reg-email-status ${TONE[single.status] || "neutral"}`}>{WORDS[single.status] || single.status}</span>{single.detail ? ` ${single.detail}` : ""}</p>
        </section>
      )}
      {isRef(q) && data?.account && (
        <section className="reg-card reg-email-found">
          <span className="reg-eyebrow">{q.trim().toUpperCase().replace(/^KC-?/, "")}</span>
          <h3>This code belongs to the account of {data.account.name || data.account.email}</h3>
          <p>{data.account.email}</p>
          <p className="reg-small">It is shown at the bottom of every page when they are signed in, so a screenshot with this code was taken in their account.</p>
        </section>
      )}
      {isRef(q) && data && !rows.length && !data.account && <section className="reg-card"><p><b>No email or account has this code.</b> Either the code was changed, or the picture did not come from us.</p></section>}
      {!single && data?.possible && <p className="reg-small"><b>No email has exactly that code.</b> These differ only by letters that look alike on a blurred picture.</p>}
      {!single && rows.length > 0 && (
        <div className="reg-email-table" role="table" aria-label="Emails sent">
          <div className="reg-email-row head" role="row"><span>Sent (GMT)</span><span>To</span><span>Email</span><span>Status</span><span>Code</span></div>
          {rows.map((r) => (
            <div className="reg-email-row" role="row" key={r.ref}>
              <span>{gmtDateTime(r.created_at).replace(" GMT", "")}</span>
              <span>{r.name ? <><b>{r.name}</b><br /></> : null}<small>{r.to_addr}</small></span>
              <span>{r.subject}{r.detail ? <><br /><small>{r.detail}</small></> : null}</span>
              <span><span className={`reg-email-status ${TONE[r.status] || "neutral"}`}>{WORDS[r.status] || r.status}</span>{r.retries ? <small> · sent again {r.retries}×</small> : null}</span>
              <span className="reg-email-ref">{r.ref.replace(/^KC-/, "")}</span>
            </div>
          ))}
        </div>
      )}
      {data && !rows.length && !isRef(q) && <p className="reg-small">No emails found.</p>}
    </div>
  );
}
