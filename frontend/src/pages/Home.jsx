import { Link } from "react-router";
import { useAuth } from "../auth/AuthProvider";

export default function Home() {
  const { user } = useAuth();
  const username = typeof user === "string" ? user : user?.username;

  return (
    <main className="min-h-[calc(100vh-4.5rem)] px-4 py-12 sm:px-6 sm:py-20">
      <div className="mx-auto max-w-5xl">
        <section className="border border-white/10 bg-stone-900/70 p-8 shadow-lg shadow-black/10 sm:p-12">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-orange-300">Account overview</p>
          <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-tight text-white sm:text-6xl">Your identity, in one place.</h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-stone-400">Welcome back{username ? `, ${username}` : ""}. Review your profile and connected applications from a single account portal.</p>
          <div className="mt-8 flex flex-wrap gap-3"><Link to="/user" className="rounded-lg bg-orange-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-800">View profile</Link><Link to="/apps" className="border border-white/15 px-4 py-2.5 text-sm font-semibold text-stone-200 hover:border-orange-300/50 hover:bg-orange-400/10">View connected apps</Link></div>
        </section>
        <section className="mt-5 grid gap-5 sm:grid-cols-2">
          <article className="border border-white/10 bg-stone-900/50 p-6"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-stone-500">Session</p><h2 className="mt-3 text-lg font-semibold text-white">Secure sign-in active</h2><p className="mt-2 text-sm leading-6 text-stone-400">Your browser session is protected by an HttpOnly cookie and can be revoked at any time.</p></article>
          <article className="border border-white/10 bg-stone-900/50 p-6"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-stone-500">Connected services</p><h2 className="mt-3 text-lg font-semibold text-white">Keep access in view</h2><p className="mt-2 text-sm leading-6 text-stone-400">Review the applications associated with your account and the data they can access.</p></article>
        </section>
      </div>
    </main>
  );
}
