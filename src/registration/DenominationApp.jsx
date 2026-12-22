'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { denominationSite, denominationPeople, ministerSections, ministerDisplayTitle, churchHref } from './denomination-sites.mjs';
import { placeOf } from './model.mjs';
import PortraitImage from './PortraitImage';
import DenominationTexture from './DenominationTexture';
import LicensedMinisterNotice from './LicensedMinisterNotice';
import { StandingTick } from './GoodStandingTick';
import DenominationHome from './DenominationHome';
import { landingStyle } from './denomination-landing-styles.mjs';
import { portraitStyle } from '../runtime/portrait-framing';
import './denomination-sites.css';
import './landing-concepts.css';
import './denomination-catalog.css';
import './denomination-large-text.css';

const base = process.env.NEXT_PUBLIC_BASE_PATH || '';
const Arrow = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const SearchIcon = () => <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>;
const thumb = path => path.replace(/^(assets\/portraits)\/([^/]+)\.[^.]+$/, '$1/thumbs/$2.webp');

function useChurchRoster(site) {
  // Office, 22 Dec: visitors never see a server error here. A refresh that fails keeps the list
  // already shown; a first load that fails keeps trying by itself, and after a while says it is
  // still loading.
  const [data, setData] = useState(null), [slow, setSlow] = useState(false);
  const inFlight = useRef(false), mounted = useRef(false), failures = useRef(0), again = useRef(null), loaded = useRef(false);
  async function load() {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      // Landing pages need only their branding. Load the roster client when
      // the directory opens; the connected server remains authoritative.
      const api = await import('./client');
      const snapshot = await api.publicDirectory();
      if (!Array.isArray(snapshot.referencePeople)) {
        if (process.env.NEXT_PUBLIC_REGISTRATION_BACKEND === 'mysql') throw Error('not ready');
        snapshot.referencePeople = (await import('./public-people.json')).default;
      }
      failures.current = 0; loaded.current = true;
      if (mounted.current) { setData(snapshot); setSlow(false); }
    }
    catch {
      failures.current += 1;
      if (mounted.current && !loaded.current) {
        if (failures.current >= 3) setSlow(true);
        clearTimeout(again.current);
        again.current = setTimeout(load, Math.min(15000, 2000 * failures.current));
      }
    }
    finally { inFlight.current = false; }
  }
  useEffect(() => {
    mounted.current = true;
    load();
    const timer = setInterval(() => { if (!document.hidden) load(); }, 30000);
    window.addEventListener('focus', load);
    return () => { mounted.current = false; clearInterval(timer); clearTimeout(again.current); window.removeEventListener('focus', load); };
  }, []);
  const list = useMemo(() => data ? denominationPeople(data, site) : [], [data, site]);
  return { data, slow, list };
}

function MinisterPortrait({ person, full = false }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let live = true;
    setUrl('');
    if (!person.photo || person.standing === false) return;
    const load = () => import('./client').then(api => api.mediaUrl(person.photo)).then(value => { if (live) setUrl(value); }).catch(() => {});
    load();
    const refresh = setInterval(load, 50 * 60 * 1000);
    return () => { live = false; clearInterval(refresh); };
  }, [person.photo, person.standing]);
  const source = person.standing === false ? '' : person.photo ? url : person.image ? `${base}/${full ? person.image : thumb(person.image)}` : '';
  if (!source) return <span className="denom-portrait-placeholder" aria-label={person.standing === false ? 'Not yet confirmed' : 'Photograph not available'}><svg width="80" height="96" viewBox="0 0 80 96" fill="currentColor" aria-hidden="true"><circle cx="40" cy="27" r="18"/><path d="M7 91V76c0-20 14-30 33-30s33 10 33 30v15Z"/></svg></span>;
  const media = person.photo || person.image;
  const style = Object.fromEntries(portraitStyle(media).split(';').filter(Boolean).map(pair => pair.split(':')));
  return <PortraitImage media={media} src={source} alt={person.name} className="denom-portrait" style={style} fallbackSrc={!full && !person.photo && person.image ? `${base}/${person.image}` : undefined} />;
}
// Office, 19 Nov: everything about a minister shows on their card, as on the
// Order of Bishops pages; nothing to click. A bishop's card gives the years
// appointed, ordained and consecrated; a pastor's the year appointed (and
// ordained, for a Reverend) and their bishop.
function MinisterGrid({ list, year = '' }) {
  return <div className="denom-grid">{list.map(person => <article className="denom-person denom-person-open" key={person.id} aria-label={person.name}>
    <div className="denom-person-photo gs-host"><MinisterPortrait person={person}/><StandingTick on={person.goodStanding} year={year}/></div>
    <div className="denom-person-copy"><small>{ministerDisplayTitle(person)}</small><h3>{person.name}</h3>
      {placeOf(person) && <p>{placeOf(person)}</p>}
      {person.role === 'pastor' && person.bishop && <p className="denom-person-bishop">{person.bishopTitle || 'Bishop'} – {person.bishop}</p>}
      {(() => {
        // Office, 19 Nov: a Reverend's or Lady Reverend's year of ordination too, and a bishop's when we hold it.
        const ordained = (person.role === 'bishop' || /rev/i.test(person.title || '')) && person.yearOrdained;
        const consecrated = person.role === 'bishop' && person.yearConsecrated;
        return (person.yearAppointed || ordained || consecrated) ? <div className="denom-person-years">
          {person.yearAppointed && <span>Appointed {person.yearAppointed}</span>}
          {ordained && <span>Ordained {ordained}</span>}
          {consecrated && <span>Consecrated {consecrated}</span>}
        </div> : null;
      })()}
    </div>
  </article>)}</div>;
}
// Native disclosure + ordinary buttons retains keyboard and screen-reader access.
function FilterMenu({ label, value, options, onChange }) {
  const ref = useRef(null);
  useEffect(() => {
    const close = e => { if (ref.current && !ref.current.contains(e.target)) ref.current.open = false; };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);
  return <details className="denom-filter-menu" ref={ref} onKeyDown={e => { if (e.key === 'Escape') { ref.current.open = false; ref.current.querySelector('summary').focus(); } }}>
    <summary><span><small>{label}</small>{options.find(o => o.value === value)?.label}</span><span aria-hidden="true">⌄</span></summary>
    <div className="denom-filter-options" role="group" aria-label={label}>{options.map(option => <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => { onChange(option.value); ref.current.open = false; ref.current.querySelector('summary').focus(); }}>{option.label}<span aria-hidden="true">{value === option.value ? '✓' : ''}</span></button>)}</div>
  </details>;
}
function DirectoryFilters({ site, filter, cities, update, reset }) {
  const cityOptions = [{ value: '', label: 'All cities' }, ...cities.map(city => ({ value: city, label: city }))];
  const genders = [{ value: '', label: 'Everyone' }, { value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }];
  const active = Boolean(filter.q || filter.city || filter.gender);
  const search = <label className="denom-search"><span className="denom-field-label">Search ministers</span><div><SearchIcon/><input type="search" placeholder={site === 'gochurch' ? 'WHO ARE YOU LOOKING FOR?' : site === 'pleasantsurprisechurchinternational' ? 'A name, a city, a familiar face…' : 'Search by name or location'} value={filter.q} onChange={e => update('q', e.target.value)}/></div></label>;
  const city = <label className="denom-select"><span className="denom-field-label">City</span><select value={filter.city} onChange={e => update('city', e.target.value)}>{cityOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>;
  const gender = <label className="denom-select"><span className="denom-field-label">Male / female</span><select value={filter.gender} onChange={e => update('gender', e.target.value)}>{genders.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>;
  return <div className={`denom-filters ${active ? 'has-filters' : ''}`}>
    {search}
    {site === 'pleasantsurprisechurchinternational' ? <><FilterMenu label="City" value={filter.city} options={cityOptions} onChange={v => update('city', v)}/><FilterMenu label="Male / female" value={filter.gender} options={genders} onChange={v => update('gender', v)}/></> : site === 'gochurch' ? <details className="go-filter-drawer" open><summary>Refine your search <span aria-hidden="true">+</span></summary><div>{city}<div className="denom-gender"><span className="denom-field-label">Male / female</span><div role="group" aria-label="Male / female">{genders.map(o => <button type="button" key={o.value} aria-pressed={filter.gender === o.value} onClick={() => update('gender', o.value)}>{o.label}</button>)}</div></div></div></details> : <>{city}{gender}</>}
    {active && <button className="denom-clear" type="button" onClick={reset}>Clear filters ×</button>}
  </div>;
}
function DenominationDirectory({ site }) {
  const { data, slow, list } = useChurchRoster(site);
  const [filter, setFilter] = useState({ q: '', city: '', gender: '' }), [limit, setLimit] = useState(48);
  const sections = useMemo(() => ministerSections(list, filter), [list, filter]);
  const cities = useMemo(() => [...new Set(list.map(p => p.city).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [list]);
  const ordered = [...sections.bishops, ...sections.pastors];
  const config = denominationSite(site);
  // A simple directory (asked for by the church) lists everyone with no search, filters or counts.
  const simple = Boolean(config.simpleDirectory);
  // Office, 20 Nov: the total is on the title's last line, not beside each section.
  // Office, 20 Nov: the church's total as the title's last line ("49 Bishops and Pastors"),
  // in place of the numbers beside Bishops and Pastors.
  const total = list.length;
  const totalLine = data && total > 0 ? <strong className="denom-title-total"><b>{total.toLocaleString()}</b> <i>{total === 1 ? 'Bishop or Pastor' : 'Bishops and Pastors'}</i></strong> : null;
  const update = (key, value) => { setFilter(f => ({ ...f, [key]: value })); setLimit(48); };
  const reset = () => { setFilter({ q: '', city: '', gender: '' }); setLimit(48); };
  return <main className="denom-directory">
    <div className="denom-directory-heading"><div>{config.namedHeading
      ? <div className="denom-named-title">{config.logoHeading && config.logo && <a href={churchHref(site, '', base)} className="denom-named-logo" aria-label={`${config.name} home`}><img src={`${base}/${config.logo}`} alt="" style={config.logoScale ? { width: `${config.logoScale * 100}%`, height: `${config.logoScale * 100}%`, margin: "auto", borderRadius: 0 } : undefined}/></a>}<h1 className="denom-named-heading"><span>{config.name}</span><span>{config.directoryHeading}</span>{totalLine}</h1></div>
      : <><p className="denom-kicker">LICENSED BISHOPS & PASTORS</p><h1>{config.directoryHeading}{totalLine}</h1></>}</div></div>
    {!simple && <DirectoryFilters site={config.visualStyle || site} filter={filter} cities={cities} update={update} reset={reset}/>}
    {!data && <div className="denom-loading" role="status">{slow ? 'Still loading the ministers… This can take a moment. The page will update by itself.' : 'Loading ministers…'}</div>}
    {data && <>
      {sections.bishops.length > 0 && <section className="denom-minister-section" aria-label="Bishops"><h2>{sections.bishops.length === 1 ? 'Bishop' : 'Bishops'}</h2><MinisterGrid list={sections.bishops} year={data.year}/></section>}
      {sections.pastors.length > 0 && <section className="denom-minister-section" aria-label="Pastors"><h2>{sections.pastors.length === 1 ? 'Pastor' : 'Pastors'}</h2><MinisterGrid list={sections.pastors.slice(0, limit)} year={data.year}/>{sections.pastors.length > limit && <button type="button" className="denom-nav-button denom-more" onClick={() => setLimit(n => n + 48)}>Show more pastors <Arrow/></button>}</section>}
      {!ordered.length && <div className="denom-loading"><h2>{filter.q || filter.city || filter.gender ? 'No ministers match' : 'No ministers listed'}</h2><p>{filter.q || filter.city || filter.gender ? 'Try another name or clear the filters.' : 'There are currently no ministers listed for this denomination.'}</p>{(filter.q || filter.city || filter.gender) && <button type="button" className="denom-nav-button" onClick={reset}>Clear filters</button>}</div>}
    </>}
    <LicensedMinisterNotice open={config.openLicenseNotice}/>
  </main>;
}
export default function DenominationApp({ site, browse = false }) {
  const config = denominationSite(site);
  const landing = landingStyle(config?.homeLayout);
  const [paused, setPaused] = useState(false), [concept, setConcept] = useState(config?.homeConcept || 1);
  useEffect(() => { setPaused(matchMedia('(prefers-reduced-motion: reduce)').matches); const choice = Number(new URLSearchParams(window.location.search).get('concept')); if ([1, 2, 3].includes(choice)) setConcept(choice); }, []);
  if (!config) return null;
  return <div data-landing-style={!browse ? landing?.id : undefined} data-landing-tone={!browse && landing?.dark ? 'dark' : undefined} className={`denom-site denom-${config.visualStyle || site} ${config.homeLayout ? 'denom-catalog-site' : ''} ${browse ? 'denom-is-directory' : `denom-is-home denom-concept-${concept}`} ${paused ? 'denom-motion-paused' : ''} ${config.largeText ? 'denom-large-text' : ''}`} style={{ '--brand': config.accent, '--denom-accent': !browse && (landing?.dark || (site === 'gochurch' && concept !== 2) || (site === 'lighthousechapelinternational' && concept === 3)) ? '#d5b56c' : config.accent }}>
    {browse && <><DenominationTexture site={config.visualStyle || site} paused={paused}/>
    {config.logo && <div className="denom-watermark" aria-hidden="true"><img className="denom-watermark-main" src={`${base}/${config.logo}`} alt=""/><img className="denom-watermark-secondary" src={`${base}/${config.logo}`} alt=""/></div>}</>}
    {/* logoHeading: the logo moves into the page heading, leaving the header with only Sign in. */}
    <header className={`denom-header ${config.logoHeading ? 'denom-header-minimal' : ''}`}>{!config.logoHeading && <a href={churchHref(site, '', base)} className="denom-brand" aria-label={`${config.name} home`}>{config.logo && <img src={`${base}/${config.logo}`} alt=""/>}<span>{config.shortName}{config.subtitle && <small>{config.subtitle}</small>}</span></a>}<div className="denom-header-actions">{!config.logoHeading && <span className="denom-header-label">MINISTERIAL DIRECTORY</span>}<a className="denom-signin" href={`${churchHref(site, 'signup', base)}#signin`}>Sign in</a><a className="denom-signin denom-signup" href={churchHref(site, 'signup', base)}>Sign up</a></div></header>
    {browse ? <DenominationDirectory site={site}/> : <DenominationHome site={site} concept={concept}/>}
    <footer className="denom-footer"><span>{config.name}</span><div><a href={`${base}/privacy/`}>Privacy</a><a href={`${base}/terms/`}>Terms</a><a href={`${base}/declaration/`}>Declaration</a><button type="button" onClick={() => setPaused(p => !p)} aria-pressed={paused} aria-label={paused ? 'Play background animation' : 'Pause background animation'}>{paused ? '▷' : 'Ⅱ'}<span>{paused ? 'Play motion' : 'Pause motion'}</span></button></div></footer>
  </div>;
}
