"use client";

import { useApp } from "@/components/app-provider";
import { AdminOnly } from "@/app/admin/admin-access";
import { DoctorListPanel } from "@/app/doctor/doctor-list";

export default function AdminDoctorPerformancePage() {
  const { profile, branches, allBranches } = useApp();
  return (
    <AdminOnly>
      <DoctorListPanel
        profile={profile}
        branches={branches}
        allBranches={allBranches}
      />
    </AdminOnly>
  );
}
