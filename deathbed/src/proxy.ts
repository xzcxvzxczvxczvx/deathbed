import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const EMBED_BOTS = [
  "discordbot",
  "telegrambot",
  "twitterbot",
  "facebookexternalhit",
  "slackbot",
  "linkedinbot",
  "whatsapp",
  "skypeuripreview",
  "redditbot",
  "vkshare",
  "applebot",
  "embedly",
];

export function proxy(req: NextRequest) {
  const ua = req.headers.get("user-agent")?.toLowerCase() ?? "";
  if (EMBED_BOTS.some((b) => ua.includes(b))) {
    return new NextResponse(null, { status: 204 });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/|api/|favicon.ico|.*\\..*).*)"],
};
