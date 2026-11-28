"use client";

import { useApp } from "@/components/app-provider";
import { ReturnsPanel } from "@/app/returns/returns-panel";

export default function ReturnsPage() {
  const { profile, branches, allBranches } = useApp();
  return (
    <ReturnsPanel
      profile={profile}
      branches={branches}
      allBranches={allBranches}
    />
  );
}
