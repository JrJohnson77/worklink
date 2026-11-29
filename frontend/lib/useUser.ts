"use client";
import { useEffect, useState } from "react";
import { getStoredUser, type User } from "./api";

export function useUser() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const load = () => {
      setUser(getStoredUser());
      setReady(true);
    };
    load();
    window.addEventListener("fiwi-auth", load);
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener("fiwi-auth", load);
      window.removeEventListener("storage", load);
    };
  }, []);

  return { user, ready };
}
