"use client";

import { useApp } from "@/components/app-provider";
import { SettingsPanel } from "@/app/settings/settings";

export default function SettingsPage() {
  const { profile, refresh } = useApp();
  return <SettingsPanel profile={profile} onSaved={() => void refresh()} />;
}
