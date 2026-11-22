"use client";

import { useApp } from "@/components/app-provider";
import { ReorderPanel } from "@/app/reorder/reorder-panel";

export default function ReorderPage() {
  const { profile, branches, allBranches } = useApp();
  return (
    <ReorderPanel
      profile={profile}
      branches={branches}
      allBranches={allBranches}
    />
  );
}
