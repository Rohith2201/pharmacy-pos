"use client";

import { useApp } from "@/components/app-provider";
import { DoctorListPanel } from "@/app/doctor/doctor-list";

export default function DoctorPerformancePage() {
  const { profile, branches, allBranches } = useApp();
  return (
    <DoctorListPanel
      profile={profile}
      branches={branches}
      allBranches={allBranches}
    />
  );
}
