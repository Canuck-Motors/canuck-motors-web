"use client";
import { useEffect, useState, type ReactNode } from "react";
export default function WarrantyWindow({
  deadline,
  children,
}: {
  deadline: number;
  children: ReactNode;
}) {
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    if (!deadline) return;
    const check = () => setClosed(Date.now() >= deadline);
    check();
    const timer = setTimeout(check, Math.max(0, deadline - Date.now() + 100));
    window.addEventListener("pageshow", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pageshow", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [deadline]);
  return closed ? (
    <p className="mt-3 text-sm text-zinc-500">
      The registration period ended. Refresh to view existing warranties.
    </p>
  ) : (
    children
  );
}
