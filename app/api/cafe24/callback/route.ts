import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import {
  decodeState,
  exchangeCodeForToken,
  getRedirectUri
} from "@/lib/cafe24";
import {
  isCafe24TokenStoreConfigured,
  trySaveCafe24Token
} from "@/lib/cafe24TokenStore";

type Cafe24OAuthState = {
  mall_id: string;
  nonce: string;
  issued_at: string;
};

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const stateValue = request.nextUrl.searchParams.get("state");

  if (!code || !stateValue) {
    return NextResponse.json(
      { error: "code and state are required" },
      { status: 400 }
    );
  }

  const cookieStore = await cookies();
  const expectedNonce = cookieStore.get("cafe24_oauth_state")?.value;
  const state = decodeState<Cafe24OAuthState>(stateValue);

  if (!expectedNonce || expectedNonce !== state.nonce) {
    return NextResponse.json(
      { error: "OAuth state does not match" },
      { status: 400 }
    );
  }

  const token = await exchangeCodeForToken({
    code,
    mallId: state.mall_id,
    redirectUri: getRedirectUri(request.url)
  });

  if (isCafe24TokenStoreConfigured()) {
    await trySaveCafe24Token({
      mallId: state.mall_id,
      token
    });
  }

  const response = NextResponse.redirect(new URL("/dashboard", request.url));

  response.cookies.delete("cafe24_oauth_state");
  response.cookies.set("cafe24_mall_id", state.mall_id, {
    httpOnly: true,
    sameSite: "lax",
    secure: true,
    path: "/",
    maxAge: 60 * 60 * 24 * 30
  });
  response.cookies.set("cafe24_access_token", token.access_token, {
    httpOnly: true,
    sameSite: "lax",
    secure: true,
    path: "/",
    maxAge: 60 * 60 * 2
  });

  if (token.refresh_token) {
    response.cookies.set("cafe24_refresh_token", token.refresh_token, {
      httpOnly: true,
      sameSite: "lax",
      secure: true,
      path: "/",
      maxAge: 60 * 60 * 24 * 30
    });
  }

  return response;
}
