"use client";

import { useEffect, useRef, useState } from "react";

interface CostTickerProps {
  totalPaid: number;
  isRunning: boolean;
  ratePerSecond?: number;
}

export default function CostTicker({
  totalPaid,
  isRunning,
  ratePerSecond = 0.014,
}: CostTickerProps) {
  const [displayCost, setDisplayCost] = useState(totalPaid);
  const lastTotalRef = useRef(totalPaid);
  const lastTimeRef = useRef(Date.now());
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    lastTotalRef.current = totalPaid;
    lastTimeRef.current = Date.now();
  }, [totalPaid]);

  useEffect(() => {
    if (!isRunning) {
      setDisplayCost(totalPaid);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    const tick = () => {
      const elapsed = (Date.now() - lastTimeRef.current) / 1000;
      const interpolated = lastTotalRef.current + elapsed * ratePerSecond;
      setDisplayCost(interpolated);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isRunning, ratePerSecond, totalPaid]);

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="font-mono text-4xl font-bold tracking-tight text-white">
        {displayCost.toFixed(4)}{" "}
        <span className="text-lg text-zinc-400">HBAR</span>
      </div>
      <div className="text-sm text-zinc-500">
        {isRunning ? (
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full bg-green-500 animate-pulse" />
            Streaming payments...
          </span>
        ) : (
          "Audit complete"
        )}
      </div>
    </div>
  );
}
