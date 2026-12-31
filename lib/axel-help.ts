// Axel's answers for orders, sign-in and contact. Written by us (never by the AI) from what the site really
// does and from the Warranty, returns & exchanges page, so keep both in step when a rule changes.
export type HelpId =
  | "order" | "track" | "cancel" | "return" | "problem" | "invoice" | "warranty"
  | "login" | "forgot" | "noemail" | "whichemail" | "signup" | "stillout"
  | "team" | "teamorder" | "teampart";

export type Help = { label: string; next: HelpId[]; reply?: string; orders?: true };

const PHONE = "[604-445-0147](tel:+16044450147)";
const EMAIL = "[contactus@canuckmotors.ca](mailto:contactus@canuckmotors.ca)";
const mail = (label: string, subject: string, body: string) =>
  `[${label}](mailto:contactus@canuckmotors.ca?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body).replace(/[()]/g, "")})`;
const POLICY = "[full policy](/warranty-returns-exchanges)";

export const HELP: Record<HelpId, Help> = {
  // Orders: the reply is built from the customer's own orders (orderReply below)
  order: { label: "Help with my order", orders: true, next: ["track", "cancel", "return", "problem", "invoice", "warranty"] },
  track: { label: "Where is my order?", orders: true, next: ["problem", "cancel", "return", "team"] },
  cancel: { label: "Cancel or change it", orders: true, next: ["track", "return", "team"] },
  return: { label: "Return or exchange", orders: true, next: ["problem", "warranty", "team"] },
  problem: { label: "Wrong, damaged or missing", orders: true, next: ["return", "track", "team"] },
  invoice: { label: "Get my invoice", orders: true, next: ["track", "return", "team"] },
  warranty: {
    label: "Warranty",
    reply:
      `Warranty length and coverage depend on the part. If a part failed, send us your order number, the part number, what happened and some photos, and we'll review it.\n\n` +
      `${mail("Email a warranty claim", "Warranty claim", "Order number:\nPart number:\nVehicle:\nWhat happened:\n\nPlease attach photos.")} or call ${PHONE}. Here is the ${POLICY}.`,
    next: ["return", "problem", "team"],
  },

  login: {
    label: "Login or password help",
    reply: "You sign in with your email address and password on the [login page](/login). What's going wrong?",
    next: ["forgot", "noemail", "whichemail", "signup", "stillout"],
  },
  forgot: {
    label: "I forgot my password",
    reply:
      "No problem, it takes a minute:\n1. Open [Reset password](/auth/forgot-password) and enter your email.\n2. Open our email and tap Reset password.\n3. Choose a new password with at least 8 characters.\n\nThe link works once, so use the newest email.",
    next: ["noemail", "whichemail", "stillout"],
  },
  noemail: {
    label: "The email didn't arrive",
    reply:
      "Try these in order:\n1. Check your spam and promotions folders for Canuck Motors.\n2. Make sure you typed the same email you registered with. We only email addresses that have an account.\n3. Wait a minute, then [send it again](/auth/forgot-password).\n\nStill nothing? You may have used another email, or you may not have an account yet.",
    next: ["whichemail", "signup", "stillout"],
  },
  whichemail: {
    label: "Which email did I use?",
    reply:
      `Search your inboxes for "Canuck Motors". The address that got your order or sign-up email is the one to use.\n\nCan't find it? Call ${PHONE} or email ${EMAIL} with your full name and an order number, and our team will help.`,
    next: ["forgot", "signup", "stillout"],
  },
  signup: {
    label: "Create an account",
    reply:
      "Open [Create an account](/register), then enter your name, email and a password with at least 8 characters. If we email you a confirmation link, tap it before you log in.\n\nIf it says the email is already registered, you have an account: just [reset the password](/auth/forgot-password).",
    next: ["forgot", "noemail", "stillout"],
  },
  stillout: {
    label: "Still can't sign in",
    reply:
      `Our team can sort it out with you. Call ${PHONE} or ${mail("email us", "I can't sign in", "My account email:\nWhat happens when I try to sign in:\nThe message I see:")}. Tell us your account email and the message you see.\n\nPlease never send anyone your password.`,
    next: ["forgot", "whichemail"],
  },

  team: {
    label: "Talk to our team",
    reply: `You can reach a real person here:\nCall ${PHONE}\nEmail ${EMAIL}\n\nWhat is it about? I'll set up the email so you get a quick answer.`,
    next: ["teamorder", "teampart", "stillout"],
  },
  teamorder: {
    label: "About an order",
    reply: `${mail("Email us about your order", "Question about my order", "Order number:\nMy question:\n")} or call ${PHONE}. Have your order number ready. It's in your order email and in [My orders](/account/orders).\n\nI may be able to answer right now too:`,
    next: ["track", "cancel", "return", "problem"],
  },
  teampart: {
    label: "About a part",
    reply: `${mail("Email us about a part", "Question about a part", "Vehicle (year, make, model, engine):\nVIN (if you have it):\nPart I need:\nNumber on the old part:\n")} or call ${PHONE}. Your VIN gives the most accurate answer.\n\nOr type your vehicle and the part here, and I'll check the catalog now.`,
    next: ["team"],
  },
};

export const isHelpId = (id: unknown): id is HelpId => typeof id === "string" && Object.hasOwn(HELP, id);

// Order numbers look like CM-43108D0B7C86 (part numbers are shorter)
export const orderNumberIn = (text: string) => text.match(/\bCM-?([0-9A-F]{12})\b/i)?.[1].toUpperCase() ?? null;

// Which of our answers a typed question is asking for, e.g. "where's my parcel" = track. Null = let the AI answer.
const INTENTS: [HelpId, RegExp][] = [
  ["whichemail", /\b(forg[eo]t|remember|know|which|what)\b.*\b(e-?mail|username)\b.*\b(used?|account|sign|registered)\b|\b(forg[eo]t|remember)\b.*\b(my|the|which) (e-?mail|username)\b/],
  ["noemail", /^(?!.*\border\b)(?=.*\b(password|reset|confirm\w*|verif\w*|link|code|receiv\w*|get|getting|got|came|arriv\w*)\b).*(\bnot|n't|\bnever|\bno|\bdidnt|\bdont|\bhavent)\b.*\b(e-?mail|link|code)\b|^(?!.*\border\b).*\b(e-?mail|link|code)\b.*(\bnot|n't|\bnever|\bdidnt|\bhasnt)\b.*\b(came|come|arriv\w*|receiv\w*|work\w*|show\w*)\b/],
  ["forgot", /\b(forg[eo]t|forgotten|reset|change|lost|new|wrong|remember)\b.*\bpassword\b|\bpassword\b.*\b(forg[eo]t|reset|wrong|work|working|help)\b/],
  ["signup", /\b(create|make|open|need|get|register)\b.*\b(an|a|new) account\b|\bsign ?up\b|\bhow (do|can) i register\b/],
  ["login", /\b(can't|cant|cannot|can not|unable|won't|wont|trouble|problem|help)\b.*\b(log ?in|logging in|sign ?in|signing in)\b|\b(log ?in|sign ?in)\b.*\b(problem|issue|help|not working)\b/],
  ["invoice", /\b(invoice|receipt)s?\b/],
  ["problem", /\b(wrong|incorrect|damaged|broken|defective|missing)\b.*\b(sent|received?|got|delivered|shipped|arrived?|came|order|parcel|package)\b|\b(sent|received?|got|delivered|shipped|arrived?|came|order|parcel|package)\b.*\b(wrong|incorrect|damaged|broken|defective|missing)\b|\b(order|parcel|package)\b.*\b(never|not|didn't|didnt|hasn't|hasnt)\b.*\b(arrived?|came|come|received?)\b|\b(never|not|didn't|didnt|haven't|havent)\b.*\b(received?|get|got)\b.*\b(order|parcel|package)\b/],
  ["cancel", /\bcancel\b|\bchange\b.*\b(address|my order)\b/],
  ["return", /\b(returns?|returning|refund(ed)?|exchange|send (it|them|this) back)\b/],
  ["warranty", /\bwarrant(y|ies)\b/],
  ["track", /\b(where|status|track|tracking|when)\b.*\b(orders?|parcel|package|delivery|shipment|arrive|arriving|delivered)\b|\b(orders?|parcel|package|shipment)\b.*\b(where|status|tracking|shipped|late|arrive|coming)\b|\btracking (number|link)\b/],
  ["team", /\b(talk|speak|chat|call|contact|reach)\b.*\b(human|person|someone|somebody|agent|team|support|representative|you guys|staff)\b|\b(real|live) (person|human|agent)\b|\bcustomer (service|support|care)\b|\b(your|phone|contact) (phone|number|hours|e-?mail|details|info)\b|\bopening hours\b|\bare you open\b/],
  ["order", /\b(help|question|problem|issue|check|see|show|view)\b.*\b(my|an) orders?\b/],
];
export function helpIntent(message: string): HelpId | null {
  const text = message.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ").trim();
  if (text.split(" ").length > 20 || /^(spec|make|model|engine|trim):/.test(text)) return null;
  // A vehicle in the question means it is about finding a part
  if (/\b(19[5-9]\d|20[0-4]\d)\b/.test(text) || /\b[a-hj-npr-z0-9]{17}\b/.test(text)) return null;
  return INTENTS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
}

// The AI sometimes writes our links with an address of its own: keep only the page
export const ownLinks = (text: string) =>
  text.replace(/\]\((?:url:\s*)?(?:https?:\/\/)?(?:www\.)?canuckmotors\.ca(\/[^)\s]*)?\)/gi, (_, path) => `](${path ?? "/"})`).replace(/\]\(url:\s*/gi, "](");

export type MyOrder = {
  number: string;
  url: string;
  placed: string | null;
  status: string; // plain words
  stage: "unpaid" | "preparing" | "moving" | "delivered" | "closed";
  sameDay: boolean; // Uber: final sale
  carrier: string | null;
  tracking: string | null;
  trackingUrl: string | null;
  expected: string | null;
  delivered: string | null;
  canCancel: boolean;
  returnUntil: string | null; // only while a return is still possible
};

const line = (o: MyOrder, notes: (string | null | false)[], link?: string | false | null) => {
  const chips = notes.filter(Boolean).join(" · ");
  return `• [Order ${o.number}](${o.url}) - ${o.status}${link ? ` · ${link}` : ""}${chips ? `\n   ${chips}` : ""}`;
};
const list = (orders: MyOrder[], make: (o: MyOrder) => string) => orders.slice(0, 3).map(make).join("\n");
const trackLink = (o: MyOrder) => (o.trackingUrl && o.stage !== "delivered" ? `[Track parcel](${o.trackingUrl})` : null);

// What Axel says for an order topic. orders = null when the visitor is not signed in.
export function orderReply(id: HelpId, orders: MyOrder[] | null): { reply: string; next: HelpId[] } {
  const next = HELP[id].next;
  if (!orders) {
    const why: Partial<Record<HelpId, string>> = {
      track: "I can show you exactly where your order is",
      cancel: "I can check if your order can still be cancelled",
      return: "I can check which orders you can return (30 days from delivery for standard shipping)",
      problem: "I can open the right order for you",
      invoice: "I can give you your invoice",
    };
    return {
      reply: `${why[id] ?? "I can look up your orders"} once you [sign in](/login). Then come back and ask me again.\n\nCan't sign in? Call ${PHONE} or email ${EMAIL} with your order number.`,
      next: ["login", "team"],
    };
  }
  const paid = orders.filter((o) => o.stage !== "unpaid");
  if (!paid.length) {
    return {
      reply: orders.length
        ? `Order ${orders[0].number} was started but the payment wasn't finished, so nothing will ship. You can place it again from your [cart](/cart).`
        : "I don't see any orders on this account. If you ordered with another email, sign in with that one. Just paid? Give it a minute, then ask me again.",
      next: ["whichemail", "team"],
    };
  }

  if (id === "track") {
    const active = paid.filter((o) => o.stage === "preparing" || o.stage === "moving");
    if (!active.length) {
      const o = paid[0];
      return { reply: `You have nothing on the way right now. Your latest order:\n${line(o, [o.delivered && `Delivered ${o.delivered}`], null)}\n\nMarked delivered but you don't have it? Tap "${HELP.problem.label}".`, next: ["problem", "return", "team"] };
    }
    const standard = active.some((o) => !o.sameDay);
    return {
      reply:
        `Here's where ${active.length > 1 ? "your orders are" : "your order is"} now:\n` +
        list(active, (o) => line(o, [o.expected && `Expected ${o.expected}`, o.carrier && [o.carrier, o.tracking].filter(Boolean).join(" ")], trackLink(o))) +
        (active.length > 3 ? "\nSee the rest in [My orders](/account/orders)." : "") +
        (standard ? "\n\nParcels usually arrive 2 to 5 business days after they ship. The tracking number appears here as soon as we have it." : ""),
      next,
    };
  }

  if (id === "cancel") {
    const can = paid.filter((o) => o.canCancel);
    const change = `To change an address or an item, call ${PHONE} right away, before it ships.`;
    if (can.length) {
      return {
        reply: `${can.length > 1 ? "These orders" : "This order"} can still be cancelled:\n${list(can, (o) => line(o, [o.placed && `Placed ${o.placed}`]))}\n\nOpen it, scroll to Cancel order and give a reason. Your refund goes back to the card you paid with.\n\n${change}`,
        next,
      };
    }
    const recent = paid.find((o) => o.stage === "preparing" || o.stage === "moving");
    return {
      reply: recent
        ? `Order ${recent.number} can't be cancelled online anymore: ${recent.sameDay ? "same-day delivery orders are final sale" : `its status is "${recent.status}"`}. ${recent.sameDay ? `For help, call ${PHONE}.` : `Once it arrives you can return it within 30 days, or call ${PHONE} now.`}`
        : "You have no open orders to cancel. If a delivered part isn't right, you may be able to return it.",
      next,
    };
  }

  if (id === "return") {
    const can = paid.filter((o) => o.returnUntil);
    if (can.length) {
      return {
        reply: `You can return items from ${can.length > 1 ? "these orders" : "this order"}:\n${list(can, (o) => line(o, [`Return by ${o.returnUntil}`]))}\n\n1. Open the order and tap Return this item.\n2. Choose a reason and add photos if something is wrong.\n3. Wait for our approval before you send it back.\n\nYour refund goes to the card you paid with once we approve and check the return. Want an exchange instead? Write that in the details, or call ${PHONE}.`,
        next,
      };
    }
    const coming = paid.find((o) => (o.stage === "preparing" || o.stage === "moving") && !o.sameDay);
    return {
      reply: `None of your orders can be returned online right now. ${coming ? `For order ${coming.number}, the return option appears once it's delivered. ` : ""}Standard orders can be returned within 30 days of delivery. Same-day delivery orders are final sale.\n\nRead the ${POLICY}, or call ${PHONE} if you think this is a mistake.`,
      next,
    };
  }

  if (id === "problem") {
    const o = paid.find((x) => x.stage === "delivered") ?? paid[0];
    const report = mail("Email us the details", `Problem with order ${o.number}`, `Order number: ${o.number}\nWhat is wrong (wrong part, damaged or missing):\n\nPlease attach photos of the part, its label and the box.`);
    return {
      reply:
        `Sorry about that, let's fix it. Is it this order?\n${line(o, [o.delivered && `Delivered ${o.delivered}`])}\n\n` +
        (o.returnUntil ? "Wrong or damaged part: open the order, tap Return this item, choose the reason and add photos.\n\n" : "") +
        `Missing, or something else: ${report} or call ${PHONE}. Please don't install a wrong or damaged part.`,
      next,
    };
  }

  if (id === "invoice") {
    return {
      reply: `Open an invoice, then print it or save it as a PDF:\n${list(paid, (o) => `• [Invoice for order ${o.number}](${o.url}/invoice)${o.placed ? ` - ${o.placed}` : ""}`)}${paid.length > 3 ? "\n\nOlder ones are in [My orders](/account/orders)." : ""}`,
      next,
    };
  }

  return {
    reply: `${paid.length > 1 ? "Here are your latest orders" : "Here's your order"}:\n${list(paid, (o) => line(o, [o.placed && `Placed ${o.placed}`, o.expected && o.stage === "moving" && `Expected ${o.expected}`], trackLink(o)))}\n${paid.length > 3 ? "\nSee them all in [My orders](/account/orders)." : ""}\nWhat do you need help with?`,
    next,
  };
}
