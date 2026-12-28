"use client";
import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { getSupabaseBrowser } from "./client";

export type Profile = { id: string; email: string | null; full_name: string | null; phone: string | null; role: "customer" | "admin" };

const SESSION_TIMEOUT_MS = 8000;

// Current signed-in user plus their profile row.
// `ready` turns true once the session check is done (or times out); `profileReady` once the profile load has finished.
export function useAuth() {
  const supabase = getSupabaseBrowser();
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [ready, setReady] = useState(!supabase);
  const [profileReady, setProfileReady] = useState(!supabase);

  const loadProfile = useCallback(
    async (s: Session | null) => {
      if (!supabase || !s) {
        setProfile(null);
        setProfileReady(true);
        return;
      }
      setProfileReady(false);
      try {
        const { data, error } = await supabase.from("profiles").select("id, email, full_name, phone, role").eq("id", s.user.id).maybeSingle();
        if (error) throw error;
        setProfile((data as Profile | null) ?? null);
      } catch (e) {
        console.error("[auth] could not load profile", e);
        setProfile(null);
      } finally {
        setProfileReady(true);
      }
    },
    [supabase],
  );

  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    const timeout = new Promise<null>((resolve) => window.setTimeout(() => resolve(null), SESSION_TIMEOUT_MS));
    Promise.race([supabase.auth.getSession().then(({ data }) => data.session), timeout])
      .then(async (s) => {
        if (!alive) return;
        setSession(s);
        await loadProfile(s);
      })
      .catch((e) => console.error("[auth] session check failed", e))
      .finally(() => {
        if (alive) setReady(true);
      });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      // Defer so we never call Supabase inside the auth callback itself.
      window.setTimeout(() => void loadProfile(s), 0);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [supabase, loadProfile]);

  const signOut = useCallback(async () => {
    await supabase?.auth.signOut();
    setSession(null);
    setProfile(null);
  }, [supabase]);

  return {
    supabase,
    session,
    user: session?.user ?? null,
    profile,
    isAdmin: profile?.role === "admin",
    ready,
    profileReady,
    signOut,
    reloadProfile: () => loadProfile(session),
  };
}
