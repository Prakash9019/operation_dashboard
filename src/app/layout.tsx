import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'ServicePulse · Operations Dashboard',
  description: 'A clear morning view of service reliability, latency, and spend.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
