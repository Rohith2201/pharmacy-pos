"use client";

import { useApp } from "@/components/app-provider";
import { SettingsPanel } from "@/app/settings/settings";

export default function SettingsPage() {
  const { profile, refresh, branches } = useApp();

  return (
    <SettingsPanel
      profile={profile}
      initialStoreId={profile?.active_store_id || branches[0]?.id}
      onSaved={() => void refresh()}
    />
  );
}
