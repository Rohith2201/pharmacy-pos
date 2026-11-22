"use client";

import { useApp } from "@/components/app-provider";
import { ScheduleHRegisterPanel } from "@/app/schedule-h/schedule-h-register";

export default function ScheduleHPage() {
  const { profile, branches, allBranches } = useApp();
  return (
    <ScheduleHRegisterPanel
      profile={profile}
      branches={branches}
      allBranches={allBranches}
    />
  );
}
