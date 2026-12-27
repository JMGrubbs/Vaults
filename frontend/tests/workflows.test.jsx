import { beforeEach, expect, test, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BrowserRouter, Route, Routes } from "react-router";
import { StrictMode } from "react";
import App from "../src/App";
import { AuthProvider, useAuth } from "../src/auth/AuthProvider";
import ProtectedRoute from "../src/components/ProtectedRoute";
import ErrorBoundary from "../src/components/ErrorBoundary";
import { loginUser, logoutUser, registerUser } from "../src/services/AuthService";
import { getCurrentUser } from "../src/services/User";
import { changePassword, getAccount, getAppSessions, updateAccount } from "../src/services/Account";

vi.mock("../src/services/AuthService", () => ({
  loginUser: vi.fn(), logoutUser: vi.fn(), registerUser: vi.fn(),
}));
vi.mock("../src/services/User", () => ({ getCurrentUser: vi.fn() }));
vi.mock("../src/services/Account", () => ({
  getAccount: vi.fn(), getAppSessions: vi.fn(), updateAccount: vi.fn(),
  changePassword: vi.fn(), endAppSessions: vi.fn(),
  accountError: (error, fallback) => error?.response?.data?.detail || fallback,
}));

const showApp = (path = "/auth/login") => {
  window.history.replaceState({}, "", path);
  return render(
  <BrowserRouter>
    <AuthProvider><App /></AuthProvider>
  </BrowserRouter>
  );
};

beforeEach(() => {
  vi.resetAllMocks();
  getCurrentUser.mockResolvedValue({});
  loginUser.mockResolvedValue({ username: "person@example.com" });
  logoutUser.mockResolvedValue({ message: "Successfully logged out" });
  registerUser.mockResolvedValue({ ok: true });
  getAccount.mockResolvedValue({ email: "person@example.com", is_admin: false, display_name: null, time_zone: "UTC" });
  getAppSessions.mockResolvedValue([]);
  updateAccount.mockResolvedValue({ email: "person@example.com", is_admin: false, display_name: "Ada Lovelace", time_zone: "UTC" });
  changePassword.mockResolvedValue({ message: "Password updated" });
});

test("protected profile redirects to sign in and returns there after login", async () => {
  const user = userEvent.setup();
  showApp("/user");
  await screen.findByRole("heading", { name: "Sign in" });
  await user.type(screen.getByLabelText("Email"), "person@example.com");
  await user.type(screen.getByLabelText("Password"), "Valid1!Password");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  await screen.findByRole("heading", { name: "person@example.com" });
  expect(loginUser).toHaveBeenCalledWith("person@example.com", "Valid1!Password");
});

test("failed login shows the API error and keeps the form available", async () => {
  loginUser.mockRejectedValue({ response: { data: { detail: "Invalid authentication credentials" } } });
  const user = userEvent.setup();
  showApp();
  await screen.findByRole("heading", { name: "Sign in" });
  await user.type(screen.getByLabelText("Email"), "person@example.com");
  await user.type(screen.getByLabelText("Password"), "wrong-password");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Invalid authentication credentials");
  expect(screen.getByRole("button", { name: "Sign in" }).disabled).toBe(false);
});

test("registration blocks mismatched passwords before sending a request", async () => {
  const user = userEvent.setup();
  showApp("/auth/register");
  await screen.findByRole("heading", { name: "Create your account" });
  await user.type(screen.getByLabelText("Email"), "person@example.com");
  await user.type(screen.getByLabelText("Password", { exact: true }), "Valid1!Password");
  await user.type(screen.getByLabelText("Confirm password"), "Other1!Password");
  await user.click(screen.getByRole("button", { name: "Create account" }));
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Passwords do not match.");
  expect(registerUser).not.toHaveBeenCalled();
});

test("registration signs in and logout clears the browser session even if the request fails", async () => {
  const user = userEvent.setup();
  showApp("/auth/register");
  await screen.findByRole("heading", { name: "Create your account" });
  await user.type(screen.getByLabelText("Email"), "person@example.com");
  await user.type(screen.getByLabelText("Password", { exact: true }), "Valid1!Password");
  await user.type(screen.getByLabelText("Confirm password"), "Valid1!Password");
  await user.click(screen.getByRole("button", { name: "Create account" }));
  await screen.findByRole("heading", { name: "person@example.com" });
  expect(registerUser).toHaveBeenCalledWith("person@example.com", "Valid1!Password");
  logoutUser.mockRejectedValue(new Error("offline"));
  await user.click(screen.getByRole("button", { name: "Log out" }));
  await screen.findByRole("heading", { name: "Sign in" });
  expect(screen.queryByRole("button", { name: "Log out" })).toBeNull();
});

test("expired sessions return the user to sign in", async () => {
  getCurrentUser.mockResolvedValue({ username: "person@example.com" });
  showApp("/apps");
  await screen.findByRole("heading", { name: "Apps & data" });
  fireEvent(window, new Event("watchtower:session-expired"));
  await screen.findByRole("heading", { name: "Sign in" });
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("session has expired"));
});

test("an existing session loads the profile with its account details", async () => {
  getCurrentUser.mockResolvedValue({ username: "person@example.com" });
  getAccount.mockResolvedValue({ email: "person@example.com", display_name: "Ada Lovelace", is_admin: true, time_zone: "UTC" });
  showApp("/user");
  await screen.findByRole("heading", { name: "Ada Lovelace" });
  expect(screen.getByText(/Administrator · Account profile/)).toBeTruthy();
});

test("profile refresh failure displays a fallback message", async () => {
  getCurrentUser.mockResolvedValue({ username: "person@example.com" });
  getAccount.mockRejectedValue(new Error("offline"));
  showApp("/user");
  expect((await screen.findByRole("alert")).textContent).toContain("Profile details could not be refreshed");
  expect(screen.getByRole("heading", { name: "person@example.com" })).toBeTruthy();
});

test("profile editing saves account fields through the API", async () => {
  getCurrentUser.mockResolvedValue({ username: "person@example.com" });
  const user = userEvent.setup();
  showApp("/user");
  await screen.findByRole("button", { name: "Edit profile" });
  await user.click(screen.getByRole("button", { name: "Edit profile" }));
  await user.type(screen.getByLabelText("Display name"), "Ada Lovelace");
  await user.click(screen.getByRole("button", { name: "Save changes" }));
  await screen.findByText("Profile saved.");
  expect(updateAccount).toHaveBeenCalledWith(expect.objectContaining({ display_name: "Ada Lovelace" }));
  expect(screen.getByRole("heading", { name: "Ada Lovelace" })).toBeTruthy();
});

test("changing an email requires the current password and refreshes the session name", async () => {
  const changedEmail = "new@example.com";
  getCurrentUser.mockResolvedValueOnce({ username: "person@example.com" })
    .mockResolvedValueOnce({ username: changedEmail });
  updateAccount.mockResolvedValue({ email: changedEmail, is_admin: false, display_name: null, time_zone: "UTC" });
  const user = userEvent.setup();
  showApp("/user");
  await screen.findByRole("button", { name: "Edit profile" });
  await user.click(screen.getByRole("button", { name: "Edit profile" }));
  await user.clear(screen.getByLabelText("Email address"));
  await user.type(screen.getByLabelText("Email address"), changedEmail);
  await user.type(screen.getByLabelText("Current password to change email"), "Valid1!Password");
  await user.click(screen.getByRole("button", { name: "Save changes" }));
  await screen.findByText("Profile saved.");
  expect(updateAccount).toHaveBeenCalledWith(expect.objectContaining({ email: changedEmail, current_password: "Valid1!Password" }));
  expect(screen.getByRole("link", { name: changedEmail })).toBeTruthy();
});

test("profile save and app activity errors are shown without losing the editor", async () => {
  getCurrentUser.mockResolvedValue({ username: "person@example.com" });
  getAppSessions.mockRejectedValue(new Error("offline"));
  updateAccount.mockRejectedValue({ response: { data: { detail: "Email address is already in use" } } });
  const user = userEvent.setup();
  showApp("/user");
  expect((await screen.findByRole("alert")).textContent).toContain("Application activity could not be loaded");
  await user.click(screen.getByRole("button", { name: "Edit profile" }));
  await user.type(screen.getByLabelText("Display name"), "Ada Lovelace");
  await user.click(screen.getByRole("button", { name: "Save changes" }));
  expect((await screen.findAllByRole("alert")).some((item) => item.textContent.includes("Email address is already in use"))).toBe(true);
  expect(screen.getByRole("button", { name: "Save changes" })).toBeTruthy();
});

test("password changes validate confirmation and report success", async () => {
  getCurrentUser.mockResolvedValue({ username: "person@example.com" });
  const user = userEvent.setup();
  showApp("/user");
  await screen.findByRole("button", { name: "Update password" });
  await user.type(screen.getByLabelText("Current password"), "Valid1!Password");
  await user.type(screen.getByLabelText("New password", { exact: true }), "Another2!Password");
  await user.type(screen.getByLabelText("Confirm new password"), "Other2!Password");
  await user.click(screen.getByRole("button", { name: "Update password" }));
  expect(screen.getByRole("alert").textContent).toContain("do not match");
  expect(changePassword).not.toHaveBeenCalled();
  await user.clear(screen.getByLabelText("Confirm new password"));
  await user.type(screen.getByLabelText("Confirm new password"), "Another2!Password");
  await user.click(screen.getByRole("button", { name: "Update password" }));
  await screen.findByText("Password updated.");
  expect(changePassword).toHaveBeenCalledWith("Valid1!Password", "Another2!Password");
});

test("an incorrect current password keeps the password form available", async () => {
  getCurrentUser.mockResolvedValue({ username: "person@example.com" });
  changePassword.mockRejectedValue({ response: { data: { detail: "Current password is incorrect" } } });
  const user = userEvent.setup();
  showApp("/user");
  await screen.findByRole("button", { name: "Update password" });
  await user.type(screen.getByLabelText("Current password"), "wrong-password");
  await user.type(screen.getByLabelText("New password", { exact: true }), "Another2!Password");
  await user.type(screen.getByLabelText("Confirm new password"), "Another2!Password");
  await user.click(screen.getByRole("button", { name: "Update password" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Current password is incorrect");
  expect(screen.getByRole("button", { name: "Update password" }).disabled).toBe(false);
});

test("an unavailable initial session redirects a protected page to sign in", async () => {
  getCurrentUser.mockRejectedValue(new Error("offline"));
  showApp("/user");
  await screen.findByRole("heading", { name: "Sign in" });
});

test("a canceled Strict Mode restore does not redirect a protected page", async () => {
  let finishRestore;
  getCurrentUser.mockRejectedValueOnce({ code: "ERR_CANCELED" })
    .mockImplementationOnce(() => new Promise((resolve) => { finishRestore = resolve; }));
  window.history.replaceState({}, "", "/apps");
  render(<StrictMode><BrowserRouter><AuthProvider><App /></AuthProvider></BrowserRouter></StrictMode>);
  await waitFor(() => expect(getCurrentUser).toHaveBeenCalledTimes(2));
  expect(window.location.pathname).toBe("/apps");
  finishRestore({ username: "person@example.com" });
  await screen.findByRole("heading", { name: "Apps & data" });
  expect(window.location.pathname).toBe("/apps");
});

test("login without a returned username reports failure", async () => {
  loginUser.mockResolvedValue({});
  const user = userEvent.setup();
  showApp();
  await screen.findByRole("heading", { name: "Sign in" });
  await user.type(screen.getByLabelText("Email"), "person@example.com");
  await user.type(screen.getByLabelText("Password"), "Valid1!Password");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Login failed");
});

test("registration API failure remains on the form with the server message", async () => {
  registerUser.mockResolvedValue({ ok: false, message: "Account already exists" });
  const user = userEvent.setup();
  showApp("/auth/register");
  await screen.findByRole("heading", { name: "Create your account" });
  await user.type(screen.getByLabelText("Email"), "person@example.com");
  await user.type(screen.getByLabelText("Password", { exact: true }), "Valid1!Password");
  await user.type(screen.getByLabelText("Confirm password"), "Valid1!Password");
  await user.click(screen.getByRole("button", { name: "Create account" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Account already exists");
});

test("registration reports a failed automatic sign in", async () => {
  loginUser.mockRejectedValue({ response: { data: { detail: "Login temporarily unavailable" } } });
  const user = userEvent.setup();
  showApp("/auth/register");
  await screen.findByRole("heading", { name: "Create your account" });
  await user.type(screen.getByLabelText("Email"), "person@example.com");
  await user.type(screen.getByLabelText("Password", { exact: true }), "Valid1!Password");
  await user.type(screen.getByLabelText("Confirm password"), "Valid1!Password");
  await user.click(screen.getByRole("button", { name: "Create account" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Login temporarily unavailable");
});

test("public overview and unauthorized pages are navigable", async () => {
  showApp("/home");
  await screen.findByRole("heading", { name: "Your identity, in one place." });
});

test("about page explains the account portal", async () => {
  showApp("/about");
  await screen.findByRole("heading", { name: "A simpler way to access everything" });
});

test("error boundary displays a recovery action when a page crashes", () => {
  const BrokenPage = () => { throw new Error("render failed"); };
  const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    render(<ErrorBoundary><BrokenPage /></ErrorBoundary>);
    expect(screen.getByRole("heading", { name: "The page could not be displayed" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reload page" })).toBeTruthy();
  } finally {
    errorSpy.mockRestore();
  }
});

test("missing permission redirects to the unauthorized route", async () => {
  getCurrentUser.mockResolvedValue({ username: "person@example.com" });
  window.history.replaceState({}, "", "/secret");
  render(<BrowserRouter><AuthProvider><Routes>
    <Route element={<ProtectedRoute requiredPermission="admin" />}>
      <Route path="/secret" element={<h1>Secret</h1>} />
    </Route>
    <Route path="/unauthorized" element={<h1>Unauthorized</h1>} />
  </Routes></AuthProvider></BrowserRouter>);
  await screen.findByRole("heading", { name: "Unauthorized" });
});

test("the auth hook reports missing provider context", () => {
  const Consumer = () => { useAuth(); return null; };
  const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    expect(() => render(<Consumer />)).toThrow("useAuth must be used within an AuthProvider");
  } finally {
    errorSpy.mockRestore();
  }
});
