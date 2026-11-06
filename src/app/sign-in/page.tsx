"use client";

import { Login } from "@/components/login";
import { useApp } from "@/components/app-provider";

export default function SignInPage() {
  const { refresh } = useApp();
  return <Login onLogin={() => void refresh()} />;
}
