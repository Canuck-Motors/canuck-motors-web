"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// The offer bar, footer and chat live in the layout, which stays on screen while people move between pages.
// So on each new page, and when someone comes back to the tab, check the running offer and reload the layout if it changed.
export default function PromoSync({ shown }: { shown: string }) {
  const router = useRouter();
  const path = usePathname();
  const asked = useRef("");

  useEffect(() => {
    let active = true;
    const check = async () => {
      if (document.hidden) return;
      const { data, error } = await createClient()
        .from("promotions")
        .select("id, updated_at")
        .order("starts_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!active || error) return;
      const live = data ? `${data.id} ${data.updated_at}` : "";
      const once = `${path} ${live}`; // never ask twice for the same change on one page
      if (live === shown || asked.current === once) return;
      asked.current = once;
      router.refresh();
    };
    void check();
    document.addEventListener("visibilitychange", check);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", check);
    };
  }, [path, shown, router]);

  return null;
}
