import { useQuery } from "@tanstack/react-query";

import { lovable } from "@/integrations/lovable-client";
import { supabase } from "@/integrations/supabase/client";
import { normalizePhoneBR } from "@/lib/domain";

export function useUserId(): string | null {
  const { data: session } = lovable.auth.useSession();
  return session?.user.id ?? null;
}

/** Roles of the signed-in user; an empty list means access was not granted yet. */
export function useRoles() {
  const userId = useUserId();
  return useQuery({
    queryKey: ["roles", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", userId ?? "");
      if (error) throw new Error(error.message);
      return data.map((r) => r.role);
    },
  });
}

export function useIsAdmin(): boolean {
  return useRoles().data?.includes("admin") ?? false;
}

export function useSettings() {
  const userId = useUserId();
  return useQuery({
    queryKey: ["settings"],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from("settings").select("*").single();
      if (error) throw new Error(error.message);
      return data;
    },
  });
}

export function useProducts() {
  const userId = useUserId();
  return useQuery({
    queryKey: ["products"],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from("products").select("*").order("sort_order");
      if (error) throw new Error(error.message);
      return data;
    },
  });
}

export function useOptOutPhones() {
  const userId = useUserId();
  return useQuery({
    queryKey: ["opt-out"],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from("opt_out_list").select("*").order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return { rows: data, phones: new Set(data.map((r) => normalizePhoneBR(r.phone) ?? r.phone)) };
    },
  });
}

export function useLists() {
  const userId = useUserId();
  return useQuery({
    queryKey: ["lists"],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from("prospecting_campaigns").select("*").order("name");
      if (error) throw new Error(error.message);
      return data;
    },
  });
}
