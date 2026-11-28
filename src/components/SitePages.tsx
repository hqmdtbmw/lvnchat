import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ArrowUpRight, BarChart3, BookOpen, CircleHelp, Film, ShieldCheck, Users } from "lucide-react";
import { createUserWithEmailAndPassword, EmailAuthProvider, linkWithCredential, onAuthStateChanged, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signOut, type User } from "firebase/auth";
import { collection, doc, getCount, getDoc, query, Timestamp, where } from "firebase/firestore/lite";
import { auth, database, recordPlatformVisit, usageAllowed, usagePreference } from "../core/firebaseClient";
import { cloudEnabled } from "../core/deployment";
import "./sitePages.css";

export function SitePages({ page }: { page: string }) {
  const active = page === "account" ? "Account" : page === "admin" ? "Admin" : page === "privacy" ? "Privacy" : "Help";
  return <div className="site-shell">
    <header className="site-nav">
      <a className="site-brand" href="/" aria-label="LvnChat Studio"><img src="/lvnchat.svg" width={37} height={37} alt="" />lvnchat.</a>
      <nav aria-label="LvnChat">
        <a href="/help" aria-current={active === "Help" && page === "help" ? "page" : undefined}>Help</a>
        <a href="/account" aria-current={active === "Account" ? "page" : undefined}>Account</a>
        <a className="site-launch" href="/">Open Studio <ArrowUpRight size={15} /></a>
      </nav>
    </header>
    <main className="site-main" id="main">
      {page === "account" ? <Account /> : page === "admin" ? <Admin /> : page === "privacy" ? <Privacy /> : page === "help" ? <Help /> : <PageHeading icon={<CircleHelp />} title="This page isn’t here" text="Check the link or go back to Studio." />}
    </main>
    <footer className="site-footer"><span>LvnChat Studio</span><nav aria-label="Product information"><a href="/help">Help</a><a href="/privacy">Privacy</a><a href="/account">Account</a><a href="/admin">Admin</a></nav></footer>
  </div>;
}

function PageHeading({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return <div className="site-heading"><div className="site-icon">{icon}</div><h1>{title}</h1><p>{text}</p></div>;
}

function Help() {
  return <>
    <PageHeading icon={<BookOpen />} title="LvnChat Help" text="Create, rehearse, and share chat stories." />
    <div className="site-grid">
      <article><h2>Set the scene</h2><p>Choose Make a story. Add your premise and cast, choose who holds the phone, and start with a direct chat or group. Change the phone owner to see the story from another perspective.</p></article>
      <article><h2>Edit in the preview</h2><p>Right-click a message for actions, or use the conversation menu to add a message. In the preview, Ctrl or Command + Shift + Enter opens the message editor.</p></article>
      <article><h2>Make an episode</h2><p>Add chats to Episode Studio, set up choices, then rehearse the path you want to export. To share a link, sign in and create a private review version first.</p></article>
      <article><h2>Export or back up</h2><p>Use Export for screenshots and video. Use the story library to download a project backup you can reimport on another device.</p></article>
    </div>
  </>;
}

function Privacy() {
  const [allowed, setAllowed] = useState(usageAllowed);
  return <>
    <PageHeading icon={<ShieldCheck />} title="Privacy and usage data" text="Choose whether to share basic usage with LvnChat." />
    <div className="site-grid">
      <article><h2>Basic usage</h2><p>If you opt in, Firebase records a visitor ID and when it visited. Public episode stats include starts, scene entries, choices, and endings. Private review activity and text typed by viewers are excluded.</p>
        <label className="site-toggle"><input type="checkbox" checked={allowed} onChange={event => {
          const enabled = event.currentTarget.checked;
          localStorage.setItem(usagePreference, enabled ? "yes" : "no");
          setAllowed(enabled);
          if (enabled) void recordPlatformVisit().catch(() => undefined);
        }} /> Share basic usage on this browser</label>
      </article>
      <article><h2>Stories and accounts</h2><p>Studio saves drafts in this browser. Firebase stores account details and the versions you choose to publish or share as private reviews. Anyone with a private review link can open that version.</p></article>
      <article><h2>AI providers</h2><p>When you generate dialogue or voices using a connected provider, LvnChat sends it the relevant prompt and story context. Manage your provider keys from Studio Settings.</p></article>
    </div>
  </>;
}

function useAccount() {
  const [account, setAccount] = useState<User | null>();
  useEffect(() => cloudEnabled ? onAuthStateChanged(auth, setAccount) : undefined, []);
  return account;
}

function Account() {
  const account = useAccount();
  const [mode, setMode] = useState<"signin" | "create" | "reset">("signin");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(false);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setStatus("");
    try { await work(); }
    catch (error) {
      const code = typeof error === "object" && error && "code" in error ? error.code : "";
      setStatus(code === "auth/too-many-requests" ? "Too many requests. Try again later." : "The request could not be completed. Check your details or reset your password.");
    } finally { setBusy(false); }
  };
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email")).trim();
    const password = String(form.get("password") || "");
    void run(async () => {
      if (mode === "reset") {
        await sendPasswordResetEmail(auth, email);
        setStatus("If an account exists, check that inbox for a reset link.");
        return;
      }
      if (mode === "create") {
        const credential = auth.currentUser?.isAnonymous
          ? await linkWithCredential(auth.currentUser, EmailAuthProvider.credential(email, password))
          : await createUserWithEmailAndPassword(auth, email, password);
        await sendEmailVerification(credential.user);
        setStatus("Check your inbox for a verification link.");
        return;
      }
      await signInWithEmailAndPassword(auth, email, password);
    });
  }
  const enabled = account && !account.isAnonymous;
  return <>
    <PageHeading icon={<Users />} title="Your account" text="Sign in to save release versions and publish episodes." />
    {!cloudEnabled ? <article>Open the Firebase-hosted Studio to manage your account.</article> : account === undefined ? <p role="status">Checking your account…</p> :
      <article className="site-form">
        {enabled ? <>
          <h2>{account.email}</h2>
          <p>{account.emailVerified || verified ? "Email verified. You can publish episodes from Studio." : "Verify your email before publishing."}</p>
          {!(account.emailVerified || verified) && <div className="site-actions">
            <button disabled={busy} onClick={() => void run(async () => { await sendEmailVerification(account); setStatus("Verification email sent."); })}>Send verification email</button>
            <button disabled={busy} onClick={() => void run(async () => { await account.reload(); await account.getIdToken(true); setVerified(account.emailVerified); if (!account.emailVerified) setStatus("Open the verification link in your inbox, then check again."); })}>Check verification</button>
          </div>}
          <div className="site-actions"><a href="/">Open Studio</a><button disabled={busy} onClick={() => void run(async () => { await signOut(auth); setVerified(false); })}>Sign out</button></div>
        </> : <>
          <div className="site-tabs" aria-label="Account action">
            {(["signin", "create", "reset"] as const).map(item => <button type="button" key={item} aria-pressed={mode === item} onClick={() => { setMode(item); setStatus(""); }}>{item === "signin" ? "Sign in" : item === "create" ? "Create account" : "Reset password"}</button>)}
          </div>
          <form onSubmit={submit}>
            <label>Email address<input name="email" type="email" autoComplete="email" required /></label>
            {mode !== "reset" && <label>Password<input name="password" type="password" autoComplete={mode === "create" ? "new-password" : "current-password"} minLength={mode === "create" ? 8 : undefined} required /></label>}
            <button type="submit" className="site-primary" disabled={busy}>{mode === "signin" ? "Sign in" : mode === "create" ? "Create account" : "Send reset link"}</button>
          </form>
        </>}
        {status && <p role="status">{status}</p>}
      </article>}
  </>;
}

type Stats = { total: number; day: number; week: number; month: number; releases: number; public: number };
function Admin() {
  const account = useAccount();
  const [stats, setStats] = useState<Stats>();
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!account || account.isAnonymous) return;
    let current = true;
    const load = async () => {
      setError("");
      const allowed = await getDoc(doc(database, "platformAdmins", account.uid));
      if (!allowed.exists() || allowed.get("active") !== true) throw new Error("This account doesn’t have admin access.");
      const usage = collection(database, "platformUsage");
      const count = getCount;
      const active = (days: number) => count(query(usage, where("last", ">=", Timestamp.fromMillis(Date.now() - days * 86_400_000))));
      const [total, day, week, month, releases, live] = await Promise.all([
        count(usage), active(1), active(7), active(30), count(collection(database, "cloudReleases")), count(collection(database, "liveEpisodes")),
      ]);
      if (current) setStats({ total: total.data().count, day: day.data().count, week: week.data().count, month: month.data().count, releases: releases.data().count, public: live.data().count });
    };
    void load().catch(reason => { if (current) setError(reason instanceof Error && reason.message.includes("admin access") ? reason.message : "Admin data is unavailable for this account."); });
    return () => { current = false; };
  }, [account, reload]);
  return <>
    <PageHeading icon={<BarChart3 />} title="Studio admin" text="Platform usage and release activity." />
    {!cloudEnabled ? <article>Open the Firebase-hosted Studio to view the dashboard.</article> : account === undefined ? <p role="status">Checking access…</p> : !account || account.isAnonymous ? <article><a href="/account">Sign in with your admin account <ArrowUpRight size={15} /></a></article> :
      error ? <article role="alert">{error}</article> : !stats ? <p role="status">Loading metrics…</p> : <>
        <div className="site-metrics">
          {[["Last 24 hours", stats.day], ["Last 7 days", stats.week], ["Last 30 days", stats.month], ["Total visitor IDs", stats.total]].map(([label, count]) => <article key={label}><Users size={17} /><strong>{Number(count).toLocaleString()}</strong><h2>{label}</h2></article>)}
          <article><Film size={17} /><strong>{stats.releases.toLocaleString()}</strong><h2>Releases created</h2></article>
          <article><Film size={17} /><strong>{stats.public.toLocaleString()}</strong><h2>Public episodes</h2></article>
        </div>
        <div className="site-dashboard-footer"><p>Visitor counts include browsers that share basic usage. One person can use several devices.</p><button onClick={() => setReload(value => value + 1)}>Refresh</button></div>
      </>}
  </>;
}
