"use client";

import { useApp } from "@/components/app-provider";
import { AdminOnly } from "@/app/admin/admin-access";
import { CancellationsPanel } from "@/app/cancellations/cancellations";

export default function AdminCancellationsPage() {
  const { profile, branches, allBranches } = useApp();
  return (
    <AdminOnly>
      <CancellationsPanel
        profile={profile}
        isAdmin={true}
        branches={branches}
        allBranches={allBranches}
      />
    </AdminOnly>
  );
}
