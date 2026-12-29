import { beforeEach, expect, test, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AppManagment from "../src/pages/AppManagment";
import { endAppSessions, getAppSessions } from "../src/services/Account";

vi.mock("../src/services/Account", () => ({
  getAppSessions: vi.fn(), endAppSessions: vi.fn(),
  accountError: (_error, fallback) => fallback,
}));
vi.mock("../src/auth/AuthProvider", () => ({
  useAuth: () => ({ accountPreferences: { language: "en", time_zone: "UTC" } }),
}));

const signIns = [
  { origin: "https://notes.example.com", last_sign_in: "2026-12-25T12:00:00Z", sign_in_count: 3, active_sessions: 2, recent_sign_ins: ["2026-12-25T12:00:00Z"] },
  { origin: "https://tasks.example.com", last_sign_in: "2026-12-24T12:00:00Z", sign_in_count: 1, active_sessions: 0, recent_sign_ins: ["2026-12-24T12:00:00Z"] },
];

beforeEach(() => {
  getAppSessions.mockResolvedValue(signIns);
  endAppSessions.mockResolvedValue({ sessions_ended: 2 });
});

test("app search, session filters and clear filters use recorded sign-ins", async () => {
  const user = userEvent.setup();
  render(<AppManagment />);
  await screen.findByText("2 of 2 applications shown");
  await user.click(screen.getByRole("button", { name: "Active sessions" }));
  expect(screen.getByText("1 of 2 applications shown")).toBeTruthy();
  expect(screen.getByRole("button", { name: /notes.example.com/ })).toBeTruthy();
  await user.type(screen.getByPlaceholderText("Search apps"), "no matching app");
  expect(screen.getByText("No apps match your filters.")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Clear filters" }));
  expect(screen.getByText("2 of 2 applications shown")).toBeTruthy();
});

test("app details revoke real sessions and refresh the count", async () => {
  const user = userEvent.setup();
  getAppSessions.mockResolvedValueOnce(signIns).mockResolvedValueOnce([
    { ...signIns[0], active_sessions: 0 }, signIns[1],
  ]);
  render(<AppManagment />);
  await screen.findByText("2 of 2 applications shown");
  await user.click(screen.getByRole("button", { name: "list view" }));
  expect(screen.getByRole("button", { name: "list view" }).getAttribute("aria-pressed")).toBe("true");
  const card = screen.getByRole("button", { name: /notes.example.com/ });
  await user.click(card);
  expect(screen.getByRole("dialog")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "End active sessions" }));
  await screen.findByText("2 session(s) ended.");
  expect(endAppSessions).toHaveBeenCalledWith("https://notes.example.com");
  expect(screen.getByRole("button", { name: "End active sessions" }).disabled).toBe(true);
  await user.click(screen.getByRole("button", { name: "Close" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(card));
});

test("an account with no application sign-ins sees an honest empty state", async () => {
  getAppSessions.mockResolvedValue([]);
  render(<AppManagment />);
  expect(await screen.findByText("No application sign-ins recorded yet.")).toBeTruthy();
  expect(screen.queryByText("Scrappy's Scrapyard")).toBeNull();
});

test("loading errors can be retried without showing sample applications", async () => {
  const user = userEvent.setup();
  getAppSessions.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(signIns);
  render(<AppManagment />);
  expect((await screen.findByRole("alert")).textContent).toContain("could not be loaded");
  await user.click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByText("2 of 2 applications shown")).toBeTruthy();
});

test("revocation errors leave sessions active and the dialog can close with Escape", async () => {
  const user = userEvent.setup();
  endAppSessions.mockRejectedValue(new Error("offline"));
  render(<AppManagment />);
  await screen.findByText("2 of 2 applications shown");
  await user.click(screen.getByRole("button", { name: /notes.example.com/ }));
  await user.click(screen.getByRole("button", { name: "End active sessions" }));
  expect((await screen.findByRole("alert")).textContent).toContain("could not be ended");
  expect(screen.getByRole("button", { name: "End active sessions" }).disabled).toBe(false);
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("unattributed sign-ins are shown without claiming a known application", async () => {
  const user = userEvent.setup();
  getAppSessions.mockResolvedValue([...signIns, {
    origin: null, last_sign_in: "2026-12-23T12:00:00Z", sign_in_count: 1,
    active_sessions: 0, recent_sign_ins: ["2026-12-23T12:00:00Z"],
  }]);
  render(<AppManagment />);
  await screen.findByText("3 of 3 applications shown");
  await user.click(screen.getByRole("button", { name: "Signed out" }));
  expect(screen.getByText("2 of 3 applications shown")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: /Unattributed application/ }));
  expect(screen.getByRole("dialog")).toBeTruthy();
  expect(screen.getByRole("button", { name: "End active sessions" }).disabled).toBe(true);
});
