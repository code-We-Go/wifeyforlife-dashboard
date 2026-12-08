import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

function base64UrlToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function isTokenValid(token: string): Promise<boolean> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;

    const [headerB64, payloadB64, sigB64] = parts;
    const decoder = new TextDecoder();
    const header = JSON.parse(decoder.decode(base64UrlToUint8Array(headerB64)));
    if (header?.alg !== 'HS256') return false;

    const payload = JSON.parse(decoder.decode(base64UrlToUint8Array(payloadB64)));
    if (
      typeof payload?.exp === 'number' &&
      payload.exp <= Math.floor(Date.now() / 1000)
    ) {
      return false;
    }

    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(JWT_SECRET),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );

    const signature = base64UrlToUint8Array(sigB64);
    const data = encoder.encode(`${headerB64}.${payloadB64}`);
    return await crypto.subtle.verify('HMAC', key, signature, data);
  } catch {
    return false;
  }
}

function appendClearTokenCookies(response: NextResponse) {
  const isProd = process.env.NODE_ENV === 'production';
  const securePart = isProd ? '; Secure' : '';
  const baseCookie = `token=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax${securePart}`;

  response.headers.append('Set-Cookie', baseCookie);

  const domain = process.env.NEXT_PUBLIC_DOMAIN?.trim();
  if (domain) {
    response.headers.append('Set-Cookie', `${baseCookie}; Domain=${domain}`);
  }
}

export async function middleware(request: NextRequest) {
  const protectedRoutes = ["/pages"];
  const publicRoutes = ["/login", "/create-admin"];
  const path = request.nextUrl.pathname;

  // Allow access to static files and API routes
  if (
    path.startsWith('/_next') ||
    path.startsWith('/static') ||
    path.startsWith('/images') ||
    path.startsWith('/api/auth') ||
    path === '/favicon.ico'
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get('token')?.value;
  const hasValidToken = token ? await isTokenValid(token) : false;
  const isProtectedRoute = protectedRoutes.some(route => path.startsWith(route));
  const isPublicRoute = publicRoutes.includes(path);

  // If trying to access protected route or homepage without a valid token
  if ((isProtectedRoute || path === '/') && !hasValidToken) {
    const response = NextResponse.redirect(new URL('/login', request.url));
    if (token) {
      // Clear stale/expired cookie so user is not stuck in a loop
      appendClearTokenCookies(response);
    }
    return response;
  }

  // If trying to access public route with a valid token
  if (isPublicRoute && hasValidToken) {
    return NextResponse.redirect(new URL('/', request.url));
  }

  // If visiting a public route with an expired/invalid cookie, clear it
  if (isPublicRoute && token && !hasValidToken) {
    const response = NextResponse.next();
    appendClearTokenCookies(response);
    return response;
  }

  // Allow access to all other routes
  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api/auth (auth API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    '/((?!api/auth|_next/static|_next/image|favicon.ico).*)',
  ],
};