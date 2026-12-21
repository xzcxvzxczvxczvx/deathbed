import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST() {
  const res = NextResponse.redirect(new URL("/login", "http://placeholder"));
  res.cookies.set("sheets_auth", "", { maxAge: 0, path: "/" });
  return res;
}
