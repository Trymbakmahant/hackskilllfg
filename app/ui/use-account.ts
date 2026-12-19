import { useCallback, useEffect, useState } from "react";

type Account = { id: string; email: string };

export function useAccount() {
  const [account, setAccount] = useState<Account | null>(null);
  const [authError, setAuthError] = useState("");
  const [connection, setConnection] = useState(0);
  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/account", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const { account: next } = await res.json();
      setAccount((previous) => (previous?.id === next?.id ? previous : next));
    } catch {
      setAuthError("Could not check your account. Please reload.");
    }
  }, []);

  useEffect(() => {
    const channel = new BroadcastChannel("yearmark-auth");
    channel.onmessage = async (event) => {
      if (event.data === "failed") {
        setAuthError(
          "Google authorization was cancelled or failed. Please try again.",
        );
      } else if (event.data === "connected") {
        await refresh();
        setConnection((n) => n + 1);
      } else if (event.data === "logout") {
        window.location.reload();
      }
    };
    const timer = setTimeout(refresh, 0);
    return () => {
      clearTimeout(timer);
      channel.close();
    };
  }, [refresh]);

  function connect(calendar = false) {
    setAuthError("");
    const popup = window.open(
      calendar ? "/auth/start?calendar=1" : "/auth/start",
      "yearmark-google",
      "popup,width=510,height=720",
    );
    if (!popup) setAuthError("Allow pop-ups for Yearmark and try again.");
  }
  async function signOut() {
    if (
      !window.confirm(
        "Sign out and clear this tab's draft? Your published links will stay active.",
      )
    )
      return;
    const res = await fetch("/api/account", { method: "DELETE" }).catch(
      () => null,
    );
    if (!res?.ok) return setAuthError("Could not sign out. Please retry.");
    const channel = new BroadcastChannel("yearmark-auth");
    channel.postMessage("logout");
    channel.close();
    window.location.reload();
  }
  return { account, authError, setAuthError, connection, connect, signOut };
}

export type Auth = ReturnType<typeof useAccount>;
