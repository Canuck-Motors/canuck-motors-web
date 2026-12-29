// Persist transitions across full-page auth redirects, including logout to /login.
const accountKey = "cm-axel-account";
const seenKey = "cm-axel-intro-v2";

export function trackAccount(account: string) {
  try {
    const previous = sessionStorage.getItem(accountKey);
    if (previous !== null && previous !== account) queueIntro();
    sessionStorage.setItem(accountKey, account);
  } catch {
    // Chat still works when storage is unavailable.
  }
}

export function queueIntro() {
  try {
    sessionStorage.setItem(seenKey, "pending");
  } catch {
    // Never interrupt an authentication redirect.
  }
}

export function shouldPlay(path: string, hasChat: boolean) {
  if (/^\/(admin|checkout|auth|register)(\/|$)/.test(path)) return false;
  try {
    const state = sessionStorage.getItem(seenKey);
    return state === "pending" || (!state && !hasChat && !/^\/login(\/|$)/.test(path));
  } catch {
    return false;
  }
}

export function markPlayed() {
  try {
    sessionStorage.setItem(seenKey, "1");
  } catch {
    // Storage may have become unavailable during playback.
  }
}
