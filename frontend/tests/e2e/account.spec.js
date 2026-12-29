import { expect, test } from "@playwright/test";
import { Buffer } from "node:buffer";

test("register, restore session, sign out, and sign back in through the real API", async ({ page }) => {
  const email = `vaults-e2e-${Date.now()}@example.com`;
  const password = "Valid1!Password";

  await page.goto("/user");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await expect(page.getByLabel("Email")).toHaveValue(email);
  await expect(page.getByLabel("Password", { exact: true })).toHaveValue(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: email })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: email })).toBeVisible();
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.goto("/user");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("incorrect-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toContainText("Invalid authentication credentials");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: email })).toBeVisible();
});

test("profile settings, password changes, and app session revocation persist", async ({ page, request }) => {
  const email = `vaults-settings-${Date.now()}@example.com`;
  const otherEmail = `vaults-other-${Date.now()}@example.com`;
  const password = "Valid1!Password";
  const newPassword = "Another2!Password";

  await page.goto("/auth/register");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: email })).toBeVisible();

  await page.getByRole("button", { name: "Edit profile" }).click();
  await page.getByLabel("Display name").fill("Ada Lovelace");
  await page.getByLabel("First name").fill("Ada");
  await page.getByLabel("Last name").fill("Lovelace");
  await page.getByLabel("Pronouns").fill("she/her");
  await page.getByLabel("Birthday").fill("1815-12-10");
  await page.getByLabel("City", { exact: true }).fill("London");
  await page.getByLabel("Country").fill("United Kingdom");
  await page.getByLabel("Bio").fill("Mathematician and writer");
  await page.getByLabel("Website").fill("https://example.org/ada");
  await page.getByLabel("Profile photo").setInputFiles({
    name: "avatar.png", mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9sWNJkQAAAAASUVORK5CYII=", "base64"),
  });
  await expect(page.getByText("Profile photo saved.")).toBeVisible();
  await page.getByLabel("Location").fill("London");
  await page.getByLabel("Time zone").selectOption("Europe/London");
  await page.getByLabel("Language").selectOption("es");
  await page.getByLabel("Theme").selectOption("light");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: "Ada Lovelace" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.locator("section.bg-slate-900").first()).toHaveCSS("background-color", "rgb(255, 250, 240)");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Ada Lovelace" })).toBeVisible();
  await expect(page.getByText("London", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("she/her")).toBeVisible();
  await expect(page.getByText("United Kingdom")).toBeVisible();
  await expect(page.getByText("Mathematician and writer")).toBeVisible();
  await expect(page.getByRole("img", { name: "Profile photo" })).toBeVisible();
  await expect.poll(() => page.getByRole("img", { name: "Profile photo" }).evaluate((image) => image.naturalWidth)).toBe(1);
  const privatePhoto = await request.get("http://localhost:18002/api/v1/vault/account/photo");
  expect(privatePhoto.status()).toBe(401);
  await expect(page.getByRole("link", { name: "https://example.org/ada" })).toHaveAttribute("href", "https://example.org/ada");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.goto("/apps");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  const otherRegistration = await request.post("http://localhost:18002/api/v1/vault/auth/register", {
    data: { email: otherEmail, password },
  });
  expect(otherRegistration.status()).toBe(201);
  const otherLogin = await request.post("http://localhost:18002/api/v1/auth/login", {
    data: { email: otherEmail, password }, headers: { Origin: "https://notes.example.com" },
  });
  expect(otherLogin.status()).toBe(200);
  const otherToken = (await otherLogin.json()).token;

  const appLogin = await request.post("http://localhost:18002/api/v1/auth/login", {
    data: { email, password }, headers: { Origin: "https://notes.example.com" },
  });
  expect(appLogin.status()).toBe(200);
  const token = (await appLogin.json()).token;
  const before = await request.get("http://localhost:18002/api/v1/auth/me", { headers: { token } });
  expect(before.status()).toBe(200);

  await page.goto("/apps");
  await expect(page.getByRole("button", { name: /notes.example.com/ })).toBeVisible();
  await page.getByRole("button", { name: /notes.example.com/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "End active sessions" }).click();
  await expect(page.getByText("1 session(s) ended.")).toBeVisible();
  const after = await request.get("http://localhost:18002/api/v1/auth/me", { headers: { token } });
  expect(after.status()).toBe(401);
  const otherAfter = await request.get("http://localhost:18002/api/v1/auth/me", { headers: { token: otherToken } });
  expect(otherAfter.status()).toBe(200);

  await page.goto("/user");
  await page.getByRole("button", { name: "Edit profile" }).click();
  await page.getByRole("button", { name: "Remove photo" }).click();
  await expect(page.getByText("Profile photo removed.")).toBeVisible();
  await expect(page.getByRole("img", { name: "Profile photo" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("img", { name: "Profile photo" })).toHaveCount(0);
  await page.getByLabel("Current password").fill("wrong-password");
  await page.getByLabel("New password", { exact: true }).fill(newPassword);
  await page.getByLabel("Confirm new password").fill(newPassword);
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page.getByRole("alert")).toContainText("Current password is incorrect");
  await page.getByLabel("Current password").fill(password);
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page.getByText("Password updated.")).toBeVisible();
  await page.getByRole("button", { name: "Log out" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toContainText("Invalid authentication credentials");
  await page.getByLabel("Password").fill(newPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Ada Lovelace" })).toBeVisible();

  const newEmail = `vaults-renamed-${Date.now()}@example.com`;
  await page.getByRole("button", { name: "Edit profile" }).click();
  await page.getByLabel("Email address").fill(otherEmail);
  await page.getByLabel("Current password to change email").fill(newPassword);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("alert")).toContainText("Email address is already in use");
  await page.getByLabel("Email address").fill(newEmail);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("link", { name: newEmail })).toBeVisible();
  await page.getByRole("button", { name: "Log out" }).click();
  await page.getByLabel("Email").fill(newEmail);
  await page.getByLabel("Password").fill(newPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Ada Lovelace" })).toBeVisible();
});
