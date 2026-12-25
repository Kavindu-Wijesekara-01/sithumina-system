"use client";

import React, { useState } from "react";
import { usePathname } from "next/navigation";
import { TopBar } from "./TopBar";
import { Sidebar } from "./Sidebar";
import { MobileDrawer } from "./MobileDrawer";
import { BottomNav } from "./BottomNav";
import { Footer } from "./Footer";

interface AppShellProps {
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();

  // Completely isolate Admin Dashboard from public website navbars, sidebar, and footer
  const isAdminRoute = pathname?.startsWith("/admin");
  if (isAdminRoute) {
    return (
      <div className="min-h-screen bg-[#F7F5EE] text-[#26231B] flex flex-col font-sans antialiased">
        {children}
      </div>
    );
  }

  return (
    <div className="relative flex flex-col min-h-screen bg-[var(--bg)] text-[var(--ink)]">
      {/* Fills the notches beside the bar's curved corners at the top of a page, where every page starts yellow */}
      <div className="absolute inset-x-0 top-0 h-[calc(min(100vw,600px)*60/390+env(safe-area-inset-top))] bg-[var(--y)] lg:hidden" aria-hidden="true" />
      {/* Top Bar for Desktop and Mobile */}
      <TopBar onOpenMobileMenu={() => setMobileMenuOpen(true)} />

      {/* Accessible Mobile Slide-in Drawer */}
      <MobileDrawer
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />

      {/* Main App Container */}
      <div className="flex flex-1 w-full max-w-[1920px] mx-auto min-h-0">
        {/* Sticky Desktop Sidebar (240px) */}
        <Sidebar />

        {/* Main Routed Content Column */}
        <div className="flex-1 min-w-0 flex flex-col">
          <div className="flex-1 flex flex-col min-h-0">
            {children}
          </div>
          {/* Footer at the end of the main content column */}
          <Footer />
        </div>
      </div>

      {/* Mobile and Tablet Fixed Bottom Navigation Bar (<1024px) */}
      <BottomNav />
    </div>
  );
};
