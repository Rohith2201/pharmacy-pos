"use client";

import { useApp } from "@/components/app-provider";
import { CancellationsPanel } from "@/app/cancellations/cancellations";

export default function CancellationsPage() {
  const { profile, branches, allBranches } = useApp();
  return (
    <CancellationsPanel
      profile={profile}
      isAdmin={false}
      branches={branches}
      allBranches={allBranches}
    />
  );
}
