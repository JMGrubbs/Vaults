import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../auth/AuthProvider";
import {
  accountError, changePassword, deleteProfilePhoto, getAccount, getAppSessions,
  profilePhotoUrl, updateAccount, uploadProfilePhoto,
} from "../services/Account";

const fields = [
  ["display_name", "Display name"],
  ["given_name", "First name"],
  ["family_name", "Last name"],
  ["pronouns", "Pronouns"],
  ["email", "Email address"],
  ["phone_number", "Phone number"],
  ["location", "Location"],
  ["city", "City"],
  ["country", "Country"],
  ["job_title", "Job title"],
  ["organization", "Organization"],
];

const emptyForm = {
  display_name: "", email: "", phone_number: "", location: "",
  given_name: "", family_name: "", bio: "", website_url: "",
  pronouns: "", date_of_birth: "", city: "", country: "",
  job_title: "", organization: "", time_zone: "UTC", language: "en", theme: "dark", current_password: "",
};

const languages = { en: "English", es: "Español" };
const themes = { dark: "Dark", light: "Light", system: "System" };
const acceptedPhotoTypes = ["image/png", "image/jpeg", "image/webp"];
const maxPhotoBytes = 2 * 1024 * 1024;

function originName(origin) {
  if (!origin) return "Unattributed application";
  try { return new URL(origin).host; } catch { return origin; }
}

function formatDate(value, timeZone = "UTC", language = "en") {
  return new Intl.DateTimeFormat(language, {
    dateStyle: "medium", timeStyle: "short", timeZone,
  }).format(new Date(value));
}

function formatBirthday(value, language = "en") {
  return new Intl.DateTimeFormat(language, { dateStyle: "long", timeZone: "UTC" })
    .format(new Date(`${value}T00:00:00Z`));
}

function SectionHeading({ eyebrow, title, description, action }) {
  return <div className="flex flex-col gap-4 border-b border-white/10 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-orange-300">{eyebrow}</p>
      <h2 className="mt-1 text-xl font-semibold text-white">{title}</h2>
      {description && <p className="mt-1 text-sm text-slate-400">{description}</p>}
    </div>
    {action}
  </div>;
}

export default function UserPage() {
  const { user, refreshUser, applyAccountPreferences } = useAuth();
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
  const [photoVersion, setPhotoVersion] = useState(0);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [photoSaving, setPhotoSaving] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [photoSuccess, setPhotoSuccess] = useState("");

  const timeZones = useMemo(() => {
    const supported = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
    return ["UTC", ...supported.filter((zone) => zone !== "UTC")];
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    getAccount({ signal: controller.signal })
      .then((details) => { setAccount(details); applyAccountPreferences(details); })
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
  }, [applyAccountPreferences]);

  const email = account?.email || (typeof user === "string" ? user : user?.email) || "";
  const name = account?.display_name || [account?.given_name, account?.family_name].filter(Boolean).join(" ") || email || "Your account";
  const initials = name.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join("") || "VA";

  const startEditing = () => {
    setForm({
      display_name: account?.display_name || "", email: account?.email || email,
      given_name: account?.given_name || "", family_name: account?.family_name || "",
      bio: account?.bio || "", website_url: account?.website_url || "",
      pronouns: account?.pronouns || "", date_of_birth: account?.date_of_birth || "",
      city: account?.city || "", country: account?.country || "",
      phone_number: account?.phone_number || "", location: account?.location || "",
      job_title: account?.job_title || "", organization: account?.organization || "",
      time_zone: account?.time_zone || "UTC", language: account?.language || "en",
      theme: account?.theme || "dark", current_password: "",
    });
    setFormError("");
    setFormSuccess("");
    setEditing(true);
  };

  const uploadPhoto = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setPhotoError("");
    setPhotoSuccess("");
    if (!acceptedPhotoTypes.includes(file.type) || file.size === 0 || file.size > maxPhotoBytes) {
      setPhotoError("Choose a PNG, JPEG, or WebP image up to 2 MB.");
      return;
    }
    setPhotoSaving(true);
    try {
      await uploadProfilePhoto(file);
      setAccount((current) => ({ ...current, has_photo: true }));
      setPhotoVersion((current) => current + 1);
      setPhotoFailed(false);
      setPhotoSuccess("Profile photo saved.");
    } catch (error) {
      setPhotoError(accountError(error, "Profile photo could not be saved."));
    } finally {
      setPhotoSaving(false);
    }
  };

  const removePhoto = async () => {
    setPhotoSaving(true);
    setPhotoError("");
    setPhotoSuccess("");
    try {
      await deleteProfilePhoto();
      setAccount((current) => ({ ...current, has_photo: false }));
      setPhotoFailed(false);
      setPhotoSuccess("Profile photo removed.");
    } catch (error) {
      setPhotoError(accountError(error, "Profile photo could not be removed."));
    } finally {
      setPhotoSaving(false);
    }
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
      applyAccountPreferences(updated);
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
      <section className="overflow-hidden border border-white/10 bg-slate-900">
        <div className="flex h-24 items-start justify-end bg-orange-500 px-6 py-4"><span className="font-mono text-xs font-semibold tracking-[0.2em] text-[#21140b]">VAULTS / PROFILE</span></div>
        <div className="flex flex-col gap-4 px-6 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-end gap-4">
            <div className="-mt-7 flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border-4 border-slate-900 bg-slate-800 text-xl font-semibold text-orange-200">{account?.has_photo && !photoFailed ?
              <img src={profilePhotoUrl(photoVersion)} alt="Profile photo" onError={() => setPhotoFailed(true)} className="h-full w-full object-cover" /> : loading ? "…" : initials}</div>
            <div className="min-w-0"><h1 className="break-all text-2xl font-semibold sm:text-3xl">{loading ? "Loading profile…" : name}</h1><p className="mt-1 text-sm text-slate-400">{account?.is_admin ? "Administrator" : "Member"} · Account profile</p></div>
          </div>
          {!editing && account && <button type="button" onClick={startEditing} className="rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-400">Edit profile</button>}
        </div>
      </section>

      {formSuccess && <p role="status" className="mt-5 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-200">{formSuccess}</p>}
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <section className="overflow-hidden border border-white/10 bg-slate-900">
            <SectionHeading eyebrow="Personal information" title={editing ? "Edit profile" : "About you"} description="Information saved with your Vaults account."
              action={!editing && account && <button type="button" onClick={startEditing} className="rounded-lg border border-white/15 px-4 py-2 text-sm text-slate-200 hover:bg-white/10">Edit details</button>} />
            {editing ? <form onSubmit={saveProfile} className="grid gap-4 p-6 sm:grid-cols-2">
              {fields.map(([key, label]) => <label key={key} className="block text-sm text-slate-300">
                <span className="mb-1.5 block">{label}</span>
                <input type={key === "email" ? "email" : key === "phone_number" ? "tel" : "text"} value={form[key]}
                  maxLength={key === "phone_number" ? 40 : 120} required={key === "email"}
                  onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))}
                  className="w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-white focus:border-orange-400 focus:outline-none" />
              </label>)}
              <label className="block text-sm text-slate-300"><span className="mb-1.5 block">Birthday</span>
                <input type="date" value={form.date_of_birth} max={new Date().toISOString().slice(0, 10)}
                  onChange={(event) => setForm((current) => ({ ...current, date_of_birth: event.target.value }))}
                  className="w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-white focus:border-orange-400 focus:outline-none" />
              </label>
              <div className="sm:col-span-2">
                <label htmlFor="profile-photo" className="mb-1.5 block text-sm text-slate-300">Profile photo</label>
                <input id="profile-photo" type="file" accept="image/png,image/jpeg,image/webp" disabled={photoSaving}
                  onChange={uploadPhoto} className="block w-full text-sm text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-orange-500 file:px-3 file:py-2 file:font-semibold file:text-white disabled:opacity-60" />
                <p className="mt-1 text-xs text-slate-500">PNG, JPEG, or WebP up to 2 MB. The photo saves as soon as you choose it.</p>
                {account?.has_photo && <button type="button" onClick={removePhoto} disabled={photoSaving}
                  className="mt-2 rounded-lg border border-white/15 px-3 py-2 text-sm text-slate-200 disabled:opacity-60">Remove photo</button>}
                {photoError && <p role="alert" className="mt-2 text-sm text-rose-300">{photoError}</p>}
                {photoSuccess && <p role="status" className="mt-2 text-sm text-emerald-300">{photoSuccess}</p>}
              </div>
              <label className="block text-sm text-slate-300 sm:col-span-2"><span className="mb-1.5 block">Bio</span>
                <textarea value={form.bio} maxLength={1000} rows={4}
                  onChange={(event) => setForm((current) => ({ ...current, bio: event.target.value }))}
                  className="w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-white focus:border-orange-400 focus:outline-none" />
              </label>
              <label className="block text-sm text-slate-300 sm:col-span-2"><span className="mb-1.5 block">Website</span>
                <input type="url" value={form.website_url} maxLength={2048} placeholder="https://example.com"
                  onChange={(event) => setForm((current) => ({ ...current, website_url: event.target.value }))}
                  className="w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-white focus:border-orange-400 focus:outline-none" />
              </label>
              <label className="block text-sm text-slate-300"><span className="mb-1.5 block">Time zone</span>
                <select value={form.time_zone} onChange={(event) => setForm((current) => ({ ...current, time_zone: event.target.value }))}
                  className="w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-white focus:border-orange-400 focus:outline-none">
                  {timeZones.map((zone) => <option key={zone} value={zone}>{zone}</option>)}
                </select>
              </label>
              <label className="block text-sm text-slate-300"><span className="mb-1.5 block">Language</span>
                <select aria-label="Language" value={form.language} onChange={(event) => setForm((current) => ({ ...current, language: event.target.value }))}
                  className="w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-white focus:border-orange-400 focus:outline-none">
                  {Object.entries(languages).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                </select>
                <span className="mt-1 block text-xs text-slate-500">Used for dates; portal text is currently English.</span>
              </label>
              <label className="block text-sm text-slate-300"><span className="mb-1.5 block">Theme</span>
                <select value={form.theme} onChange={(event) => setForm((current) => ({ ...current, theme: event.target.value }))}
                  className="w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-white focus:border-orange-400 focus:outline-none">
                  {Object.entries(themes).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                </select>
              </label>
              {form.email.trim().toLowerCase() !== account?.email && <label className="block text-sm text-slate-300"><span className="mb-1.5 block">Current password to change email</span>
                <input type="password" autoComplete="current-password" required value={form.current_password}
                  onChange={(event) => setForm((current) => ({ ...current, current_password: event.target.value }))}
                  className="w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-white focus:border-orange-400 focus:outline-none" />
              </label>}
              {formError && <p role="alert" className="text-sm text-rose-300 sm:col-span-2">{formError}</p>}
              <div className="flex gap-3 sm:col-span-2">
                <button type="submit" disabled={saving} className="rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{saving ? "Saving…" : "Save changes"}</button>
                <button type="button" onClick={() => setEditing(false)} className="rounded-lg border border-white/15 px-4 py-2 text-sm text-slate-200">Cancel</button>
              </div>
            </form> : <dl className="grid gap-px bg-white/10 sm:grid-cols-2">{fields.map(([key, label]) => <div key={key} className={`bg-slate-900 px-6 py-4 ${key === "organization" ? "sm:col-span-2" : ""}`}>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
              <dd className="mt-2 text-sm text-slate-200">{account?.[key] || (key === "email" ? email : "Not provided")}</dd>
            </div>)}
              <div className="bg-slate-900 px-6 py-4 sm:col-span-2"><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Bio</dt><dd className="mt-2 whitespace-pre-wrap text-sm text-slate-200">{account?.bio || "Not provided"}</dd></div>
              <div className="bg-slate-900 px-6 py-4 sm:col-span-2"><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Birthday</dt><dd className="mt-2 text-sm text-slate-200">{account?.date_of_birth ? formatBirthday(account.date_of_birth, account.language) : "Not provided"}</dd></div>
              <div className="bg-slate-900 px-6 py-4 sm:col-span-2"><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Website</dt><dd className="mt-2 break-all text-sm text-slate-200">{account?.website_url ? <a href={account.website_url} target="_blank" rel="noopener noreferrer" className="text-orange-300 underline">{account.website_url}</a> : "Not provided"}</dd></div>
              <div className="bg-slate-900 px-6 py-4"><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Time zone</dt><dd className="mt-2 text-sm text-slate-200">{account?.time_zone || "UTC"}</dd></div>
              <div className="bg-slate-900 px-6 py-4"><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Language</dt><dd className="mt-2 text-sm text-slate-200">{languages[account?.language] || languages.en}</dd></div>
              <div className="bg-slate-900 px-6 py-4 sm:col-span-2"><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Theme</dt><dd className="mt-2 text-sm text-slate-200">{themes[account?.theme] || themes.dark}</dd></div>
            </dl>}
          </section>

          <section className="overflow-hidden border border-white/10 bg-slate-900">
            <SectionHeading eyebrow="Applications" title="Recent app sign-ins" description="Applications that used this account to sign in."
              action={<Link to="/apps" className="rounded-lg border border-white/15 px-4 py-2 text-sm text-slate-200 hover:bg-white/10">Manage apps</Link>} />
            {appsError ? <p role="alert" className="p-6 text-sm text-amber-200">{appsError}</p> : apps.length ?
              <ul className="divide-y divide-white/10">{apps.slice(0, 3).map((app) => <li key={app.origin ?? "unknown"} className="flex items-center justify-between gap-4 px-6 py-4 text-sm">
                <span className="min-w-0 break-all text-slate-200">{originName(app.origin)}</span>
                <span className="shrink-0 text-xs text-slate-500">{formatDate(app.last_sign_in, account?.time_zone, account?.language)}</span>
              </li>)}</ul> : <p className="p-6 text-sm text-slate-400">No application sign-ins recorded yet.</p>}
          </section>
        </div>

        <aside className="space-y-6">
          <section className="overflow-hidden border border-white/10 bg-slate-900">
            <SectionHeading eyebrow="Account" title="Password" description="Update the password used to sign in." />
            <form onSubmit={savePassword} className="space-y-4 p-6">
              {[["current", "Current password", "current-password"], ["next", "New password", "new-password"], ["confirm", "Confirm new password", "new-password"]].map(([key, label, autoComplete]) =>
                <label key={key} className="block text-sm text-slate-300"><span className="mb-1.5 block">{label}</span>
                  <input type="password" required minLength={key === "current" ? undefined : 8} autoComplete={autoComplete}
                    value={passwords[key]} onChange={(event) => setPasswords((current) => ({ ...current, [key]: event.target.value }))}
                    className="w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-white focus:border-orange-400 focus:outline-none" />
                </label>)}
              <p className="text-xs text-slate-500">Use at least 8 characters with a letter, number, and symbol.</p>
              {passwordError && <p role="alert" className="text-sm text-rose-300">{passwordError}</p>}
              {passwordSuccess && <p role="status" className="text-sm text-emerald-300">{passwordSuccess}</p>}
              <button type="submit" disabled={passwordSaving} className="rounded-lg border border-white/15 px-4 py-2 text-sm font-medium text-slate-100 hover:bg-white/10 disabled:opacity-60">{passwordSaving ? "Updating…" : "Update password"}</button>
            </form>
          </section>
          <section className="border border-white/10 bg-slate-900 p-6">
            <h2 className="text-lg font-semibold text-white">Application sessions</h2>
            <p className="mt-2 text-sm text-slate-400">{apps.reduce((count, app) => count + app.active_sessions, 0)} active session(s) across your applications.</p>
            <Link to="/apps" className="mt-4 inline-block text-sm font-medium text-orange-300 hover:text-orange-200">Review sign-ins and end sessions →</Link>
          </section>
        </aside>
      </div>
    </main>
  </div>;
}
