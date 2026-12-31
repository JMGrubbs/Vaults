import { useState } from "react";
import { Link, Navigate } from "react-router";
import { useAuth } from "../auth/AuthProvider";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const { login, isAuthenticated, authError } = useAuth();

  if (isAuthenticated) return <Navigate to="/user" replace />;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setIsLoading(true);
    try {
      const result = await login({ email, password });
      if (!result.ok) setError(result.error);
    } finally {
      setIsLoading(false);
    }
  };

  const displayedError = error || authError;

  return (
    <main className="flex min-h-[calc(100vh-4.5rem)] items-center justify-center px-4 py-12 sm:px-6">
      <section className="w-full max-w-md rounded-2xl border border-white/10 bg-stone-900/80 p-7 shadow-lg shadow-black/10 sm:p-9">
        <div className="mb-8"><p className="text-xs font-semibold uppercase tracking-[0.18em] text-orange-300">Vaults account</p><h1 className="mt-3 text-3xl font-semibold tracking-tight text-white">Sign in</h1><p className="mt-2 text-sm text-stone-400">Use your Vaults account to continue.</p></div>
        <form onSubmit={handleSubmit} className="space-y-5">
          {displayedError && <div role="alert" className="border border-rose-400/25 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">{displayedError}</div>}
          <div><label htmlFor="email" className="mb-2 block text-sm font-medium text-stone-300">Email</label><input id="email" name="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required className="w-full border border-white/15 rounded-lg bg-stone-950 px-3.5 py-3 text-sm text-white placeholder:text-stone-400 focus:border-orange-400" placeholder="you@example.com" /></div>
          <div><label htmlFor="password" className="mb-2 block text-sm font-medium text-stone-300">Password</label><input id="password" name="password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required className="w-full border border-white/15 rounded-lg bg-stone-950 px-3.5 py-3 text-sm text-white placeholder:text-stone-400 focus:border-orange-400" placeholder="Your password" /></div>
          <button type="submit" disabled={isLoading} className="w-full rounded-lg bg-orange-700 px-4 py-3 text-sm font-semibold text-white hover:bg-orange-800 disabled:cursor-wait disabled:opacity-60">{isLoading ? "Signing in…" : "Sign in"}</button>
        </form>
        <p className="mt-7 text-sm text-stone-500">New to Vaults? <Link to="/auth/register" className="font-medium text-orange-300 hover:text-orange-200">Create an account</Link></p>
      </section>
    </main>
  );
}
