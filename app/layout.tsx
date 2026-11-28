import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";
import "./review.css";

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
          <header className="sidebar">
            <div className="shell-header">
              <Link className="brand" href="/" aria-label="Counterfile home">
                <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
                Counterfile
              </Link>
              <nav aria-label="Main navigation" className="sidebar-nav">
                <Link className="nav-link nav-claims" href="/">Workbench</Link>
                <Link className="nav-link nav-queue" href="/queue">Case queue</Link>
                <Link className="nav-link nav-rules" href="/rules">Rules desk</Link>
                <Link className="nav-link nav-guide" href="/guide">Quick start</Link>
                <Link className="nav-link nav-status" href="/status">Status</Link>
              </nav>
              <div className="sidebar-note">Synthetic records only</div>
            </div>
          </header>
          <main className="main" id="main-content">{children}</main>
        </div>
      </body>
    </html>
  );
}
