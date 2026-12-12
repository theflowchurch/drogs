"use client";
import { useEffect, useRef, useState } from 'react';
import * as api from './client';
import { shortDateTime } from './format.mjs';
import { paymentConfirmed, inGoodStanding } from './model.mjs';
const date = value => value ? shortDateTime(value) : 'Not recorded';
const status = value => value === 'not_started' ? 'Not started' : value.replaceAll('_', ' ');
export default function Accounts({ run }) {
  const [result, setResult] = useState(null), [search, setSearch] = useState(''), [query, setQuery] = useState('');
  const [history, setHistory] = useState(null), [person, setPerson] = useState(null);
  const [admins, setAdmins] = useState([]), [newAdmin, setNewAdmin] = useState(''), [revoking, setRevoking] = useState(''), [deleting, setDeleting] = useState(''), [emailFor, setEmailFor] = useState(''), [newEmail, setNewEmail] = useState('');
  const seq = useRef(0);
  // Only the latest request may set the table; a slow first load must not overwrite a search.
  const load = (page = 1, term = query) => { const n = ++seq.current; return run(async () => { const r = await api.accounts(term, page); if (n === seq.current) setResult(r); }); };
  const saveAdmins = (list, message = 'Office access updated.') => run(async () => { setAdmins((await api.saveSettings({ ADMIN_EMAILS: list.join(',') })).admins || []); setNewAdmin(''); }, message);
  const remove = (body, message) => run(async () => { await api.removeAccounts(body); const n = ++seq.current; const r = await api.accounts(query, 1); if (n === seq.current) setResult(r); }, message);
  useEffect(() => { load(); run(async () => setAdmins((await api.listSettings()).admins || [])); }, []);
  // Results appear as you type (name or email), after a short pause between keystrokes.
  useEffect(() => { const t = setTimeout(() => { if (search !== query) { setQuery(search); load(1, search); } }, 250); return () => clearTimeout(t); }, [search]);
  return <div className="reg-accounts">
    <section className="reg-card">
      <h2>Office access</h2>
      <p>These email addresses have access to the Kuriake Castle office. You can add or remove access below.</p>
      <ul className="reg-admin-list">{admins.map(email => <li key={email}><span>{email}</span><button type="button" className="reg-text danger" disabled={admins.length < 2} onClick={() => setRevoking(email)}>Remove access</button></li>)}</ul>
      <form className="reg-admin-add" onSubmit={e => { e.preventDefault(); const v = newAdmin.trim().toLowerCase(); if (v && !admins.includes(v)) saveAdmins([...admins, v]); }}>
        <input type="email" required aria-label="New office email" placeholder="name@example.com" value={newAdmin} onChange={e => setNewAdmin(e.target.value)} />
        <button className="reg-primary">Add office access</button>
      </form>
    </section>
    <section className="reg-card">
      <div className="reg-account-toolbar"><div><h2>Member accounts</h2><p>{result ? `${result.total} ${query ? 'matching ' : ''}account${result.total === 1 ? '' : 's'}` : 'Loading accounts…'} · Most recent login first</p></div><button className="reg-text" onClick={() => load(result?.page || 1)}>Refresh</button></div>
      <form className="reg-account-search" onSubmit={e => { e.preventDefault(); setQuery(search); load(1, search); }}>
        <label className="reg-field">Find an account<input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Start typing a name or email address" maxLength={254} autoComplete="off" /></label><button className="reg-primary">Search</button>
      </form>
      <p className="reg-account-note">An account is created when someone first signs in. Deleting an account takes it off the site, but a full copy is kept under <strong>Removed accounts</strong> below, so it can be brought back.</p>
      <p className="reg-account-note">Office accounts cannot be deleted from this page.</p>
      {result && !result.data.length ? <p>No accounts found.</p> : result && <div className="reg-account-table"><table><thead><tr><th>Person</th><th>Account created</th><th>Last login</th><th>Registration</th><th>Activity</th></tr></thead><tbody>{result.data.map(account => <tr key={account.id}>
        <td><strong>{account.name || 'Name not provided yet'}</strong><span>{account.email}</span><small>{account.office ? 'Office member' : account.role || 'Role not yet selected'}</small>
          {!account.office && (emailFor === account.id
            ? <form className="reg-inline-email" onSubmit={e => { e.preventDefault(); run(async () => { await api.officeChangeEmail(account.id, newEmail); setEmailFor(''); setNewEmail(''); const n = ++seq.current; const r = await api.accounts(query, 1); if (n === seq.current) setResult(r); }, 'Email changed. They now sign in with the new address.'); }}>
                <input type="email" required aria-label={`New email for ${account.name || account.email}`} placeholder="New email address" value={newEmail} onChange={e => setNewEmail(e.target.value)} autoFocus />
                <button className="reg-primary">Save</button><button type="button" className="reg-text" onClick={() => setEmailFor('')}>Cancel</button>
              </form>
            : <button type="button" className="reg-text" onClick={() => { setEmailFor(account.id); setNewEmail(account.email); }}>Change email</button>)}</td>
        <td>{date(account.signedUpAt)}</td><td>{date(account.lastLoginAt)}</td><td className="reg-account-status">{status(account.registrationStatus)}</td>
        <td><button className="reg-text" onClick={() => run(async () => { const events = await api.logins(account.id); setPerson(account); setHistory(events); })}>View logins ({account.loginCount})</button>
          {!account.office && (deleting === account.id
            ? <span className="reg-inline-confirm">Delete this account? <button className="reg-text danger" onClick={() => { setDeleting(''); remove({ user: account.id }, 'Account deleted.'); }}>Yes, delete</button> <button className="reg-text" onClick={() => setDeleting('')}>Cancel</button></span>
            : <button className="reg-text danger" onClick={() => setDeleting(account.id)}>Delete account</button>)}</td>
      </tr>)}</tbody></table></div>}
      {result && result.total > 50 && <div className="reg-account-toolbar"><button className="reg-text" disabled={result.page === 1} onClick={() => load(result.page - 1)}>Previous</button><span>Page {result.page} of {Math.ceil(result.total / 50)}</span><button className="reg-text" disabled={result.page * 50 >= result.total} onClick={() => load(result.page + 1)}>Next</button></div>}
    </section>
    <RemovedAccounts run={run} />
    {revoking && <div className="reg-overlay"><section className="reg-dialog" role="dialog" aria-modal="true" aria-label="Remove office access">
      <div className="reg-section-head"><h2>Remove office access?</h2><button className="reg-icon" onClick={() => setRevoking('')} aria-label="Close">×</button></div>
      <p><strong>{revoking}</strong> will no longer be able to sign in to the Kuriake Castle office. You can add access again later.</p>
      <div className="reg-review-buttons">
        <button className="reg-secondary danger" autoFocus onClick={() => { const email = revoking; setRevoking(''); saveAdmins(admins.filter(e => e !== email), `Access removed for ${email}.`); }}>Yes, remove access</button>
        <button className="reg-secondary" onClick={() => setRevoking('')}>Keep access</button>
      </div>
    </section></div>}
    {history && <section className="reg-card" aria-label="Account login history"><div className="reg-account-toolbar"><div><h2>Successful logins</h2><p>{person.email}</p></div><button className="reg-text" onClick={() => setHistory(null)}>Close history</button></div>
      {history.data.length ? <ul>{history.data.map(event => <li key={event.id}>{date(event.loggedInAt)} — Signed in</li>)}</ul> : <p>No logins recorded since tracking began.</p>}
      {history.nextCursor && <button className="reg-text" onClick={() => run(async () => { const next = await api.logins(person.id, history.nextCursor); setHistory({ ...next, data: [...history.data, ...next.data] }); })}>Load earlier logins</button>}
    </section>}
  </div>;
}

// Office, 12 Dec: "never fully delete any details". Everyone removed (by the office, or
// because their bishop did not confirm in time) is kept here with all their details.
const LABELS = { name: 'Name', title: 'Title', role: 'Role', email: 'Email', phone: 'Phone', dob: 'Date of birth', gender: 'Gender', church: 'Church', denomination: 'Denomination', organization: 'Organisation', bishopName: 'Bishop', city: 'City', country: 'Country', yearOrdained: 'Year ordained', yearConsecrated: 'Year consecrated', yearAppointed: 'Year appointed' };
const statusWord = r => !r ? 'No registration' : inGoodStanding(r) ? 'In good standing' : r.status === 'unclaimed' ? 'Waiting for their bishop' : r.status === 'confirmed' ? 'Approved' : r.status === 'draft' ? 'Started, not finished' : String(r.status || '').replaceAll('_', ' ');
function RemovedAccounts({ run }) {
  const [list, setList] = useState(null), [search, setSearch] = useState(''), [open, setOpen] = useState(''), [asking, setAsking] = useState('');
  const load = (term = search) => run(async () => setList((await api.removedAccounts(term)).data));
  useEffect(() => { load(''); }, []);
  useEffect(() => { const t = setTimeout(() => list && load(search), 300); return () => clearTimeout(t); }, [search]);
  const back = person => run(async () => { await api.bringBack(person.id); setAsking(''); await load(); }, `${person.name || person.email} has been brought back.`);
  const [added, setAdded] = useState('');
  const addFile = file => run(async () => {
    setAdded('');
    let data; try { data = JSON.parse(await file.text()); } catch { throw Error('This is not a removed-accounts file.'); }
    const r = await api.importRemoved(data); setSearch(''); await load('');
    setAdded([r.added && `${r.added} brought back, waiting for their bishop to confirm them`, r.waiting && `${r.waiting} could not go back yet (see below)`, r.already && `${r.already} already on the list`, r.onSite && `${r.onSite} already on the site`].filter(Boolean).join(' · ') || 'No one new in that file.');
  });
  const waiting = list ? list.filter(p => !p.restoredAt).length : 0;
  return <section className="reg-card reg-removed" aria-label="Removed accounts">
    <div className="reg-account-toolbar"><div><h2>Removed accounts</h2><p>{list ? `${waiting} removed${list.length > waiting ? ` · ${list.length - waiting} brought back` : ''}` : 'Loading…'}</p></div><button className="reg-text" onClick={() => load()}>Refresh</button></div>
    <p className="reg-account-note">Nothing is fully deleted. When an account or registration is removed — by the office, or because a bishop did not confirm in time — a copy of all their details is kept here. Press <strong>Bring back</strong> to put it back on the site as it was.</p>
    <div className="reg-removed-file"><label className="reg-secondary">Bring back from a backup file<input type="file" accept=".json,application/json" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) addFile(f); }} /></label><span>For people removed before copies were kept. They go straight back on their own accounts, and their bishop must confirm them again.</span></div>
    {added && <p className="reg-removed-added" role="status">{added}</p>}
    <label className="reg-field">Find someone<input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Name or email address" maxLength={254} autoComplete="off" /></label>
    {list && !list.length && <p>{search ? 'No one found.' : 'No one has been removed since this was set up.'}</p>}
    {list && list.length > 0 && <div className="reg-account-table"><table><thead><tr><th>Person</th><th>Removed</th><th>Registration</th><th></th></tr></thead><tbody>{list.map(p => {
      const latest = p.registrations[0], d = latest?.data || p.profile || {};
      return <tr key={p.id} className={p.restoredAt ? 'reg-removed-back' : ''}>
        <td><strong>{p.name || 'Name not provided'}</strong><span>{p.email}</span><small>{p.role || 'Role not selected'}</small>
          <button type="button" className="reg-text" onClick={() => setOpen(open === p.id ? '' : p.id)}>{open === p.id ? 'Hide details' : 'See details'}</button>
          {open === p.id && <dl className="reg-removed-details">{Object.entries(LABELS).filter(([k]) => d[k] && typeof d[k] !== 'object').map(([k, label]) => <div key={k}><dt>{label}</dt><dd>{String(d[k])}</dd></div>)}
            {p.registrations.map(r => <div key={r.year}><dt>{r.year} registration</dt><dd>{statusWord(r)} · {paymentConfirmed(r) ? 'Paid' : 'Payment not confirmed'}{r.submittedAt ? ` · sent ${date(r.submittedAt)}` : ''}</dd></div>)}
            {p.signedUpAt && <div><dt>Account created</dt><dd>{date(p.signedUpAt)}</dd></div>}</dl>}</td>
        <td>{date(p.removedAt)}<span>{p.reason}</span><small>By {p.removedBy}</small></td>
        <td className="reg-account-status">{latest ? `${latest.year}: ${statusWord(latest)}` : 'No registration'}<span>{latest ? (paymentConfirmed(latest) ? 'Paid' : 'Payment not confirmed') : ''}</span></td>
        <td>{p.restoredAt ? <span className="reg-removed-done">Brought back {date(p.restoredAt)}</span>
          : asking === p.id ? <span className="reg-inline-confirm">Bring {p.name || 'them'} back? <button className="reg-text" onClick={() => back(p)}>Yes, bring back</button> <button className="reg-text" onClick={() => setAsking('')}>Cancel</button></span>
          : <button className="reg-secondary" onClick={() => setAsking(p.id)}>Bring back</button>}</td>
      </tr>; })}</tbody></table></div>}
  </section>;
}
