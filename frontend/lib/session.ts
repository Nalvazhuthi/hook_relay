// "Remember me" keeps the token in localStorage. Otherwise it goes in a session cookie,
// which every tab can read and the browser drops when it closes.
const KEY = "token";
const COOKIE = "hookrelay_session";

/** Sent on window after the name or email changes, so the sidebar shows the new one. */
export const ACCOUNT_CHANGED = "hookrelay:account-changed";

const cookie = (value: string, extra = "") =>
  `${COOKIE}=${value}; Path=/; SameSite=Strict${window.location.protocol === "https:" ? "; Secure" : ""}${extra}`;

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  const saved = document.cookie.split("; ").find((item) => item.startsWith(`${COOKIE}=`));
  return saved?.slice(COOKIE.length + 1) || localStorage.getItem(KEY);
}

export function clearToken() {
  localStorage.removeItem(KEY);
  document.cookie = cookie("", "; Max-Age=0");
}

export function saveToken(token: string, remember: boolean) {
  clearToken();
  if (remember) localStorage.setItem(KEY, token);
  else document.cookie = cookie(token);
}

/** Swaps the token for a newer one, stored the same way. */
export function replaceToken(token: string) {
  saveToken(token, localStorage.getItem(KEY) !== null);
}

export function authHeaders() {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : undefined;
}
