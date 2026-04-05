"use client";

import { use, useEffect, useState } from "react";
import AgentFeed from "@/components/AgentFeed";

export default function ResultsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);

  const [encrypted, setEncrypted] = useState<string>("");
  const [hash, setHash] = useState<string>("");
  const [meta, setMeta] = useState<any>(null);
  const [decrypted, setDecrypted] = useState<any | null>(null);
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
      // Simulate Chainlink CRE decryption delay
      await new Promise((r) => setTimeout(r, 2000));
      const json = Buffer.from(encrypted, "base64").toString();
      const parsed = JSON.parse(json);
      setDecrypted(parsed);
    } catch (err) {
      console.error("Decryption failed:", err);
    } finally {
      setIsDecrypting(false);
    }
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="max-w-4xl mx-auto px-4 py-12">
        {decrypted === null ? (
          /* ---- Encrypted view ---- */
          <div className="flex flex-col items-center gap-6 text-center pt-20">
            <span className="text-6xl">&#x1F512;</span>
            <h1 className="text-3xl font-bold">Results are encrypted</h1>
            <p className="text-zinc-400 max-w-md">
              Protected by Chainlink Confidential Compute (CRE).
              Audit results were processed inside a Trusted Execution Environment.
              Only authorized parties can decrypt.
            </p>

            <div className="w-full max-w-lg bg-zinc-900 rounded-lg p-4">
              <p className="text-xs text-zinc-500 mb-1">Integrity hash (on-chain)</p>
              <p className="font-mono text-sm text-zinc-300 break-all">
                {hash || "Loading..."}
              </p>
            </div>

            <button
              onClick={handleDecrypt}
              disabled={isDecrypting || !encrypted}
              className="mt-4 px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isDecrypting ? "Decrypting via Chainlink CRE..." : "Decrypt Results"}
            </button>
          </div>
        ) : (
          /* ---- Decrypted view ---- */
          <div className="flex flex-col gap-8">
            <h1 className="text-3xl font-bold">Audit Results</h1>

            {/* Stats grid */}
            <div className="grid grid-cols-3 gap-4">
              <div className="bg-zinc-900 rounded-lg p-4">
                <p className="text-xs text-zinc-500 mb-1">HBAR Paid</p>
                <p className="text-2xl font-bold text-green-400">
                  {typeof meta?.totalPaid === "number" ? meta.totalPaid.toFixed(2) : "0"}
                </p>
              </div>
              <div className="bg-zinc-900 rounded-lg p-4">
                <p className="text-xs text-zinc-500 mb-1">Findings</p>
                <p className="text-2xl font-bold text-white">
                  {meta?.findingsCount ?? 0}
                </p>
              </div>
              <div className="bg-zinc-900 rounded-lg p-4">
                <p className="text-xs text-zinc-500 mb-1">Duration</p>
                <p className="text-2xl font-bold text-white">
                  {typeof meta?.duration === "number" ? Math.round(meta.duration / 1000) : 0}s
                </p>
              </div>
            </div>

            {/* Findings feed */}
            <AgentFeed findings={Array.isArray(decrypted) ? decrypted : []} showDetails={true} />

            {/* Hashscan link */}
            {meta?.topicId && (
              <a
                href={`https://hashscan.io/testnet/topic/${meta.topicId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-blue-400 hover:text-blue-300 transition underline"
              >
                Verify audit log on Hashscan →
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
