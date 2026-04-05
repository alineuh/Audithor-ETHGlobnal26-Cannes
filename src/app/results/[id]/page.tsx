"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { AuditFinding } from "@/types/audit";
import AudithorLogo from "@/components/external/AudithorLogo";

const SEV: Record<string, { border: string; badge: string; text: string }> = {
  CRITICAL: { border: '#dc2626', badge: '#fef2f2', text: '#dc2626' },
  HIGH: { border: '#ea580c', badge: '#fff7ed', text: '#ea580c' },
  MEDIUM: { border: '#d97706', badge: '#fffbeb', text: '#d97706' },
  LOW: { border: '#2563eb', badge: '#eff6ff', text: '#2563eb' },
  INFO: { border: '#64748b', badge: '#f8fafc', text: '#64748b' },
};

function FindingCard({ finding }: { finding: AuditFinding }) {
  const s = SEV[finding.severity] ?? SEV.LOW;
  return (
    <div style={{
      borderRadius: 0,
      background: '#ffffff',
      border: '1px solid #e2e8f0',
      borderLeft: `3px solid ${s.border}`,
      padding: '12px 14px',
      display: 'flex', flexDirection: 'column', gap: 6,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{
          fontSize: 9, fontWeight: 700, padding: '2px 6px',
          borderRadius: 0, letterSpacing: '0.06em',
          fontFamily: 'JetBrains Mono, monospace',
          background: s.badge, color: s.text, flexShrink: 0,
        }}>{finding.severity}</span>
        <span style={{ fontSize: 13, fontWeight: 600, color: '#f1f5f9' }}>
          {finding.title}
        </span>
      </div>
      {finding.line > 0 && (
        <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: '#94a3b8' }}>
          line {finding.line}
        </div>
      )}
      {finding.description && (
        <div style={{ fontSize: 12, color: '#475569', lineHeight: 1.6 }}>
          {finding.description}
        </div>
      )}
    </div>
  );
}

export default function ResultsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [encrypted, setEncrypted] = useState<string>("");
  const [hash, setHash] = useState<string>("");
  const [auditId, setAuditId] = useState<string>("");
  const [customerAddress, setCustomerAddress] = useState<string>("");
  const [meta, setMeta] = useState<any>(null);
  const [decrypted, setDecrypted] = useState<AuditFinding[] | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);

  useEffect(() => {
    fetch(`/api/audit/${id}/results`)
      .then((res) => res.json())
      .then((data) => {
        setEncrypted(data.encrypted);
        setHash(data.hash);
        setAuditId(data.auditId ?? id);
        setCustomerAddress(data.customerAddress ?? 'demo');
        setMeta(data.meta);
      })
      .catch(console.error);
  }, [id]);

  async function handleDecrypt() {
    try {
      setIsDecrypting(true);
      // Call server-side decryption API (uses CRE AES-256-GCM)
      const res = await fetch(`/api/audit/${id}/decrypt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ encrypted, auditId, customerAddress }),
      });
      const data = await res.json();
      const findings: AuditFinding[] = (Array.isArray(data.findings) ? data.findings : []).map((f: any) => ({
        severity: (f.severity ?? 'LOW').toUpperCase(),
        title: f.title ?? 'Unknown',
        line: f.location?.line ?? f.line ?? 0,
        description: f.description ?? '',
      }));
      setDecrypted(findings);
    } catch (err) {
      console.error("Decryption failed:", err);
    } finally {
      setIsDecrypting(false);
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: '#f8fafc', backgroundImage: 'linear-gradient(rgba(226,232,240,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(226,232,240,0.5) 1px, transparent 1px)', backgroundSize: '40px 40px', backgroundAttachment: 'fixed', color: '#0f172a', fontFamily: "'Times New Roman', Times, serif" }}>
      {/* Navbar */}
      <nav style={{
        height: 60,
        background: '#ffffff',
        borderBottom: '1px solid #e2e8f0',
        display: 'flex', alignItems: 'center',
        padding: '0 24px', gap: 12,
      }}>
        <button onClick={() => router.push('/audit')} style={{
          background: 'none', border: 'none', cursor: 'pointer',
          display: 'flex', alignItems: 'center', gap: 10, padding: 0,
        }}>
          <AudithorLogo size={28} />
          <span style={{ fontSize: 15, fontWeight: 800 }}>
            <span style={{ color: '#2563eb' }}>Audi</span>
            <span style={{ color: '#1e3a5f' }}>thor</span>
          </span>
        </button>
        <div style={{
          background: '#eff6ff', border: '1px solid #bfdbfe',
          color: '#2563eb', borderRadius: 0, padding: '3px 10px',
          fontSize: 11, fontWeight: 600, letterSpacing: '0.08em',
          fontFamily: 'JetBrains Mono, monospace',
        }}>RESULTS</div>
        <div style={{ flex: 1 }} />
        <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 11, color: '#94a3b8' }}>
          audit/{id}
        </span>
      </nav>

      <div style={{ maxWidth: 900, margin: '0 auto', padding: '40px 24px 80px' }}>
        {decrypted === null ? (
          /* Encrypted view */
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24, textAlign: 'center', paddingTop: 60 }}>
            <div style={{
              width: 80, height: 80, borderRadius: 0,
              background: '#eff6ff',
              border: '1px solid #bfdbfe',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 36,
            }}>—</div>

            <h1 style={{ fontSize: 28, fontWeight: 900, letterSpacing: '-0.03em' }}>
              Results are encrypted
            </h1>
            <p style={{ fontSize: 14, color: '#475569', maxWidth: 480, lineHeight: 1.7 }}>
              Protected by Chainlink Confidential Compute (CRE).
              Audit results were processed inside a Trusted Execution Environment.
              Only authorized parties can decrypt.
            </p>

            <div style={{
              width: '100%', maxWidth: 560,
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 0, padding: '16px 20px',
              textAlign: 'left',
            }}>
              <div style={{
                fontSize: 9, fontWeight: 700, color: '#475569',
                letterSpacing: '0.1em', fontFamily: 'JetBrains Mono, monospace',
                marginBottom: 8,
              }}>INTEGRITY HASH (ON-CHAIN)</div>
              <div style={{
                fontFamily: 'JetBrains Mono, monospace',
                fontSize: 12, color: '#60a5fa',
                wordBreak: 'break-all', lineHeight: 1.6,
              }}>
                {hash || "Loading..."}
              </div>
            </div>

            {meta && (
              <div style={{ display: 'flex', gap: 24 }}>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 18, fontWeight: 800, color: '#2563eb' }}>
                    {meta.findingsCount ?? 0}
                  </div>
                  <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 4 }}>Findings</div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 18, fontWeight: 800, color: '#10b981' }}>
                    {typeof meta.totalPaid === 'number' ? meta.totalPaid.toFixed(2) : '0'}
                  </div>
                  <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 4 }}>HBAR Paid</div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 18, fontWeight: 800, color: '#f1f5f9' }}>
                    {typeof meta.duration === 'number' ? `${meta.duration}s` : '—'}
                  </div>
                  <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 4 }}>Duration</div>
                </div>
              </div>
            )}

            <button
              onClick={handleDecrypt}
              disabled={isDecrypting || !encrypted}
              style={{
                background: isDecrypting
                  ? 'rgba(37,99,235,0.1)'
                  : 'linear-gradient(135deg, #1d4ed8, #2563eb)',
                color: isDecrypting ? '#3b82f6' : 'white',
                border: isDecrypting ? '1px solid rgba(37,99,235,0.3)' : 'none',
                borderRadius: 0, padding: '16px 40px',
                fontSize: 15, fontWeight: 800,
                cursor: isDecrypting || !encrypted ? 'not-allowed' : 'pointer',
                fontFamily: "'Times New Roman', Times, serif",
                boxShadow: isDecrypting ? 'none' : '0 4px 24px rgba(37,99,235,0.35)',
                opacity: !encrypted ? 0.5 : 1,
                transition: 'all 0.2s',
              }}
            >
              {isDecrypting ? "Decrypting via Chainlink CRE..." : "Decrypt Results"}
            </button>
          </div>
        ) : (
          /* Decrypted view */
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h1 style={{ fontSize: 24, fontWeight: 900, letterSpacing: '-0.03em' }}>
                Audit Results
              </h1>
              <div style={{
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                color: '#10b981', borderRadius: 0, padding: '5px 14px',
                fontSize: 11, fontWeight: 700,
                fontFamily: 'JetBrains Mono, monospace',
              }}>DECRYPTED</div>
            </div>

            {/* Stats */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
              <div style={{
                background: '#ffffff', border: '1px solid #e2e8f0',
                borderRadius: 0, padding: '16px 20px',
              }}>
                <div style={{ fontSize: 9, fontWeight: 700, color: '#475569', letterSpacing: '0.1em', fontFamily: 'JetBrains Mono, monospace', marginBottom: 8 }}>HBAR PAID</div>
                <div style={{ fontSize: 24, fontWeight: 900, color: '#10b981', fontFamily: 'JetBrains Mono, monospace' }}>
                  {typeof meta?.totalPaid === "number" ? meta.totalPaid.toFixed(2) : "0"}
                </div>
              </div>
              <div style={{
                background: '#ffffff', border: '1px solid #e2e8f0',
                borderRadius: 0, padding: '16px 20px',
              }}>
                <div style={{ fontSize: 9, fontWeight: 700, color: '#475569', letterSpacing: '0.1em', fontFamily: 'JetBrains Mono, monospace', marginBottom: 8 }}>FINDINGS</div>
                <div style={{ fontSize: 24, fontWeight: 900, color: '#f1f5f9', fontFamily: 'JetBrains Mono, monospace' }}>
                  {decrypted.length}
                </div>
              </div>
              <div style={{
                background: '#ffffff', border: '1px solid #e2e8f0',
                borderRadius: 0, padding: '16px 20px',
              }}>
                <div style={{ fontSize: 9, fontWeight: 700, color: '#475569', letterSpacing: '0.1em', fontFamily: 'JetBrains Mono, monospace', marginBottom: 8 }}>DURATION</div>
                <div style={{ fontSize: 24, fontWeight: 900, color: '#f1f5f9', fontFamily: 'JetBrains Mono, monospace' }}>
                  {typeof meta?.duration === "number" ? `${meta.duration}s` : "—"}
                </div>
              </div>
            </div>

            {/* Findings */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {decrypted.map((f, i) => <FindingCard key={`${f.title}-${i}`} finding={f} />)}
            </div>

            {/* Hashscan link */}
            {meta?.topicId && (
              <a
                href={`https://hashscan.io/testnet/topic/${meta.topicId}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  fontSize: 12, color: '#60a5fa',
                  fontFamily: 'JetBrains Mono, monospace',
                  textDecoration: 'underline',
                }}
              >
                Verify audit log on Hashscan &rarr;
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
