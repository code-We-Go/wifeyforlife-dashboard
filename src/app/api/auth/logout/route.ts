import { NextResponse } from 'next/server';

function appendClearTokenCookies(response: NextResponse) {
  const isProd = process.env.NODE_ENV === 'production';
  const securePart = isProd ? '; Secure' : '';
  const baseCookie = `token=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax${securePart}`;

  // Clear host-only cookie
  response.headers.append('Set-Cookie', baseCookie);

  // Also clear domain-scoped cookie if NEXT_PUBLIC_DOMAIN is configured
  const domain = process.env.NEXT_PUBLIC_DOMAIN?.trim();
  if (domain) {
    response.headers.append('Set-Cookie', `${baseCookie}; Domain=${domain}`);
  }

  response.headers.set('Cache-Control', 'no-store');
}

export async function POST() {
  try {
    const response = NextResponse.json(
      { message: 'Logged out successfully' },
      { status: 200 }
    );
    appendClearTokenCookies(response);
    return response;
  } catch (error) {
    console.error('Logout error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  try {
    const response = NextResponse.redirect(new URL('/login', request.url));
    appendClearTokenCookies(response);
    return response;
  } catch (error) {
    console.error('Logout error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}