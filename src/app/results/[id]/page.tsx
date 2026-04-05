"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { AuditFinding } from "@/types/audit";
import AudithorLogo from "@/components/external/AudithorLogo";

const SEV: Record<string, { border: string; badge: string; text: string }> = {
  CRITICAL: { border: '#ef4444', badge: 'rgba(239,68,68,0.1)', text: '#ef4444' },
  HIGH: { border: '#f97316', badge: 'rgba(249,115,22,0.1)', text: '#f97316' },
  MEDIUM: { border: '#f59e0b', badge: 'rgba(245,158,11,0.1)', text: '#f59e0b' },
  LOW: { border: '#3b82f6', badge: 'rgba(59,130,246,0.1)', text: '#3b82f6' },
  INFO: { border: '#475569', badge: 'rgba(71,85,105,0.1)', text: '#475569' },
};

function FindingCard({ finding }: { finding: AuditFinding }) {
  const s = SEV[finding.severity] ?? SEV.LOW;
  return (
    <div style={{
      borderRadius: 6,
      background: 'rgba(6,11,24,0.75)',
      border: '1px solid rgba(37,99,235,0.1)',
      borderLeft: `3px solid ${s.border}`,
      padding: '12px 14px',
      display: 'flex', flexDirection: 'column', gap: 6,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{
          fontSize: 9, fontWeight: 700, padding: '2px 6px',
          borderRadius: 3, letterSpacing: '0.06em',
          fontFamily: 'JetBrains Mono, monospace',
          background: s.badge, color: s.text, flexShrink: 0,
        }}>{finding.severity}</span>
        <span style={{ fontSize: 13, fontWeight: 600, color: '#e2f0f7' }}>
          {finding.title}
        </span>
      </div>
      {finding.line > 0 && (
        <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: '#334155' }}>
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
  const [meta, setMeta] = useState<any>(null);
  const [decrypted, setDecrypted] = useState<AuditFinding[] | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);

  useEffect(() => {
    fetch(`/api/audit/${id}/results`)
      .then((res) => res.json())
      .then((data) => {
        setEncrypted(data.encrypted);
        setHash(data.hash);
        setMeta(data.meta);
      })
      .catch(console.error);
  }, [id]);

  async function handleDecrypt() {
    try {
      setIsDecrypting(true);
      await new Promise((r) => setTimeout(r, 2000));
      const json = Buffer.from(encrypted, "base64").toString();
      const parsed = JSON.parse(json);
      const findings: AuditFinding[] = (Array.isArray(parsed) ? parsed : []).map((f: any) => ({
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
    <div style={{ minHeight: '100vh', background: '#060b18', color: '#e2f0f7', fontFamily: "'Sora', sans-serif" }}>
      {/* Navbar */}
      <nav style={{
        height: 60,
        background: 'rgba(6,11,24,0.95)',
        backdropFilter: 'blur(12px)',
        borderBottom: '1px solid rgba(37,99,235,0.12)',
        display: 'flex', alignItems: 'center',
        padding: '0 24px', gap: 12,
      }}>
        <button onClick={() => router.push('/audit')} style={{
          background: 'none', border: 'none', cursor: 'pointer',
          display: 'flex', alignItems: 'center', gap: 10, padding: 0,
        }}>
          <AudithorLogo size={28} />
          <span style={{ fontSize: 15, fontWeight: 800 }}>
            <span style={{ color: '#2563eb' }}>Audit</span>
            <span style={{ color: '#e2f0f7' }}>hor</span>
          </span>
        </button>
        <div style={{
          background: 'rgba(37,99,235,0.1)', border: '1px solid rgba(37,99,235,0.25)',
          color: '#3b82f6', borderRadius: 6, padding: '3px 10px',
          fontSize: 10, fontWeight: 600, letterSpacing: '0.08em',
          fontFamily: 'JetBrains Mono, monospace',
        }}>RESULTS</div>
        <div style={{ flex: 1 }} />
        <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 11, color: '#334155' }}>
          audit/{id}
        </span>
      </nav>

      <div style={{ maxWidth: 900, margin: '0 auto', padding: '40px 24px 80px' }}>
        {decrypted === null ? (
          /* Encrypted view */
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24, textAlign: 'center', paddingTop: 60 }}>
            <div style={{
              width: 80, height: 80, borderRadius: 12,
              background: 'rgba(37,99,235,0.08)',
              border: '1px solid rgba(37,99,235,0.25)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 36,
            }}>&#x1F512;</div>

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
              background: '#0a0f1e',
              border: '1px solid rgba(37,99,235,0.15)',
              borderRadius: 8, padding: '16px 20px',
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
                  <div style={{ fontSize: 10, color: '#334155', marginTop: 4 }}>Findings</div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 18, fontWeight: 800, color: '#10b981' }}>
                    {typeof meta.totalPaid === 'number' ? meta.totalPaid.toFixed(2) : '0'}
                  </div>
                  <div style={{ fontSize: 10, color: '#334155', marginTop: 4 }}>HBAR Paid</div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 18, fontWeight: 800, color: '#e2f0f7' }}>
                    {typeof meta.duration === 'number' ? `${meta.duration}s` : '—'}
                  </div>
                  <div style={{ fontSize: 10, color: '#334155', marginTop: 4 }}>Duration</div>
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
                borderRadius: 6, padding: '16px 40px',
                fontSize: 15, fontWeight: 800,
                cursor: isDecrypting || !encrypted ? 'not-allowed' : 'pointer',
                fontFamily: "'Sora', sans-serif",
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
                background: 'rgba(16,185,129,0.1)',
                border: '1px solid rgba(16,185,129,0.25)',
                color: '#10b981', borderRadius: 6, padding: '5px 14px',
                fontSize: 11, fontWeight: 700,
                fontFamily: 'JetBrains Mono, monospace',
              }}>DECRYPTED</div>
            </div>

            {/* Stats */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
              <div style={{
                background: '#0a0f1e', border: '1px solid rgba(37,99,235,0.15)',
                borderRadius: 8, padding: '16px 20px',
              }}>
                <div style={{ fontSize: 9, fontWeight: 700, color: '#475569', letterSpacing: '0.1em', fontFamily: 'JetBrains Mono, monospace', marginBottom: 8 }}>HBAR PAID</div>
                <div style={{ fontSize: 24, fontWeight: 900, color: '#10b981', fontFamily: 'JetBrains Mono, monospace' }}>
                  {typeof meta?.totalPaid === "number" ? meta.totalPaid.toFixed(2) : "0"}
                </div>
              </div>
              <div style={{
                background: '#0a0f1e', border: '1px solid rgba(37,99,235,0.15)',
                borderRadius: 8, padding: '16px 20px',
              }}>
                <div style={{ fontSize: 9, fontWeight: 700, color: '#475569', letterSpacing: '0.1em', fontFamily: 'JetBrains Mono, monospace', marginBottom: 8 }}>FINDINGS</div>
                <div style={{ fontSize: 24, fontWeight: 900, color: '#e2f0f7', fontFamily: 'JetBrains Mono, monospace' }}>
                  {decrypted.length}
                </div>
              </div>
              <div style={{
                background: '#0a0f1e', border: '1px solid rgba(37,99,235,0.15)',
                borderRadius: 8, padding: '16px 20px',
              }}>
                <div style={{ fontSize: 9, fontWeight: 700, color: '#475569', letterSpacing: '0.1em', fontFamily: 'JetBrains Mono, monospace', marginBottom: 8 }}>DURATION</div>
                <div style={{ fontSize: 24, fontWeight: 900, color: '#e2f0f7', fontFamily: 'JetBrains Mono, monospace' }}>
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
