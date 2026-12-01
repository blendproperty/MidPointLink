import type { Metadata, Viewport } from 'next';
import { Install } from './pwa';
import './style.css';

export const metadata: Metadata = {
  title: 'MidPointLink',
  description: 'Your property services, updates and visitor access in one place.',
  icons: { icon: '/icon-192.png', apple: '/icon-192.png' },
  appleWebApp: { capable: true, title: 'MidPointLink' },
};
export const viewport: Viewport = { themeColor: '#122c2c' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en-ZA"><body>{children}<Install /></body></html>;
}
