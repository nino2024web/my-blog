import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { OWNER_SESSION_COOKIE, verifyOwnerSession } from "@/lib/session";

export const config = { matcher: ["/write/:path*", "/api/content/:path*"] };



export async function middleware(req: NextRequest) {
  const token = req.cookies.get(OWNER_SESSION_COOKIE)?.value;

  if (!token) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }

  const ok = await verifyOwnerSession(token);
  if (!ok) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  return NextResponse.next();
}
