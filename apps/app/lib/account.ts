import { Platform } from "react-native";
import { reloadAppAsync } from "expo";
import type { StateStorage } from "zustand/middleware";

export const clientId = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || "";
export const apiRoot = (
  process.env.EXPO_PUBLIC_API_URL || "http://localhost:8000"
).replace(/\/$/, "");
const nativeKey = "akshara.session.v1";
const secureStorage = () => import("expo-secure-store");
let token = "";
let uid = "";
let revision = 0;
let saved: string | undefined;
let pending = "";
let writing: Promise<void> | null = null;
let timer: ReturnType<typeof setTimeout>;
let report = (_error: string) => {};
export const namespace = () => (clientId ? uid + "_" : "");

function reset() {
  token = "";
  if (Platform.OS === "web") window.location.replace("/");
  else void secureStorage().then(store => store.deleteItemAsync(nativeKey)).finally(() => reloadAppAsync());
}

export async function apiFetch(url: string, options: RequestInit = {}) {
  if (!clientId) return fetch(url, options);
  if (!token || !url.startsWith(apiRoot + "/v1/"))
    throw new Error("Account required");
  const headers = new Headers(options.headers);
  headers.set("Authorization", "Bearer " + token);
  const response = await fetch(url, { ...options, headers });
  if (response.status === 401) reset();
  return response;
}

export async function mediaUrl(url: string) {
  if (!clientId || !url.startsWith(apiRoot + "/v1/documents/")) return url;
  const response = await apiFetch(url, { headers: { "X-Media-Url": "1" } });
  if (!response.ok) throw new Error("Media unavailable");
  return (await response.json()).url as string;
}

export async function signIn(credential: string, onError: typeof report) {
  const response = await fetch(apiRoot + "/v1/auth/google", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ credential }),
  });
  if (!response.ok) throw new Error("Could not verify your Google account.");
  const data = await response.json();
  if (Platform.OS !== "web") await (await secureStorage()).setItemAsync(nativeKey, data.token);
  return activate(data, onError);
}

export async function resumeSession(onError: typeof report) {
  const headers = new Headers({"X-Akshara-Resume": "1"});
  if (Platform.OS !== "web") {
    const stored = await (await secureStorage()).getItemAsync(nativeKey);
    if (!stored) return null;
    headers.set("Authorization", "Bearer " + stored);
  }
  const response = await fetch(apiRoot + "/v1/auth/session", {headers, credentials:"same-origin"});
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("Could not restore session");
  return activate(await response.json(), onError);
}

function activate(data: {token:string;uid:string;revision:number;email:string;reader:object}, onError:typeof report) {
  token = data.token;
  uid = data.uid;
  revision = data.revision;
  report = onError;
  return { email: data.email as string, reader: data.reader };
}

async function drain() {
  while (pending && pending !== saved) {
    const next = pending;
    const response = await apiFetch(apiRoot + "/v1/me/reader", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ revision, reader: JSON.parse(next) }),
      keepalive: next.length < 30000,
    });
    if (response.status === 409)
      throw new Error("Changes on another device. Sign in again to reload.");
    if (!response.ok)
      throw new Error("Changes haven’t synced. Retry when connected.");
    revision = (await response.json()).revision;
    saved = next;
    report("");
  }
}

export function flush() {
  clearTimeout(timer);
  if (!writing)
    writing = drain()
      .catch((e) => report(e.message))
      .finally(() => {
        writing = null;
      });
  return writing;
}

export const cloudStorage: StateStorage = {
  getItem: () => null,
  removeItem: () => {},
  setItem: (_, value) => {
    if (!token) return;
    const { state } = JSON.parse(value);
    delete state.offlineDocIds;
    const next = JSON.stringify(state);
    // The first write is the freshly hydrated account, before the reader mounts.
    if (saved === undefined) saved = next;
    if (pending === next) return;
    pending = next;
    clearTimeout(timer);
    if (pending !== saved) timer = setTimeout(() => void flush(), 400);
  },
};

export async function signOut() {
  try {
    await flush();
    const response = await apiFetch(apiRoot + "/v1/auth/session", { method: "DELETE" });
    if (response.ok) reset();
    else if (response.status !== 401) report("Could not sign out. Please retry.");
  } catch {
    report("Reconnect to sign out securely.");
  }
}
