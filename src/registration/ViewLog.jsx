"use client";
import { useEffect, useState } from "react";
import * as api from "./client.js";
import { gmtDateTime } from "./format.mjs";

// Office, 3 Dec: who looked at whose details, and screenshot keys pressed on computers.
const WORDS = { opened: "Opened the record", "screenshot key": "Pressed a screenshot key" };
const who = (r) => (r.viewer_name ? <><b>{r.viewer_name}</b><br /><small>{r.viewer_email}{r.office ? " · office" : ""}</small></> : <><b>{r.viewer_email}</b>{r.office ? <small> · office</small> : null}</>);

// Admin › Who looked.
export default function ViewLog({ run }) {
  const [q, setQ] = useState(""), [what, setWhat] = useState(""), [data, setData] = useState(null);
  useEffect(() => {
    const t = setTimeout(() => api.viewLog({ q, what }).then(setData).catch((error) => run?.(async () => { throw error; })), 300);
    return () => clearTimeout(t);
  }, [q, what]);
  const rows = data?.rows || [];
  return (
    <div className="reg-email-log">
      <section className="reg-card">
        <h2>Who looked</h2>
        <p className="reg-small">Every time someone signed in opens a person's record, it is listed here (once in ten minutes for the same record). On a <b>computer</b>, pressing a screenshot key is listed too{data?.telegram ? <>, and the office gets a <b>Telegram message</b> straight away</> : <> (add the Telegram bot in Settings to get a message straight away)</>}. Phones do not tell websites about screenshots, so for a phone screenshot, match the time and the record with this list.</p>
        <div className="reg-email-search">
          <input type="search" placeholder="Name, email, or the person looked at" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
          <select value={what} onChange={(e) => setWhat(e.target.value)} aria-label="Show">
            <option value="">Everything</option>
            <option value="screenshot">Screenshot keys only</option>
          </select>
        </div>
        {data && <div className="reg-stats">{[["Last 7 days", data.counts.week], ["Screenshot keys (7 days)", data.counts.screenshots]].map(([label, n]) => <div key={label}><span>{label}</span><strong>{n.toLocaleString()}</strong></div>)}</div>}
      </section>
      {rows.length > 0 && (
        <div className="reg-email-table reg-view-table" role="table" aria-label="Who looked">
          <div className="reg-email-row head" role="row"><span>When (GMT)</span><span>Who</span><span>What</span><span>Whose record</span><span>Device</span></div>
          {rows.map((r) => (
            <div className={`reg-email-row${r.what === "screenshot key" ? " flagged" : ""}`} role="row" key={r.id}>
              <span>{gmtDateTime(r.viewed_at).replace(" GMT", "")}</span>
              <span>{who(r)}</span>
              <span>{WORDS[r.what] || r.what}{r.page ? <><br /><small>{r.page}</small></> : null}</span>
              <span>{r.person_name || (r.person_id ? <small>{r.person_id}</small> : "—")}</span>
              <span><small>{r.device || ""}</small></span>
            </div>
          ))}
        </div>
      )}
      {data && !rows.length && <p className="reg-small">Nothing recorded{q ? " for this search" : " yet"}.</p>}
    </div>
  );
}

// Inside a record (office only): who has opened it.
export function WhoLooked({ person }) {
  const [rows, setRows] = useState(null);
  useEffect(() => { if (person) api.viewLog({ person }).then((d) => setRows(d.rows)).catch(() => setRows([])); }, [person]);
  if (!rows) return null;
  return (
    <section className="reg-who-looked">
      <h3>Who looked at this record</h3>
      {rows.length ? <ul>{rows.slice(0, 50).map((r) => <li key={r.id}><span>{gmtDateTime(r.viewed_at)}</span> · {r.viewer_name || r.viewer_email}{r.office ? " (office)" : ""}{r.what === "screenshot key" ? <b> · pressed a screenshot key</b> : ""}{r.device ? <small> · {r.device}</small> : null}</li>)}</ul> : <p className="reg-small">No one signed in has opened it since this list began.</p>}
    </section>
  );
}
