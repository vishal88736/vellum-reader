import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AppState, Platform, Pressable, Text, View } from "react-native";
import { clientId, flush, signIn, signOut, resumeSession } from "@/lib/account";
import { useAksharaStore } from "@/lib/store";

const Account = createContext("");
type Google = {
  accounts: {
    id: {
      initialize(options: {
        client_id: string;
        callback: (result: { credential: string }) => void;
      }): void;
      renderButton(node: HTMLElement, options: Record<string, string>): void;
    };
  };
};

export function AccountBar() {
  const email = useContext(Account);
  if (!email) return null;
  return (
    <View
      style={{
        flexDirection: "row",
        width: "100%",
        maxWidth: 1180,
        alignSelf: "center",
        paddingHorizontal: 20,
        paddingVertical: 8,
        backgroundColor: "#fefaf1",
        gap: 14,
      }}
    >
      <Text numberOfLines={1} style={{ flex: 1, color: "#425944" }}>
        {email}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => void signOut().catch(() => {})}
      >
        <Text style={{ color: "#315237", fontWeight: "600" }}>Sign out</Text>
      </Pressable>
    </View>
  );
}

export function AccountGate({ children }: { children: ReactNode }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const button = useRef<React.ComponentRef<typeof View>>(null);
  const busy = useRef(false);

  const [restoring, setRestoring] = useState(Boolean(clientId));

  function openAccount(account: Awaited<ReturnType<typeof signIn>>) {
      useAksharaStore.setState(
        {
          ...useAksharaStore.getInitialState(),
          vaultItems: [],
          ...account.reader,
        },
        true,
      );
      setError("");
      setEmail(account.email || "Google account");
  }

  useEffect(() => {
    if (!clientId) return;
    let active = true;
    resumeSession(setError).then(account => {
      if (active && account) openAccount(account);
    }).catch(() => {
      if (active) setError("Could not reconnect. Reload to try again.");
    }).finally(() => { if (active) setRestoring(false); });
    return () => { active = false; };
  }, []);

  async function accept(credential: string) {
    if (busy.current) return;
    busy.current = true;
    try {
      const account = await signIn(credential, setError);
      openAccount(account);
    } catch {
      setError("Sign-in failed. Check your connection and try again.");
    } finally {
      busy.current = false;
    }
  }

  useEffect(() => {
    if (restoring || !clientId || Platform.OS !== "web" || email) return;
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.onload = () => {
      const google = (window as unknown as { google: Google }).google;
      if (!button.current) return;
      google.accounts.id.initialize({
        client_id: clientId,
        callback: (result) => void accept(result.credential),
      });
      google.accounts.id.renderButton(
        button.current as unknown as HTMLElement,
        { theme: "outline", size: "large", shape: "pill" },
      );
    };
    script.onerror = () =>
      setError(
        "Google sign-in could not load. Check your connection and reload.",
      );
    document.head.appendChild(script);
    return () => script.remove();
  }, [email, restoring]);

  useEffect(() => {
    if (!email) return;
    const save = () => void flush();
    if (Platform.OS === "web") {
      window.addEventListener("pagehide", save);
      return () => window.removeEventListener("pagehide", save);
    }
    const listener = AppState.addEventListener("change", (state) => {
      if (state !== "active") save();
    });
    return () => listener.remove();
  }, [email]);

  async function nativeLogin() {
    try {
      const { GoogleSignin } =
        require("@react-native-google-signin/google-signin") as typeof import("@react-native-google-signin/google-signin");
      GoogleSignin.configure({
        webClientId: clientId,
        iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
      });
      if (Platform.OS === "android") await GoogleSignin.hasPlayServices();
      const result = await GoogleSignin.signIn();
      if (result.data?.idToken) await accept(result.data.idToken);
      else if (result.type !== "cancelled")
        setError("Google did not return a sign-in token.");
    } catch {
      setError("Google sign-in is unavailable in this build.");
    }
  }

  if (!clientId) return children;
  if (restoring) return <View style={{flex:1,alignItems:"center",justifyContent:"center",backgroundColor:"#FAF6EE"}}><Text>Opening your library…</Text></View>;
  if (email)
    return (
      <Account.Provider value={email}>
        {error ? (
          <Pressable onPress={() => void flush()}>
            <Text style={{ color: "#912d23", padding: 12 }}>{error}</Text>
          </Pressable>
        ) : null}
        {children}
      </Account.Provider>
    );
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#FAF6EE",
        padding: 24,
        gap: 22,
      }}
    >
      <Text
        style={{
          fontSize: 44,
          color: "#274433",
          fontFamily: Platform.OS === "ios" ? "Georgia" : "serif",
        }}
      >
        Akshara
      </Text>
      <Text style={{ color: "#425944", fontSize: 17, textAlign: "center" }}>
        Sign in to open your private library and reading vault.
      </Text>
      {Platform.OS === "web" ? (
        <View ref={button} />
      ) : (
        <Pressable
          onPress={nativeLogin}
          accessibilityRole="button"
          style={{
            backgroundColor: "#274433",
            borderRadius: 24,
            paddingVertical: 14,
            paddingHorizontal: 24,
          }}
        >
          <Text style={{ color: "white" }}>Sign in with Google</Text>
        </Pressable>
      )}
      {error ? <Text style={{ color: "#912d23" }}>{error}</Text> : null}
    </View>
  );
}
