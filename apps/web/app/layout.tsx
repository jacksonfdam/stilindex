import type { Metadata, Viewport } from 'next';
import { GeistMono } from 'geist/font/mono';
import { GeistSans } from 'geist/font/sans';
import { Fraunces } from 'next/font/google';
import { Suspense } from 'react';

// Serif display face for screen titles; body and nav stay Geist sans.
const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  display: 'swap',
});
import { BuilderTraySlot } from '@/components/builder/BuilderSlots';
import { ProfileSidebar } from '@/components/profile/ProfileSlots';
import { Header } from '@/components/shell/Header';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'STILINDEX', template: '%s · STILINDEX' },
  description: 'Compare outfits across Swedish fashion stores, within your budget.',
};

export const viewport: Viewport = {
  // Lets the tray pad itself clear of a phone's home indicator.
  viewportFit: 'cover',
  colorScheme: 'dark',
  themeColor: '#0a0a0c',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`dark ${GeistSans.variable} ${GeistMono.variable} ${fraunces.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <a
          href="#content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2"
        >
          Skip to content
        </a>
          <Header />
          <div className="mx-auto flex w-full max-w-7xl flex-1 gap-6 px-4 py-6 sm:px-6">
            <Suspense fallback={<div className="hidden w-80 shrink-0 lg:block" />}>
              <ProfileSidebar />
            </Suspense>
            <main className="min-w-0 flex-1">{children}</main>
          </div>
          <Suspense fallback={null}>
            <BuilderTraySlot />
          </Suspense>
      </body>
    </html>
  );
}
