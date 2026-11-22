import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Counterfile — Claims workspace",
  description: "A source-linked workspace for reviewing synthetic insurance denials.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">Skip to content</a>
        <div className="app-shell">
          <aside className="sidebar">
            <Link className="brand" href="/" aria-label="Counterfile home">
              <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
              Counterfile
            </Link>
            <nav aria-label="Main navigation" className="sidebar-nav">
              <Link className="nav-link nav-claims" href="/">
                <span className="nav-icon folder-icon" aria-hidden="true" /> Workbench
              </Link>
              <Link className="nav-link nav-queue" href="/queue">
                <span className="nav-icon queue-icon" aria-hidden="true" /> Case queue
              </Link>
              <Link className="nav-link nav-rules" href="/rules">
                <span className="nav-icon rules-icon" aria-hidden="true" /> Rules desk
              </Link>
              <Link className="nav-link nav-guide" href="/guide">
                <span className="nav-icon guide-icon" aria-hidden="true" /> Quick start
              </Link>
              <Link className="nav-link nav-status" href="/status">
                <span className="nav-icon status-icon" aria-hidden="true" /> Status
              </Link>
            </nav>
            <div className="sidebar-note">Synthetic records only</div>
          </aside>
          <main className="main" id="main-content">{children}</main>
        </div>
      </body>
    </html>
  );
}
