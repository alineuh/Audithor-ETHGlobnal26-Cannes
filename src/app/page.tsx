"use client";

import { ConnectButton } from "@/components/ConnectButton";
import { useAccount } from "wagmi";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function Home() {
  const { isConnected } = useAccount();
  const router = useRouter();

  useEffect(() => {
    if (isConnected) router.push("/audit");
  }, [isConnected, router]);

  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-black text-white">
      <div className="text-center space-y-6">
        <h1 className="text-6xl font-bold tracking-tight">AudiThor</h1>
        <p className="text-xl text-gray-400 max-w-lg">
          AI-powered security audits. Pay only for what you consume.
          Safe code is cheap. Vulnerable code is expensive.
        </p>
        <div className="pt-4">
          <ConnectButton />
        </div>
      </div>
    </main>
  );
}
