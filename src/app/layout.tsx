import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AudiThor — AI Security Audit",
  description: "Pay-as-you-consume cybersecurity audits powered by AI agents",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ background: '#f8fafc', margin: 0 }}>
        {children}
      </body>
    </html>
  );
}
