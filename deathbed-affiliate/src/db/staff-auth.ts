// Same hashing as deathbed-admin / deathbed-work so an account number minted
// in one place verifies everywhere. STAFF_ACCOUNT_PEPPER must match across apps.
import { scryptSync, timingSafeEqual } from "node:crypto";

const SCRYPT_KEYLEN = 64;

function pepper(): string {
  const p = process.env.STAFF_ACCOUNT_PEPPER;
  if (!p || p.length < 16) {
    throw new Error("STAFF_ACCOUNT_PEPPER env var missing or too short (>= 16 chars)");
  }
  return p;
}

export function lastFour(n: string): string {
  return n.replace(/\D/g, "").slice(-4);
}

export function verifyAccountNumber(n: string, stored: string): boolean {
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "scrypt") return false;
  const N = Number(parts[1]);
  const salt = Buffer.from(parts[2], "base64");
  const expected = Buffer.from(parts[3], "base64");
  const got = scryptSync(`${pepper()}:${n.replace(/\D/g, "")}`, salt, expected.length, { N });
  return got.length === expected.length && timingSafeEqual(got, expected);
}
