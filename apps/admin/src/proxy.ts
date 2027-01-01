import { NextResponse, type NextRequest } from "next/server";

const ADMIN_SESSION_COOKIE = "chalte_admin_session";

export function proxy(request: NextRequest) {
  if (!request.cookies.get(ADMIN_SESSION_COOKIE)?.value) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|login|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
