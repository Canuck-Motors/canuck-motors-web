"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2, Undo2 } from "lucide-react";
import { changeProductDeletion } from "@/app/admin/inventory/delete-action";

type Props = { id: number; sku: string; name: string; restore?: boolean; leaveEditor?: boolean; onDone?: () => void };

export default function ProductDeletion({id,sku,name,restore,leaveEditor,onDone}: Props) {
  const [pending,start] = useTransition();
  const [error,setError] = useState("");
  const router = useRouter();
  const action = restore ? "Restore" : "Delete";
  function submit() {
    const note = restore ? "The product will return to inventory hidden from customers."
      : "This removes the listing from the store and inventory. Orders and product details stay intact. You can restore it from Deleted products.";
    if (!window.confirm(action + " " + name + " (" + sku + ")?\n\n" + note)) return;
    setError("");
    start(async () => {
      try {
        const problem = await changeProductDeletion(id,sku,!restore);
        if (problem) { setError(problem); return; }
        onDone?.();
        if (leaveEditor) router.replace("/admin/inventory");
        else router.refresh();
      } catch {
        setError("Could not confirm this change. Refresh inventory before trying again.");
      }
    });
  }
  return <div className="mt-2">
    <button type="button" aria-label={action + " " + sku} onClick={submit} disabled={pending}
      className={"inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold disabled:opacity-50 " +
        (restore ? "border-black/15 hover:bg-secondary" : "border-red-200 text-red-700 hover:bg-red-50")}>
      {restore ? <Undo2 size={14}/> : <Trash2 size={14}/>}{pending ? "Saving…" : action}
    </button>
    {error && <p role="alert" className="mt-2 max-w-xs whitespace-normal text-sm text-red-700">{error}</p>}
  </div>;
}
