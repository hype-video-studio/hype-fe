import { LogOut, User } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { cookies } from 'next/headers';

const apiUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

async function getSignedInEmail(): Promise<string | null> {
  const session = (await cookies()).get('HYPE_SESSION');
  if (!session?.value) return null;

  try {
    const response = await fetch(`${apiUrl}/api/auth/me`, {
      headers: { Cookie: `HYPE_SESSION=${encodeURIComponent(session.value)}` },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(3000)
    });
    if (!response.ok) return null;
    const user = await response.json();
    return typeof user.email === 'string' ? user.email : null;
  } catch {
    return null;
  }
}

export async function SiteHeader() {
  const email = await getSignedInEmail();

  return (
    <header className="flex h-[50px] shrink-0 items-center justify-between bg-surface-outer px-4">
      <Link
        href="/"
        aria-label="Hype 홈"
        className="inline-flex items-center gap-2"
      >
        <Image
          src="/images/brand/hype-header-logo.svg"
          alt=""
          width={610}
          height={417}
          className="block h-8 w-auto"
        />
        <span className="text-lg leading-none font-bold tracking-tight text-slate-100">
          Hype
        </span>
      </Link>
      {email ? (
        <>
          <button
            type="button"
            popoverTarget="account-menu"
            aria-label={`${email} 계정 메뉴`}
            className="inline-flex size-9 cursor-pointer items-center justify-center rounded-lg text-slate-100 hover:bg-white/10"
          >
            <User aria-hidden="true" size={22} />
          </button>
          <div
            id="account-menu"
            popover="auto"
            className="inset-auto top-[46px] right-4 m-0 w-60 rounded-xl border border-white/10 bg-[#202027] p-1.5 text-slate-100 shadow-xl shadow-black/40"
          >
            <p className="truncate px-2.5 py-2 text-sm text-slate-400">
              {email}
            </p>
            <form method="post" action={`${apiUrl}/api/auth/logout`}>
              <button
                type="submit"
                className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm font-medium hover:bg-white/10"
              >
                <LogOut aria-hidden="true" size={16} />
                로그아웃
              </button>
            </form>
          </div>
        </>
      ) : (
        <div className="flex items-center gap-2">
          <span
            id="login-failed"
            role="alert"
            className="hidden text-sm text-red-300 target:inline"
          >
            로그인에 실패했습니다. 다시 시도해 주세요.
          </span>
          <a
            href={`${apiUrl}/oauth2/authorization/google`}
            className="inline-flex min-h-8 cursor-pointer items-center justify-center whitespace-nowrap rounded-lg bg-[#3182f6] px-3 py-1.5 text-sm leading-4 font-semibold text-white"
          >
            로그인
          </a>
        </div>
      )}
    </header>
  );
}
