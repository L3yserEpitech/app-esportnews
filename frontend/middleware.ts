import { NextResponse, type NextRequest } from 'next/server';
import { isBlockedCrawler, isBlockedCrawlerIp } from './app/lib/crawlers';
import { CANONICAL_ORIGIN, hostPolicy } from './app/lib/canonicalHost';

// robots.txt only asks: a crawler keeps its cached copy for hours or days, and
// some ignore it. A 403 at the edge stops the page load, hence every API call
// the page would make, immediately. robots.txt itself stays readable so the
// disallow can still be picked up.
export function middleware(request: NextRequest) {
  // Vercel puts the client address first in x-forwarded-for.
  const clientIp = request.headers.get('x-forwarded-for')?.split(',')[0] ?? request.headers.get('x-real-ip');
  if (isBlockedCrawler(request.headers.get('user-agent')) || isBlockedCrawlerIp(clientIp)) {
    return new NextResponse(null, { status: 403 });
  }
  const policy = hostPolicy(request.headers.get('host'));
  if (policy === 'redirect') {
    return NextResponse.redirect(`${CANONICAL_ORIGIN}${request.nextUrl.pathname}${request.nextUrl.search}`, 308);
  }
  const response = NextResponse.next();
  if (policy === 'noindex') response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return response;
}

export const config = {
  matcher: ['/((?!robots\\.txt|_next/static|_next/image|favicon\\.ico).*)'],
};
