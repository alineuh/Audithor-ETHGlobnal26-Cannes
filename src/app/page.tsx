"use client";

import { useRouter } from "next/navigation";
import LandingPage from "@/components/external/LandingPage";

export default function Home() {
  const router = useRouter();

  return <LandingPage onLaunch={() => router.push("/audit")} />;
}
