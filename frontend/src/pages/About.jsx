import { Link } from "react-router";
import { useAuth } from "../auth/AuthProvider";

const steps = [
  { number: "01", title: "Make it yours", description: "Create an account and keep your personal details up to date in one place." },
  { number: "02", title: "Sign in with confidence", description: "Use your Vaults identity to access applications connected to your account." },
  { number: "03", title: "Stay in control", description: "See recent application sign-ins and end sessions you no longer need." },
];

const accountAreas = [
  ["01", "Your profile", "Details, preferences, and photo"],
  ["02", "App activity", "Where your account was used"],
  ["03", "Session controls", "Review and revoke access"],
];

export default function About() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="min-h-[calc(100vh-4.5rem)] bg-slate-950 text-white">
      <section className="relative overflow-hidden border-b border-white/10 px-4 py-16 sm:px-6 sm:py-24 lg:px-8 lg:py-28">
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-40 h-96 w-96 rounded-full border border-orange-500/15 sm:h-[36rem] sm:w-[36rem]" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-28 h-72 w-72 rounded-full border border-orange-500/10 sm:h-[28rem] sm:w-[28rem]" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-14 lg:grid-cols-[minmax(0,1.15fr)_minmax(20rem,.85fr)] lg:gap-20">
          <div>
            <p className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.22em] text-orange-300"><span className="h-px w-8 bg-orange-500" />One place for your account</p>
            <h1 className="mt-8 max-w-3xl text-balance text-5xl font-semibold leading-[1.06] tracking-tight sm:text-6xl lg:text-7xl">
              Your digital life,<br /><span className="font-serif font-normal italic text-orange-300">within reach.</span>
            </h1>
            <p className="mt-7 max-w-xl text-base leading-8 text-slate-300 sm:text-lg">
              One Vaults account for your profile, connected app sign-ins, and the sessions you choose to keep open.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link to={isAuthenticated ? "/user" : "/auth/register"} className="inline-flex min-h-12 items-center justify-center gap-3 bg-orange-500 px-5 py-3 text-sm font-semibold hover:bg-orange-400">
                {isAuthenticated ? "Open your account" : "Create your account"}<span aria-hidden="true">↗</span>
              </Link>
              <Link to={isAuthenticated ? "/apps" : "/auth/login"} className="inline-flex min-h-12 items-center justify-center border border-white/20 px-5 py-3 text-sm font-semibold text-slate-200 hover:border-orange-400/60 hover:text-white">
                {isAuthenticated ? "View app activity" : "Sign in"}
              </Link>
            </div>
          </div>

          <div className="relative border border-white/15 bg-slate-900 p-5 shadow-2xl shadow-black/20 sm:p-7">
            <div className="absolute -left-px -top-px h-1 w-24 bg-orange-500" />
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-6">
              <div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-orange-300">Vaults / account</p><p className="mt-2 text-2xl font-semibold tracking-tight">Everything in view.</p></div>
              <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center border border-orange-500/30 bg-orange-500/10 font-serif text-3xl italic text-orange-300">V</span>
            </div>
            <div className="divide-y divide-white/10">
              {accountAreas.map(([number, title, description]) => <div key={number} className="flex gap-5 py-5">
                <span className="pt-1 font-mono text-xs text-orange-300">{number}</span>
                <div><p className="font-medium text-white">{title}</p><p className="mt-1 text-sm text-slate-400">{description}</p></div>
              </div>)}
            </div>
            <p className="border-t border-white/10 pt-5 text-xs uppercase tracking-[0.16em] text-slate-500">Your account. Your call.</p>
          </div>
        </div>
      </section>

      <section className="px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-orange-300">How it works</p>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-4xl">A simpler way to access everything</h2>
            <p className="mt-4 leading-7 text-slate-400">A clear home for your identity and the applications that use it.</p>
          </div>
          <div className="mt-10 grid border-t border-white/15 md:grid-cols-3">
            {steps.map((step) => <article key={step.number} className="border-b border-white/15 py-7 md:border-r md:px-7 md:first:pl-0 md:last:border-r-0">
              <p className="font-mono text-sm text-orange-300">{step.number} /</p>
              <h3 className="mt-7 text-xl font-semibold text-white">{step.title}</h3>
              <p className="mt-3 max-w-sm text-sm leading-7 text-slate-400">{step.description}</p>
            </article>)}
          </div>
        </div>
      </section>

      <section className="border-t border-white/10 bg-slate-900 px-4 py-12 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-xl font-serif text-2xl italic text-white sm:text-3xl">A little more clarity, every time you sign in.</p>
          <Link to={isAuthenticated ? "/user" : "/auth/register"} className="w-fit border-b border-orange-400 pb-1 text-sm font-semibold text-orange-300 hover:text-orange-200">{isAuthenticated ? "Go to your account" : "Get started"} <span aria-hidden="true">↗</span></Link>
        </div>
      </section>
    </div>
  );
}
