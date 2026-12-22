'use client';
import { usePathname } from 'next/navigation';
// Private proposal URLs must never reach advertising, analytics or public chat.
export default function PublicWebsiteOnly({ children }) {
  const pathname = usePathname();
  return pathname?.startsWith('/proposta/') ? null : children;
}
