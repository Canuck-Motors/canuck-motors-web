"use client";
import { createPortal } from "react-dom";
import LoadingAnimation from "@/components/LoadingAnimation";

// Full-screen "working on it" overlay shown while a warranty form is being processed.
export default function WarrantyProgress({
  message,
}: {
  steps?: string[];
  stage?: number;
  message: string;
}) {
  // Only rendered after the customer clicks submit, so it is always on the client.
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      role="alertdialog"
      aria-modal="true"
      aria-live="polite"
      aria-label="Processing your submission"
      className="fixed inset-0 z-[200] flex items-center justify-center bg-ink/60 p-4 backdrop-blur-sm"
    >
      <div className="cm-wp-card w-full max-w-xs rounded-3xl bg-white p-8 text-center shadow-2xl">
        <LoadingAnimation variant="inline" bare className="!py-0" />
        <span className="sr-only">{message}</span>
      </div>
    </div>,
    document.body,
  );
}
