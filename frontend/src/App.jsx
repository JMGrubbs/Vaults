import { Link, Navigate, Route, Routes } from "react-router";
import { useAuth } from "./auth/AuthProvider";
import ProtectedRoute from "./components/ProtectedRoute";
import UserLayout from "./layouts/UserLayout";
import Login from "./pages/Login";
import About from "./pages/About";
import Home from "./pages/Home";
import RegisterUser from "./pages/Register";
import Unauthorized from "./pages/Unauthorized";
import UserPage from "./pages/UserPage";
import AppManagment from "./pages/AppManagment";

function ServiceError({ message }) {
  return (
    <main className="flex min-h-[calc(100vh-4.5rem)] items-center justify-center px-6 py-16">
      <section className="w-full max-w-lg border border-rose-400/20 bg-slate-900/80 p-8 text-left shadow-2xl shadow-black/20">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-rose-300">Configuration error</p>
        <h1 className="mt-3 text-2xl font-semibold text-white">The account service is unavailable</h1>
        <p className="mt-3 text-sm leading-6 text-slate-400">{message}</p>
      </section>
    </main>
  );
}

export default function App() {
  const { user, logout, isAuthenticated, authLoading, authError } = useAuth();

  if (authLoading) {
    return <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-400">Loading your account…</div>;
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200">
      <header className="border-b border-white/15 bg-slate-950/95 backdrop-blur">
        <nav aria-label="Primary navigation" className="mx-auto flex h-[4.5rem] max-w-7xl items-center justify-between gap-5 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-8">
            <Link to="/about" aria-label="Vaults" className="flex shrink-0 items-center gap-2.5 text-lg font-semibold tracking-tight text-white hover:text-orange-300">
              <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center bg-orange-500 font-serif text-xl italic text-[#21140b]">V</span>
              <span className="hidden min-[380px]:inline">Vaults</span>
            </Link>
            <div className="hidden items-center gap-1 md:flex">
              {isAuthenticated && <Link to="/apps" className="px-3 py-2 text-sm text-slate-400 hover:text-white">Apps</Link>}
              <Link to="/about" className="px-3 py-2 text-sm text-slate-400 hover:text-white">About</Link>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <>
                <Link to="/user" className="max-w-48 truncate px-2 py-2 text-sm text-slate-400 hover:text-white sm:px-3"><span className="sm:hidden">Account</span><span className="hidden sm:inline">{user}</span></Link>
                <button type="button" onClick={logout} className="border border-white/15 px-3.5 py-2 text-sm font-medium text-slate-200 hover:border-rose-300/40 hover:bg-rose-400/10 hover:text-rose-200">Log out</button>
              </>
            ) : (
              <>
                <Link to="/auth/login" className="px-3.5 py-2 text-sm font-medium text-slate-300 hover:text-white">Sign in</Link>
                <Link to="/auth/register" aria-label="Create account" className="bg-orange-500 px-3.5 py-2 text-sm font-medium hover:bg-orange-400"><span className="sm:hidden">Create</span><span className="hidden sm:inline">Create account</span></Link>
              </>
            )}
          </div>
        </nav>
      </header>
      {authError && !isAuthenticated && !window.location.pathname.startsWith("/auth/") ? <ServiceError message={authError} /> : (
        <main>
          <Routes>
            <Route path="auth" element={<UserLayout />}>
              <Route path="login" element={<Login />} />
              <Route path="register" element={<RegisterUser />} />
            </Route>
            <Route element={<ProtectedRoute />}>
              <Route path="/user" element={<UserPage />} />
              <Route path="/apps" element={<AppManagment />} />
            </Route>
            <Route path="/home" element={<Home />} />
            <Route path="/about" element={<About />} />
            <Route path="/unauthorized" element={<Unauthorized />} />
            <Route path="*" element={<Navigate to="/about" replace />} />
          </Routes>
        </main>
      )}
    </div>
  );
}
