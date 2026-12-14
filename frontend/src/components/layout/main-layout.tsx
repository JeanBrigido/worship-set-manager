"use client";

import { usePathname } from "next/navigation";
import { Header } from "./header";

interface MainLayoutProps {
  children: React.ReactNode;
}

export function MainLayout({ children }: MainLayoutProps) {
  const pathname = usePathname();
  // The guitar practice section has its own full-screen layout and navigation.
  if (pathname?.startsWith("/guitar")) return <>{children}</>;

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main id="main-content" className="container mx-auto py-6" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}