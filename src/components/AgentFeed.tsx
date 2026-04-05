"use client";

interface Finding {
  severity: "critical" | "high" | "medium" | "low" | "info";
  title: string;
  description?: string;
  location?: { line: number };
  recommendation?: string;
}

interface AgentFeedProps {
  findings: Finding[];
  showDetails?: boolean; // false on dashboard (encrypted), true on results page (decrypted)
}

const severityColors: Record<string, { border: string; bg: string; badge: string; text: string }> = {
  critical: {
    border: "border-red-500/40",
    bg: "bg-red-500/10",
    badge: "bg-red-600 text-white",
    text: "text-red-400",
  },
  high: {
    border: "border-orange-500/40",
    bg: "bg-orange-500/10",
    badge: "bg-orange-600 text-white",
    text: "text-orange-400",
  },
  medium: {
    border: "border-yellow-500/40",
    bg: "bg-yellow-500/10",
    badge: "bg-yellow-600 text-white",
    text: "text-yellow-400",
  },
  low: {
    border: "border-blue-500/40",
    bg: "bg-blue-500/10",
    badge: "bg-blue-600 text-white",
    text: "text-blue-400",
  },
  info: {
    border: "border-zinc-500/40",
    bg: "bg-zinc-500/10",
    badge: "bg-zinc-600 text-white",
    text: "text-zinc-400",
  },
};

export default function AgentFeed({ findings, showDetails = false }: AgentFeedProps) {
  if (findings.length === 0) {
    return (
      <div className="flex items-center gap-2 text-zinc-500 py-8">
        <span className="inline-block h-2 w-2 rounded-full bg-zinc-500 animate-pulse" />
        Scanning...
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {findings.map((finding, i) => {
        const colors = severityColors[finding.severity] ?? severityColors.info;
        return (
          <div
            key={i}
            className={`rounded-lg border p-4 ${colors.border} ${colors.bg}`}
          >
            <div className="flex items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded text-xs font-semibold uppercase ${colors.badge}`}
              >
                {finding.severity}
              </span>
              <span className="font-medium text-white">{finding.title}</span>
              {showDetails && finding.location && finding.location.line > 0 && (
                <span className="ml-auto text-xs text-zinc-500">
                  Line {finding.location.line}
                </span>
              )}
            </div>

            {showDetails && finding.description && (
              <p className={`text-sm mt-2 ${colors.text}`}>{finding.description}</p>
            )}

            {showDetails && finding.recommendation && (
              <p className="text-sm mt-1 text-zinc-500">
                → {finding.recommendation}
              </p>
            )}

            {!showDetails && finding.description && (
              <p className="text-xs mt-2 text-zinc-600 italic">
                Details encrypted — decrypt to view
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
