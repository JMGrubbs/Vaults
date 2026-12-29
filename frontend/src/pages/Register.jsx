import { useState } from "react";
import { Link, Navigate } from "react-router";
import { useAuth } from "../auth/AuthProvider";

export default function CreateUser() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const { createUser, isAuthenticated, authError } = useAuth();

  if (isAuthenticated) return <Navigate to="/user" replace />;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setIsLoading(true);
    try {
      const result = await createUser({ email, password });
      if (!result.ok) setError(result.error);
    } finally {
      setIsLoading(false);
    }
  };

  const displayedError = error || authError;

  return (
    <main className="flex min-h-[calc(100vh-4.5rem)] items-center justify-center px-4 py-12 sm:px-6">
      <section className="w-full max-w-md border border-white/10 border-t-4 border-t-orange-500 bg-slate-900/80 p-7 shadow-2xl shadow-black/20 sm:p-9">
        <div className="mb-8"><p className="text-xs font-semibold uppercase tracking-[0.18em] text-orange-300">Vaults account</p><h1 className="mt-3 text-3xl font-semibold tracking-tight text-white">Create your account</h1><p className="mt-2 text-sm text-slate-400">One identity for your connected applications.</p></div>
        <form onSubmit={handleSubmit} className="space-y-5">
          {displayedError && <div role="alert" className="border border-rose-400/25 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">{displayedError}</div>}
          <div><label htmlFor="email" className="mb-2 block text-sm font-medium text-slate-300">Email</label><input id="email" name="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required className="w-full border border-white/15 bg-slate-950 px-3.5 py-3 text-sm text-white placeholder:text-slate-600 focus:border-orange-400 focus:outline-none" placeholder="you@example.com" /></div>
          <div><label htmlFor="password" className="mb-2 block text-sm font-medium text-slate-300">Password</label><input id="password" name="password" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required className="w-full border border-white/15 bg-slate-950 px-3.5 py-3 text-sm text-white placeholder:text-slate-600 focus:border-orange-400 focus:outline-none" placeholder="At least 8 characters" /><p className="mt-2 text-xs text-slate-500">Use at least 8 characters with a mix of letters, numbers, and symbols.</p></div>
          <div><label htmlFor="confirmPassword" className="mb-2 block text-sm font-medium text-slate-300">Confirm password</label><input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required className="w-full border border-white/15 bg-slate-950 px-3.5 py-3 text-sm text-white placeholder:text-slate-600 focus:border-orange-400 focus:outline-none" placeholder="Repeat your password" /></div>
          <button type="submit" disabled={isLoading} className="w-full bg-orange-500 px-4 py-3 text-sm font-semibold text-white hover:bg-orange-400 disabled:cursor-wait disabled:opacity-60">{isLoading ? "Creating account…" : "Create account"}</button>
        </form>
        <p className="mt-7 text-sm text-slate-500">Already registered? <Link to="/auth/login" className="font-medium text-orange-300 hover:text-orange-200">Sign in</Link></p>
      </section>
    </main>
  );
}
