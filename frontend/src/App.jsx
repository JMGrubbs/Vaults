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
      <section className="w-full max-w-lg border border-rose-400/20 bg-stone-900/80 p-8 text-left shadow-lg shadow-black/10">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-rose-300">Configuration error</p>
        <h1 className="mt-3 text-2xl font-semibold text-white">The account service is unavailable</h1>
        <p className="mt-3 text-sm leading-6 text-stone-400">{message}</p>
      </section>
    </main>
  );
}

export default function App() {
  const { user, logout, isAuthenticated, authLoading, authError } = useAuth();

  if (authLoading) {
    return <div className="flex min-h-screen items-center justify-center bg-stone-950 text-sm text-stone-400">Loading your account…</div>;
  }

  return (
    <div className="min-h-screen bg-stone-950 text-stone-200">
      <header className="border-b border-white/10 bg-stone-950/90 backdrop-blur">
        <nav aria-label="Primary navigation" className="portal-nav mx-auto flex min-h-[4.5rem] max-w-7xl items-center justify-between gap-5 px-4 sm:px-6 lg:px-8">
          <div className="portal-nav-main flex min-w-0 items-center gap-8">
            <Link to="/about" className="portal-brand shrink-0 text-lg font-semibold tracking-tight text-white hover:text-orange-200">Vaults</Link>
            <div className="portal-nav-links hidden items-center gap-1 md:flex">
              {isAuthenticated && <Link to="/apps" className="px-3 py-2 text-sm text-stone-400 hover:text-white">Apps</Link>}
              <Link to="/about" className="px-3 py-2 text-sm text-stone-400 hover:text-white">About</Link>
            </div>
          </div>
          <div className="portal-nav-actions flex items-center gap-2">
            {isAuthenticated ? (
              <>
                <Link to="/user" className="hidden max-w-48 truncate px-3 py-2 text-sm text-stone-400 hover:text-white sm:block">{user}</Link>
                <button type="button" onClick={logout} className="border border-white/15 px-3.5 py-2 text-sm font-medium text-stone-200 hover:border-rose-300/40 hover:bg-rose-400/10 hover:text-rose-200">Log out</button>
              </>
            ) : (
              <>
                <Link to="/auth/login" className="px-3.5 py-2 text-sm font-medium text-stone-300 hover:text-white">Sign in</Link>
                <Link to="/auth/register" className="rounded-lg bg-orange-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-orange-800">Create account</Link>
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
