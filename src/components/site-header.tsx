import Image from 'next/image';
import Link from 'next/link';

export function SiteHeader() {
  return (
    <header className="flex h-[50px] shrink-0 items-center bg-(--surface-outer) px-4">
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
    </header>
  );
}
