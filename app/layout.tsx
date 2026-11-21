import type { Metadata } from "next";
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
            <a className="brand" href="/" aria-label="Counterfile home">
              <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
              Counterfile
            </a>
            <nav aria-label="Main navigation" className="sidebar-nav">
              <a className="nav-link nav-claims" href="/">
                <span className="nav-icon folder-icon" aria-hidden="true" /> Claims workspace
              </a>
              <a className="nav-link nav-status" href="/status">
                <span className="nav-icon status-icon" aria-hidden="true" /> System status
              </a>
            </nav>
            <div className="sidebar-note">Synthetic records only</div>
          </aside>
          <main className="main" id="main-content">{children}</main>
        </div>
      </body>
    </html>
  );
}
