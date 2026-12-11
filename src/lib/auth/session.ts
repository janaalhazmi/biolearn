import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Profile = {
  id: string;
  full_name: string;
  role: "student" | "admin";
  status: "active" | "suspended";
  preferred_voice: string | null;
  preferred_language: "en" | "ar";
  created_at: string;
};

/** Verified user (validated against Supabase Auth) plus their profile. */
export const getSession = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, role, status, preferred_voice, preferred_language, created_at")
    .eq("id", user.id)
    .single<Profile>();
  if (!profile) return null;
  return { user, profile, supabase };
});

export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.profile.status !== "active") redirect("/auth/suspended");
  return session;
}

export async function requireAdmin() {
  const session = await requireUser();
  if (session.profile.role !== "admin") redirect("/dashboard");
  return session;
}

/** For server actions / route handlers: returns null instead of redirecting. */
export async function getActiveUser() {
  const session = await getSession();
  if (!session || session.profile.status !== "active") return null;
  return session;
}
