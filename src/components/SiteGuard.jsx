"use client";
import { useEffect, useState } from "react";
import { createRegistrationRequest } from "../registration/request.mjs";
import { openRecord, signedInCode, rememberCode } from "../registration/watch.mjs";

// Office, 3 Dec (an edited screenshot went round). No website can stop a screenshot: phones
// take them outside the browser. On every page, public or private, this:
// - makes pictures hard to save (no right-click "Save image", no dragging them out, no
//   long-press "Save to Photos" on a phone);
// - on a computer, quietly reports a screenshot key (Print Screen, Windows+Shift+S,
//   Cmd+Shift+3/4/5) when the browser sees one, with who was signed in and what was on screen;
// - blurs private pages while the person is switched away (the phone's app switcher);
// - shows a signed-in member's faint account code on public pages as well.
const live = process.env.NEXT_PUBLIC_REGISTRATION_BACKEND === "mysql";
const officePage = () => /\/admin(\/|$)/.test(location.pathname);

export default function SiteGuard() {
  const [code, setCode] = useState("");
  const [away, setAway] = useState(false);

  useEffect(() => {
    const request = createRegistrationRequest({ getDoor: () => (officePage() ? "office" : "member") });
    // Pictures: no saving, dragging or long-press menu. Text and form fields are left alone.
    const isPicture = (el) => el instanceof Element && Boolean(el.closest("img, picture, canvas, svg image, video, [data-kc-picture]"));
    const stopPicture = (event) => { if (isPicture(event.target)) event.preventDefault(); };
    document.addEventListener("contextmenu", stopPicture, true);
    document.addEventListener("dragstart", stopPicture, true);

    // Screenshot keys, when the computer lets the browser see them (it often does on Windows,
    // rarely on a Mac). Reported once per press, never shown to the person.
    let last = 0;
    const report = () => {
      if (!live || Date.now() - last < 1500) return;
      last = Date.now();
      const person = openRecord();
      request("views", { what: "screenshot", page: `${location.pathname}${location.search}`.slice(0, 300), person: person?.id, personName: person?.name }).catch(() => {});
    };
    const onKey = (event) => {
      const key = String(event.key || "").toLowerCase();
      if (key === "printscreen" || event.code === "PrintScreen") return report();
      if (event.shiftKey && event.metaKey && ["3", "4", "5", "s", "#", "$", "%"].includes(key)) return report();
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("keyup", onKey, true);

    // Private pages blur while switched away. Not while the person is inside a payment window
    // or other embedded frame on the page (that also takes focus from the page).
    let timer;
    const leave = () => { clearTimeout(timer); timer = setTimeout(() => { if (document.documentElement.dataset.kcPrivate && document.activeElement?.tagName !== "IFRAME") setAway(true); }, 0); };
    const back = () => { clearTimeout(timer); if (!document.hidden) setAway(false); };
    const onVisible = () => (document.hidden ? (document.documentElement.dataset.kcPrivate && setAway(true)) : setAway(false));
    window.addEventListener("blur", leave);
    window.addEventListener("focus", back);
    window.addEventListener("pagehide", () => document.documentElement.dataset.kcPrivate && setAway(true));
    window.addEventListener("pageshow", back);
    document.addEventListener("visibilitychange", onVisible);

    // A signed-in member's code on public pages too. Checked with the site, so a note left
    // on a shared computer after the session ended shows nothing.
    const refresh = () => setCode(signedInCode());
    window.addEventListener("kc-signed-in", refresh);
    const hinted = signedInCode();
    if (hinted && live && !officePage()) {
      request("auth/me", undefined, { timeoutMs: 4000, attempts: 1 }).then((actor) => { if (!actor?.id || actor.office) rememberCode(""); else setCode(hinted); }).catch(() => {});
    } else if (hinted && !live) setCode(hinted);

    return () => {
      document.removeEventListener("contextmenu", stopPicture, true);
      document.removeEventListener("dragstart", stopPicture, true);
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("keyup", onKey, true);
      window.removeEventListener("blur", leave);
      window.removeEventListener("focus", back);
      window.removeEventListener("pageshow", back);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("kc-signed-in", refresh);
    };
  }, []);

  useEffect(() => {
    if (away) document.documentElement.dataset.kcAway = "1";
    else delete document.documentElement.dataset.kcAway;
  }, [away]);

  return (
    <>
      {away && <div className="kc-away-cover" aria-hidden="true"><span>Kuriake Castle · private</span></div>}
      {code && <span className="kc-page-ref" aria-hidden="true">{code}</span>}
    </>
  );
}
