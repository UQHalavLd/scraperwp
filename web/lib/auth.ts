import { createHash, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

export const SESSION_COOKIE_NAME = "fp_admin_session";

function getAdminPassword(): string {
  return (process.env.ADMIN_PASSWORD || "").trim();
}

export function isAdminPasswordConfigured(): boolean {
  return Boolean(getAdminPassword());
}

function getSessionToken(): string {
  const adminPassword = getAdminPassword();
  const secret = process.env.SESSION_SECRET || adminPassword;
  return createHash("sha256")
    .update(`${adminPassword}:${secret}`)
    .digest("hex");
}

export function verifyAdminPassword(input: string): boolean {
  if (!isAdminPasswordConfigured()) return false;
  const expected = Buffer.from(getAdminPassword(), "utf8");
  const actual = Buffer.from(input.trim(), "utf8");
  if (expected.length !== actual.length) {
    return false;
  }
  return timingSafeEqual(expected, actual);
}

export function createSessionCookieValue(): string {
  return getSessionToken();
}

export async function isAuthenticated(): Promise<boolean> {
  if (!isAdminPasswordConfigured()) return false;
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return false;

  const expected = Buffer.from(getSessionToken(), "utf8");
  const actual = Buffer.from(token, "utf8");
  if (expected.length !== actual.length) return false;

  return timingSafeEqual(expected, actual);
}
