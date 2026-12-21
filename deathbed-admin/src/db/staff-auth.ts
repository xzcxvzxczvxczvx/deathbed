// Staff account number hashing — same pattern in admin + work.
// Numbers are 16 random digits, displayed grouped as 4-4-4-4 (Mullvad style),
// stored only as scrypt hashes salted per row and peppered with the
// STAFF_ACCOUNT_PEPPER env var so a DB leak alone reveals nothing.
import { randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";

const SCRYPT_KEYLEN = 64;
const SCRYPT_COST = 16384; // N — 2^14

function pepper(): string {
  const p = process.env.STAFF_ACCOUNT_PEPPER;
  if (!p || p.length < 16) {
    throw new Error("STAFF_ACCOUNT_PEPPER env var missing or too short (>= 16 chars)");
  }
  return p;
}

export function generateAccountNumber(): string {
  // 16 random digits, no leading-zero stripping — every digit is uniform.
  let out = "";
  for (let i = 0; i < 16; i++) out += randomInt(0, 10);
  return out;
}

export function formatAccountNumber(n: string): string {
  const clean = n.replace(/\D/g, "");
  return clean.match(/.{1,4}/g)?.join(" ") ?? clean;
}

export function lastFour(n: string): string {
  return n.replace(/\D/g, "").slice(-4);
}

export function hashAccountNumber(n: string): string {
  const salt = randomBytes(16);
  const key = scryptSync(`${pepper()}:${n.replace(/\D/g, "")}`, salt, SCRYPT_KEYLEN, { N: SCRYPT_COST });
  return `scrypt$${SCRYPT_COST}$${salt.toString("base64")}$${key.toString("base64")}`;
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
