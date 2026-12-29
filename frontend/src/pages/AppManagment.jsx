import { useEffect, useMemo, useRef, useState } from "react";
import { accountError, endAppSessions, getAppSessions } from "../services/Account";
import { useAuth } from "../auth/AuthProvider";

function appName(origin) {
  if (!origin) return "Unattributed application";
  try { return new URL(origin).host; } catch { return origin; }
}

function formatDate(value, preferences) {
  return new Intl.DateTimeFormat(preferences.language, {
    dateStyle: "medium", timeStyle: "short", timeZone: preferences.time_zone,
  }).format(new Date(value));
}

function AppCard({ app, view, onOpen, preferences }) {
  const active = app.active_sessions > 0;
  return <button type="button" onClick={(event) => onOpen(app.origin, event.currentTarget)}
    className={`${view === "grid" ? "min-h-48 flex-col items-start" : "items-center"} flex w-full gap-4 rounded-xl border border-white/10 bg-slate-900 p-5 text-left hover:border-orange-400/50 focus-visible:outline-2 focus-visible:outline-orange-400`}>
    <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-orange-400/10 text-sm font-semibold text-orange-200">{appName(app.origin).slice(0, 2).toUpperCase()}</span>
    <span className="min-w-0 flex-1">
      <span className="block break-all font-semibold text-white">{appName(app.origin)}</span>
      <span className="mt-1 block break-all text-xs text-slate-500">{app.origin || "The sign-in request did not include an Origin header."}</span>
      <span className="mt-3 block text-xs text-slate-400">Last sign-in {formatDate(app.last_sign_in, preferences)}</span>
    </span>
    <span className={`${active ? "border-emerald-400/20 text-emerald-300" : "border-white/15 text-slate-400"} shrink-0 rounded-full border px-2.5 py-1 text-xs`}>
      {active ? `${app.active_sessions} active` : "No active sessions"}
    </span>
  </button>;
}

function AppDetails({ app, onClose, onEnd, preferences }) {
  const closeRef = useRef(null);
  const [ending, setEnding] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  const handleKeyDown = (event) => {
    if (event.key === "Escape") onClose();
    if (event.key !== "Tab") return;
    const focusable = [...event.currentTarget.querySelectorAll("button:not([disabled])")];
    const first = focusable[0];
    const last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  };

  const endSessions = async () => {
    setEnding(true);
    setError("");
    try {
      const result = await onEnd(app.origin);
      setSuccess(`${result.sessions_ended} session(s) ended.`);
    } catch (failure) {
      setError(accountError(failure, "Sessions could not be ended."));
    } finally {
      setEnding(false);
    }
  };

  return <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="app-details-title" onKeyDown={handleKeyDown}>
    <button type="button" onClick={onClose} aria-label="Close app details" className="absolute inset-0 bg-slate-950/75" />
    <aside className="relative h-full w-full max-w-lg overflow-y-auto border-l border-white/10 bg-slate-900 p-6 text-left shadow-2xl sm:p-8">
      <div className="flex items-center justify-between gap-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-orange-300">Application sign-ins</p>
        <button ref={closeRef} type="button" onClick={onClose} className="rounded-lg border border-white/15 px-3 py-1.5 text-sm text-slate-200">Close</button>
      </div>
      <h2 id="app-details-title" className="mt-6 break-all text-2xl font-semibold text-white">{appName(app.origin)}</h2>
      <p className="mt-2 break-all text-sm text-slate-400">{app.origin || "No Origin header was supplied with these sign-ins. The application cannot be identified more precisely."}</p>
      <dl className="mt-6 grid grid-cols-2 gap-3">
        <div className="rounded-lg border border-white/10 p-4"><dt className="text-xs text-slate-500">Total sign-ins</dt><dd className="mt-1 text-xl font-semibold text-white">{app.sign_in_count}</dd></div>
        <div className="rounded-lg border border-white/10 p-4"><dt className="text-xs text-slate-500">Active sessions</dt><dd className="mt-1 text-xl font-semibold text-white">{app.active_sessions}</dd></div>
      </dl>
      <section className="mt-8" aria-labelledby="recent-signins-title">
        <h3 id="recent-signins-title" className="font-semibold text-white">Recent sign-ins</h3>
        <ul className="mt-3 divide-y divide-white/10 rounded-lg border border-white/10">{app.recent_sign_ins.map((date, index) =>
          <li key={`${date}-${index}`} className="px-4 py-3 text-sm text-slate-300">{formatDate(date, preferences)}</li>
        )}</ul>
      </section>
      <p className="mt-6 text-xs leading-5 text-slate-500">Ending sessions revokes tokens issued by Vaults for this origin. It does not delete data held by the application or prevent a new sign-in with your credentials.</p>
      {error && <p role="alert" className="mt-4 text-sm text-rose-300">{error}</p>}
      {success && <p role="status" className="mt-4 text-sm text-emerald-300">{success}</p>}
      <button type="button" onClick={endSessions} disabled={ending || app.active_sessions === 0}
        className="mt-6 w-full rounded-lg border border-rose-400/30 px-4 py-3 text-sm font-semibold text-rose-200 hover:bg-rose-400/10 disabled:cursor-not-allowed disabled:opacity-50">
        {ending ? "Ending sessions…" : "End active sessions"}
      </button>
    </aside>
  </div>;
}

export default function AppManagment() {
  const { accountPreferences } = useAuth();
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All apps");
  const [view, setView] = useState("grid");
  const [selectedOrigin, setSelectedOrigin] = useState(undefined);
  const openerRef = useRef(null);
  const selected = selectedOrigin === undefined ? null : apps.find((app) => app.origin === selectedOrigin);

  const openDetails = (origin, element) => {
    openerRef.current = element;
    setSelectedOrigin(origin);
  };

  const closeDetails = () => {
    setSelectedOrigin(undefined);
    queueMicrotask(() => openerRef.current?.focus());
  };

  const loadApps = async (config = {}) => {
    const data = await getAppSessions(config);
    setApps(data);
    setError("");
    return data;
  };

  useEffect(() => {
    const controller = new AbortController();
    getAppSessions({ signal: controller.signal })
      .then(setApps)
      .catch((failure) => {
        if (failure?.code !== "ERR_CANCELED") setError(accountError(failure, "Application activity could not be loaded."));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  const visibleApps = useMemo(() => apps.filter((app) => {
    const matchesQuery = `${appName(app.origin)} ${app.origin || ""}`.toLowerCase().includes(query.trim().toLowerCase());
    const matchesFilter = filter === "All apps" || (filter === "Active sessions" ? app.active_sessions > 0 : app.active_sessions === 0);
    return matchesQuery && matchesFilter;
  }), [apps, query, filter]);
  const activeCount = apps.reduce((count, app) => count + app.active_sessions, 0);

  const endSessions = async (origin) => {
    const result = await endAppSessions(origin);
    await loadApps();
    return result;
  };

  return <div className="min-h-[calc(100vh-4rem)] bg-slate-950 text-white">
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <header className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-orange-300">Your account activity</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight">Apps &amp; data</h1>
        <p className="mt-3 text-sm leading-6 text-slate-400">Review applications that signed in with Vaults and end active sessions you no longer need.</p>
      </header>
      <section aria-label="Application activity overview" className="mt-8 grid gap-3 sm:grid-cols-3">
        {[["Applications seen", apps.length], ["Recorded sign-ins", apps.reduce((count, app) => count + app.sign_in_count, 0)], ["Active sessions", activeCount]].map(([label, value]) =>
          <div key={label} className="border border-white/10 border-l-2 border-l-orange-500 bg-slate-900 p-5"><p className="text-xs uppercase tracking-wider text-slate-500">{label}</p><p className="mt-2 text-3xl font-semibold text-white">{loading ? "…" : value}</p></div>
        )}
      </section>
      {error && <div role="alert" className="mt-6 rounded-lg border border-rose-400/30 bg-rose-400/10 p-4 text-sm text-rose-200">{error} <button type="button" onClick={() => loadApps().catch((failure) => setError(accountError(failure, "Application activity could not be loaded.")))} className="ml-2 underline">Retry</button></div>}
      <section className="mt-10" aria-labelledby="apps-title">
        <div className="flex flex-col gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div><h2 id="apps-title" className="text-xl font-semibold">Application sign-ins</h2><p className="mt-1 text-sm text-slate-500">{visibleApps.length} of {apps.length} applications shown</p></div>
          <div className="flex gap-2"><label className="text-sm text-slate-400"><span className="sr-only">Search apps</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search apps" className="h-10 w-full rounded-lg border border-white/15 bg-slate-900 px-3 text-white placeholder:text-slate-500 sm:w-52" /></label>
            <div className="flex rounded-lg border border-white/15 p-1">{["grid", "list"].map((option) => <button key={option} type="button" aria-label={`${option} view`} aria-pressed={view === option} onClick={() => setView(option)} className={`${view === option ? "bg-white/10 text-white" : "text-slate-400"} rounded px-2.5 py-1 text-xs capitalize`}>{option}</button>)}</div>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">{["All apps", "Active sessions", "Signed out"].map((item) => <button key={item} type="button" aria-pressed={filter === item} onClick={() => setFilter(item)} className={`${filter === item ? "border-orange-400/40 bg-orange-400/10 text-orange-200" : "border-white/10 text-slate-400"} rounded-full border px-3 py-1.5 text-xs`}>{item}</button>)}</div>
        {loading ? <p role="status" className="mt-6 text-sm text-slate-400">Loading application activity…</p> : visibleApps.length ?
          <div className={`${view === "grid" ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3" : "space-y-3"} mt-5`}>{visibleApps.map((app) => <AppCard key={app.origin ?? "unknown"} app={app} view={view} onOpen={openDetails} preferences={accountPreferences} />)}</div> :
          <div className="mt-5 rounded-xl border border-dashed border-white/15 px-6 py-12 text-center"><p className="text-slate-300">{apps.length ? "No apps match your filters." : "No application sign-ins recorded yet."}</p>{apps.length > 0 && <button type="button" onClick={() => { setQuery(""); setFilter("All apps"); }} className="mt-4 text-sm text-orange-300 underline">Clear filters</button>}</div>}
      </section>
      <p className="mt-8 max-w-2xl text-xs leading-5 text-slate-500">Application names come from the Origin header supplied at sign-in. Sign-ins without that header are shown as unattributed. Historical sign-ins recorded before session tracking cannot be ended here.</p>
    </main>
    {selected && <AppDetails key={selectedOrigin ?? "unknown"} app={selected} onClose={closeDetails} onEnd={endSessions} preferences={accountPreferences} />}
  </div>;
}
