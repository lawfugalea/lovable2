// src/components/Layout.tsx
import React, { ReactNode } from 'react';
import Link from 'next/link';
import Image from 'next/image';

interface LayoutProps { children: ReactNode }

const NAV = [
  { href: '/',         label: 'Home' },
  { href: '/shopping', label: 'Shopping' },
  // { href: '/dashboard', label: 'Finances (v1)' },
  { href: '/finances', label: 'Finances' },
  { href: '/settings', label: 'Household' },
];

export default function Layout({ children }: LayoutProps) {
  // Read pathname only on the client to avoid SSR issues
  const [path, setPath] = React.useState<string>('');
  React.useEffect(() => { setPath(window.location.pathname); }, []);

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="sticky top-0 z-50 text-white bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center gap-3">
          {/* Brand (logo + wordmark) */}
          <Link href="/" className="flex items-center gap-2 shrink-0 group">
            <span className="relative inline-flex items-center justify-center">
              {/* Put /public/logo.png in your repo */}
              <Image
                src="/logo.png"
                alt="HouseFlow"
                width={50}
                height={50}
                className="rounded-md shadow-sm ring-1 ring-white/20"
                priority
              />
            </span>
            <span className="font-bold text-lg text-white/95 group-hover:text-white">
             
            </span>
          </Link>

          {/* horizontal scroll on mobile */}
          <nav className="ml-auto w-full sm:w-auto overflow-x-auto whitespace-nowrap [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div className="inline-flex gap-1">
              {NAV.map(({ href, label }) => {
                const active = path === href;
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex items-center px-3 py-2 rounded-full text-sm
                      ${active ? 'bg-white/25 text-white font-medium' : 'text-white/90 hover:text-white hover:bg-white/15'}
                      focus:outline-none focus:ring-2 focus:ring-white/50`}
                  >
                    {label}
                  </Link>
                );
              })}
            </div>
          </nav>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-3 sm:px-4 py-5">{children}</main>
    </div>
  );
}
