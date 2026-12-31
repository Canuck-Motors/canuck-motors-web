"use client";

import { foldChat } from "./foldChat";
import { trackAccount } from "./introSession";
import AxelIntro from "./AxelIntro";
import dynamic from "next/dynamic";
import { Suspense, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Promo } from "@/lib/promo";
import AxelIcon from "./AxelIcon";
import { AxelHat, useChatEvent } from "./ChatEvent";

// Never part of the real site: this is only true on a developer's computer
const EventPreview = process.env.NODE_ENV === "development" ? dynamic(() => import("./EventPreview"), { ssr: false }) : null;
const ChatWindow = dynamic(() => import("./ChatWindow"), { ssr: false });

const PREFIX = "cm-axel-chat-v2:";

// Removes every saved chat in this browser (used on sign-out)
function wipe(only?: string) {
  try {
    localStorage.removeItem("cm-axel-chat-v1"); // old, shared key
    for (const k of Object.keys(localStorage)) {
      if (k.startsWith(PREFIX) && (!only || k === only)) localStorage.removeItem(k);
    }
  } catch {
    /* storage blocked */
  }
}

export default function ChatLauncher({ promo = null }: { promo?: Promo | null }) {
  const [preview, setPreview] = useState<Promo | null>(null);
  const event = useChatEvent(preview ?? promo);
  const [open, setOpen] = useState(false);
  // A saved conversation exists: the button turns white with red text so the
  // customer can see their chat is still there.
  const [hasChat, setHasChat] = useState(false);
  const [introOn, setIntroOn] = useState(false);
  // Once opened, the window stays mounted (just hidden) so a reply that is still
  // being written arrives even if the customer minimizes the chat.
  const [started, setStarted] = useState(false);
  // undefined = still checking who is signed in
  const [who, setWho] = useState<string | undefined>(undefined);
  const [firstName, setFirstName] = useState("");
  const [closing, setClosing] = useState(false);
  const gearRef = useRef<HTMLSpanElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const minimize = () => {
    if (closing || boxRef.current?.querySelector(".cm-window")?.getAnimations().some((a) => a.id === "axel-fold" && a.playState === "running")) return;
    const panel = boxRef.current?.querySelector<HTMLElement>(".cm-window");
    const gear = gearRef.current;
    if (!panel?.animate || !gear || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setOpen(false);
      return;
    }
    setClosing(true);
    const anim = foldChat(panel, gear);
    anim.onfinish = () => {
      setOpen(false);
      setClosing(false);
      gear.animate([{ transform: "scale(1.16)" }, { transform: "scale(1)" }], {
        duration: 230, easing: "ease-out",
      });
    };
  };
  const nameOf = (u?: { user_metadata?: Record<string, unknown> } | null) => {
    const n = u?.user_metadata?.first_name;
    return typeof n === "string" ? n.trim() : "";
  };

  const checkChat = (id: string | undefined) => {
    try {
      const raw = id ? localStorage.getItem(`${PREFIX}${id}`) : null;
      const data = raw ? (JSON.parse(raw) as { t?: number; messages?: unknown[] }) : null;
      setHasChat(Boolean(data && Array.isArray(data.messages) && data.messages.length > 0 && Date.now() - Number(data.t ?? 0) < 24 * 60 * 60 * 1000));
    } catch {
      setHasChat(false);
    }
  };

  useEffect(() => {
    checkChat(who);
  }, [who, open]);

  // Other parts of the site (cart, product pages) can open the chat with this event
  useEffect(() => {
    const openChat = () => {
      boxRef.current?.querySelector<HTMLElement>(".cm-window")?.getAnimations().forEach((x) => x.cancel());
      setClosing(false);
      setStarted(true);
      setOpen(true);
    };
    window.addEventListener("cm-open-axel", openChat);
    return () => window.removeEventListener("cm-open-axel", openChat);
  }, []);

  // Click anywhere outside the chat window: minimize it
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const box = boxRef.current;
      if (box && e.target instanceof Node && !box.contains(e.target)) minimize();
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    const supabase = createClient();
    wipe(); // drop the old shared chat from before chats were per person

    // INITIAL_SESSION also runs on a fresh document after an auth redirect.
    let current: string | undefined;
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      const account = session?.user.id ?? "guest";
      if (account !== current) {
        trackAccount(account);
        if (current !== undefined) {
          setOpen(false);
          setClosing(false);
          setStarted(false);
          if (current === "guest") wipe(PREFIX + "guest");
        }
        current = account;
        setWho(account);
      }
      setFirstName(nameOf(session?.user));
      if (event === "SIGNED_OUT") wipe();
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const launch = () => {
    boxRef.current?.querySelector<HTMLElement>(".cm-window")?.getAnimations().forEach((x) => x.cancel());
    setClosing(false);
    setStarted(true);
    setOpen(true);
  };

  return (
    <>
      {!started && !open && who && (
        <Suspense fallback={null}>
          <AxelIntro key={who} hasChat={hasChat} onOpen={launch} onActive={setIntroOn} />
        </Suspense>
      )}
      {(open || started) && who && (
        <div ref={boxRef} className={open ? (closing ? "pointer-events-none" : "") : "hidden"}>
          <ChatWindow key={who} storeKey={`${PREFIX}${who}`} name={firstName} signedIn={who !== "guest"} event={event} onClose={minimize} />
          {EventPreview && <EventPreview onPick={setPreview} />}
        </div>
      )}
      <button
        type="button"
        data-axel-launcher
        aria-hidden={introOn || open || undefined}
        tabIndex={introOn || open ? -1 : undefined}
        onClick={launch}
        aria-label="Chat with Axel, our parts assistant"
        className={`group fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 flex h-14 sm:bottom-5 sm:right-5 items-center gap-2 rounded-full pl-3.5 pr-5 shadow-xl transition hover:scale-105 ${open ? "z-[49] pointer-events-none " : "z-50 "}${introOn || (open && !closing) ? "opacity-0 pointer-events-none " : ""}${
          hasChat
            ? "border-2 border-brand bg-white text-brand hover:bg-brand-tint"
            : "bg-brand text-white hover:bg-brand-dark"
        }`}
      >
        <span ref={gearRef} data-axel-gear className="relative inline-flex h-8 w-8 shrink-0">
          <AxelIcon className="h-8 w-8" inverted={hasChat} />
          <AxelHat event={event} />
        </span>
        <span className="text-sm font-black tracking-tight">Ask Axel</span>
      </button>
    </>
  );
}
