"use client";

import { use, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import CostTicker from "@/components/CostTicker";
import AgentFeed from "@/components/AgentFeed";

interface Finding {
  severity: "critical" | "high" | "medium" | "low" | "info";
  title: string;
  description: string;
  location: { line: number };
}

export default function AuditDashboard({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [topicId, setTopicId] = useState<string | null>(null);
  const [totalPaid, setTotalPaid] = useState(0);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [isRunning, setIsRunning] = useState(true);
  const eventSourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    const es = new EventSource(`/api/audit/${id}/status`);
    eventSourceRef.current = es;

    es.addEventListener("started", (e) => {
      const data = JSON.parse(e.data);
      setTopicId(data.topicId);
    });

    es.addEventListener("payment", (e) => {
      const data = JSON.parse(e.data);
      setTotalPaid(data.totalPaid);
    });

    es.addEventListener("finding", (e) => {
      const data = JSON.parse(e.data);
      setFindings((prev) => [...prev, data]);
    });

    es.addEventListener("complete", () => {
      setIsRunning(false);
      es.close();
    });

    es.addEventListener("error", () => {
      setIsRunning(false);
      es.close();
    });

    return () => {
      es.close();
    };
  }, [id]);

  return (
    <div className="min-h-screen bg-zinc-950 text-white p-6 md:p-12">
      <div className="max-w-3xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">
              Audit{" "}
              <span className="font-mono text-zinc-400">#{id}</span>
            </h1>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-semibold ${
              isRunning
                ? "bg-green-500/20 text-green-400 border border-green-500/30"
                : "bg-zinc-700/50 text-zinc-300 border border-zinc-600/30"
            }`}
          >
            {isRunning ? "Running" : "Complete"}
          </span>
        </div>

        {/* Cost Ticker */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-6">
          <h2 className="text-sm font-medium text-zinc-500 mb-4">
            Payment Stream
          </h2>
          <CostTicker totalPaid={totalPaid} isRunning={isRunning} />
          {topicId && (
            <div className="mt-4 text-center">
              <a
                href={`https://hashscan.io/testnet/topic/${topicId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-blue-400 hover:text-blue-300 underline underline-offset-2"
              >
                View on Hashscan
              </a>
            </div>
          )}
        </div>

        {/* Agent Feed */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-6">
          <h2 className="text-sm font-medium text-zinc-500 mb-4">
            Findings
          </h2>
          <AgentFeed findings={findings} />
        </div>

        {/* View Encrypted Results */}
        {!isRunning && (
          <button
            onClick={() => router.push(`/results/${id}`)}
            className="w-full rounded-xl border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 transition-colors py-3 px-6 font-medium text-white"
          >
            View Encrypted Results
          </button>
        )}
      </div>
    </div>
  );
}
