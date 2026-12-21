import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "employee_auth";

export function middleware(req: NextRequest) {
  // Sandbox replica: auth bypassed so the seeded dashboard renders.
  if (process.env.MOCK_DB) return NextResponse.next();
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/login") || pathname.startsWith("/api/login") || pathname.startsWith("/_next") || pathname === "/favicon.ico") {
    return NextResponse.next();
  }
  const cookie = req.cookies.get(SESSION_COOKIE)?.value;
  if (cookie === process.env.WORK_PASSWORD) {
    return NextResponse.next();
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.searchParams.set("next", pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
