import { NextRequest, NextResponse } from "next/server";

// 文字列長に依存しない定数時間比較（タイミング攻撃対策）
function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  }
  return diff === 0;
}

function isAuthorized(authHeader: string | null, user: string, pass: string): boolean {
  if (!authHeader?.startsWith("Basic ")) return false;
  let decoded: string;
  try {
    decoded = atob(authHeader.slice(6));
  } catch {
    return false;
  }
  const separatorIndex = decoded.indexOf(":");
  if (separatorIndex < 0) return false;
  const inputUser = decoded.slice(0, separatorIndex);
  const inputPass = decoded.slice(separatorIndex + 1);
  // 両方を必ず評価して、どちらが誤りかを時間差で判別させない
  const userOk = safeEqual(inputUser, user);
  const passOk = safeEqual(inputPass, pass);
  return userOk && passOk;
}

// ─────────────────────────────────────────────
// サイトの一時非表示スイッチ（n-bright.jp と同じ方式）
//   true  … 全ページ・全APIが 404 になる
//   false … 通常どおり公開（/hearing-form のBasic認証も有効）
// 戻すときは false にして、main に push する。
// ─────────────────────────────────────────────
const SITE_HIDDEN = true;

export function proxy(req: NextRequest) {
  if (SITE_HIDDEN) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "x-robots-tag": "noindex, nofollow",
        "cache-control": "no-store",
      },
    });
  }

  const path = req.nextUrl.pathname;
  if (!path.startsWith("/hearing-form") && !path.startsWith("/api/hearing-form")) {
    return NextResponse.next();
  }

  const user = process.env.HEARING_FORM_USER;
  const pass = process.env.HEARING_FORM_PASSWORD;

  // 環境変数が未設定の場合は誰も通さない
  if (user && pass && isAuthorized(req.headers.get("authorization"), user, pass)) {
    return NextResponse.next();
  }

  return new NextResponse("Authentication required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Secure Area"' },
  });
}

export const config = {
  // /_next とアイコン類は対象外
  matcher: ["/((?!_next/|favicon\\.ico|icon\\.png|apple-icon\\.png).*)"],
};
