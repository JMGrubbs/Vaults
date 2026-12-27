import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../auth/AuthProvider";
import {
  accountError, changePassword, getAccount, getAppSessions, updateAccount,
} from "../services/Account";

const fields = [
  ["display_name", "Display name"],
  ["email", "Email address"],
  ["phone_number", "Phone number"],
  ["location", "Location"],
  ["job_title", "Job title"],
  ["organization", "Organization"],
  ["time_zone", "Time zone"],
];

const emptyForm = {
  display_name: "", email: "", phone_number: "", location: "",
  job_title: "", organization: "", time_zone: "UTC", current_password: "",
};

function originName(origin) {
  if (!origin) return "Unattributed application";
  try { return new URL(origin).host; } catch { return origin; }
}

function formatDate(value, timeZone = "UTC") {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium", timeStyle: "short", timeZone,
  }).format(new Date(value));
}

function SectionHeading({ eyebrow, title, description, action }) {
  return <div className="flex flex-col gap-4 border-b border-white/10 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-purple-300">{eyebrow}</p>
      <h2 className="mt-1 text-xl font-semibold text-white">{title}</h2>
      {description && <p className="mt-1 text-sm text-slate-400">{description}</p>}
    </div>
    {action}
  </div>;
}

export default function UserPage() {
  const { user, refreshUser } = useAuth();
  const [account, setAccount] = useState(null);
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState("");
  const [appsError, setAppsError] = useState("");
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");
  const [passwords, setPasswords] = useState({ current: "", next: "", confirm: "" });
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);

  const timeZones = useMemo(() => {
    const supported = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
    return ["UTC", ...supported.filter((zone) => zone !== "UTC")];
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    getAccount({ signal: controller.signal })
      .then(setAccount)
      .catch((error) => {
        if (error?.code !== "ERR_CANCELED") setApiError(accountError(error, "Profile details could not be refreshed."));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    getAppSessions({ signal: controller.signal })
      .then(setApps)
      .catch((error) => {
        if (error?.code !== "ERR_CANCELED") setAppsError(accountError(error, "Application activity could not be loaded."));
      });
    return () => controller.abort();
  }, []);

  const email = account?.email || (typeof user === "string" ? user : user?.email) || "";
  const name = account?.display_name || email || "Your account";
  const initials = name.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join("") || "VA";

  const startEditing = () => {
    setForm({
      display_name: account?.display_name || "", email: account?.email || email,
      phone_number: account?.phone_number || "", location: account?.location || "",
      job_title: account?.job_title || "", organization: account?.organization || "",
      time_zone: account?.time_zone || "UTC", current_password: "",
    });
    setFormError("");
    setFormSuccess("");
    setEditing(true);
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    const changedEmail = form.email.trim().toLowerCase() !== account?.email;
    if (changedEmail && !form.current_password) {
      setFormError("Enter your current password to change your email address.");
      return;
    }
    setSaving(true);
    setFormError("");
    try {
      const payload = { ...form };
      if (!changedEmail) {
        delete payload.email;
        delete payload.current_password;
      }
      const updated = await updateAccount(payload);
      setAccount(updated);
      setEditing(false);
      setFormSuccess("Profile saved.");
      if (changedEmail) await refreshUser();
    } catch (error) {
      setFormError(accountError(error, "Profile could not be saved."));
    } finally {
      setSaving(false);
    }
  };

  const savePassword = async (event) => {
    event.preventDefault();
    setPasswordError("");
    setPasswordSuccess("");
    if (passwords.next !== passwords.confirm) {
      setPasswordError("New passwords do not match.");
      return;
    }
    setPasswordSaving(true);
    try {
      await changePassword(passwords.current, passwords.next);
      setPasswords({ current: "", next: "", confirm: "" });
      setPasswordSuccess("Password updated.");
    } catch (error) {
      setPasswordError(accountError(error, "Password could not be updated."));
    } finally {
      setPasswordSaving(false);
    }
  };

  return <div className="min-h-[calc(100vh-4rem)] bg-slate-950 text-white">
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      {apiError && <p role="alert" className="mb-5 rounded-lg border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">{apiError} Showing session identity only.</p>}
      <section className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900">
        <div className="h-24 bg-gradient-to-r from-purple-800 to-indigo-700" />
        <div className="flex flex-col gap-4 px-6 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-end gap-4">
            <div className="-mt-7 flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border-4 border-slate-900 bg-slate-800 text-xl font-semibold text-purple-200">{loading ? "…" : initials}</div>
            <div className="min-w-0"><h1 className="break-all text-2xl font-semibold sm:text-3xl">{loading ? "Loading profile…" : name}</h1><p className="mt-1 text-sm text-slate-400">{account?.is_admin ? "Administrator" : "Member"} · Account profile</p></div>
          </div>
          {!editing && account && <button type="button" onClick={startEditing} className="rounded-lg bg-purple-500 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-400">Edit profile</button>}
        </div>
      </section>

      {formSuccess && <p role="status" className="mt-5 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-200">{formSuccess}</p>}
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <section className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900">
            <SectionHeading eyebrow="Personal information" title={editing ? "Edit profile" : "About you"} description="Information saved with your Vaults account."
              action={!editing && account && <button type="button" onClick={startEditing} className="rounded-lg border border-white/15 px-4 py-2 text-sm text-slate-200 hover:bg-white/10">Edit details</button>} />
            {editing ? <form onSubmit={saveProfile} className="grid gap-4 p-6 sm:grid-cols-2">
              {fields.filter(([key]) => key !== "time_zone").map(([key, label]) => <label key={key} className="block text-sm text-slate-300">
                <span className="mb-1.5 block">{label}</span>
                <input type={key === "email" ? "email" : key === "phone_number" ? "tel" : "text"} value={form[key]}
                  maxLength={key === "phone_number" ? 40 : 120} required={key === "email"}
                  onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))}
                  className="w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-white focus:border-purple-400 focus:outline-none" />
              </label>)}
              <label className="block text-sm text-slate-300"><span className="mb-1.5 block">Time zone</span>
                <select value={form.time_zone} onChange={(event) => setForm((current) => ({ ...current, time_zone: event.target.value }))}
                  className="w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-white focus:border-purple-400 focus:outline-none">
                  {timeZones.map((zone) => <option key={zone} value={zone}>{zone}</option>)}
                </select>
              </label>
              {form.email.trim().toLowerCase() !== account?.email && <label className="block text-sm text-slate-300"><span className="mb-1.5 block">Current password to change email</span>
                <input type="password" autoComplete="current-password" required value={form.current_password}
                  onChange={(event) => setForm((current) => ({ ...current, current_password: event.target.value }))}
                  className="w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-white focus:border-purple-400 focus:outline-none" />
              </label>}
              {formError && <p role="alert" className="text-sm text-rose-300 sm:col-span-2">{formError}</p>}
              <div className="flex gap-3 sm:col-span-2">
                <button type="submit" disabled={saving} className="rounded-lg bg-purple-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{saving ? "Saving…" : "Save changes"}</button>
                <button type="button" onClick={() => setEditing(false)} className="rounded-lg border border-white/15 px-4 py-2 text-sm text-slate-200">Cancel</button>
              </div>
            </form> : <dl className="grid gap-px bg-white/10 sm:grid-cols-2">{fields.map(([key, label]) => <div key={key} className={`${key === "time_zone" ? "sm:col-span-2" : ""} bg-slate-900 px-6 py-4`}>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
              <dd className="mt-2 text-sm text-slate-200">{account?.[key] || (key === "email" ? email : "Not provided")}</dd>
            </div>)}</dl>}
          </section>

          <section className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900">
            <SectionHeading eyebrow="Applications" title="Recent app sign-ins" description="Applications that used this account to sign in."
              action={<Link to="/apps" className="rounded-lg border border-white/15 px-4 py-2 text-sm text-slate-200 hover:bg-white/10">Manage apps</Link>} />
            {appsError ? <p role="alert" className="p-6 text-sm text-amber-200">{appsError}</p> : apps.length ?
              <ul className="divide-y divide-white/10">{apps.slice(0, 3).map((app) => <li key={app.origin ?? "unknown"} className="flex items-center justify-between gap-4 px-6 py-4 text-sm">
                <span className="min-w-0 break-all text-slate-200">{originName(app.origin)}</span>
                <span className="shrink-0 text-xs text-slate-500">{formatDate(app.last_sign_in, account?.time_zone)}</span>
              </li>)}</ul> : <p className="p-6 text-sm text-slate-400">No application sign-ins recorded yet.</p>}
          </section>
        </div>

        <aside className="space-y-6">
          <section className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900">
            <SectionHeading eyebrow="Account" title="Password" description="Update the password used to sign in." />
            <form onSubmit={savePassword} className="space-y-4 p-6">
              {[["current", "Current password", "current-password"], ["next", "New password", "new-password"], ["confirm", "Confirm new password", "new-password"]].map(([key, label, autoComplete]) =>
                <label key={key} className="block text-sm text-slate-300"><span className="mb-1.5 block">{label}</span>
                  <input type="password" required minLength={key === "current" ? undefined : 8} autoComplete={autoComplete}
                    value={passwords[key]} onChange={(event) => setPasswords((current) => ({ ...current, [key]: event.target.value }))}
                    className="w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-white focus:border-purple-400 focus:outline-none" />
                </label>)}
              <p className="text-xs text-slate-500">Use at least 8 characters with a letter, number, and symbol.</p>
              {passwordError && <p role="alert" className="text-sm text-rose-300">{passwordError}</p>}
              {passwordSuccess && <p role="status" className="text-sm text-emerald-300">{passwordSuccess}</p>}
              <button type="submit" disabled={passwordSaving} className="rounded-lg border border-white/15 px-4 py-2 text-sm font-medium text-slate-100 hover:bg-white/10 disabled:opacity-60">{passwordSaving ? "Updating…" : "Update password"}</button>
            </form>
          </section>
          <section className="rounded-2xl border border-white/10 bg-slate-900 p-6">
            <h2 className="text-lg font-semibold text-white">Application sessions</h2>
            <p className="mt-2 text-sm text-slate-400">{apps.reduce((count, app) => count + app.active_sessions, 0)} active session(s) across your applications.</p>
            <Link to="/apps" className="mt-4 inline-block text-sm font-medium text-purple-300 hover:text-purple-200">Review sign-ins and end sessions →</Link>
          </section>
        </aside>
      </div>
    </main>
  </div>;
}
