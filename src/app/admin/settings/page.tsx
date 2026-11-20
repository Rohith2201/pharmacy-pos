"use client";

import { useApp } from "@/components/app-provider";
import { AdminOnly } from "@/app/admin/admin-access";
import { SettingsPanel } from "@/app/settings/settings";

export default function AdminSettingsPage() {
  const { profile, refresh, branches } = useApp();

  return (
    <AdminOnly>
      <SettingsPanel
        profile={profile}
        initialStoreId={profile?.active_store_id || branches[0]?.id}
        onSaved={() => void refresh()}
      />
    </AdminOnly>
  );
}
