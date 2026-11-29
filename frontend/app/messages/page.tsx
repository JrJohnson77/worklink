"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Navbar from "../../components/Navbar";
import ConversationList from "../../components/ConversationList";
import { useUser } from "../../lib/useUser";
import ui from "../../components/layout.module.css";
import styles from "./messages.module.css";

export default function MessagesPage() {
  const router = useRouter();
  const { user, ready } = useUser();

  useEffect(() => {
    if (ready && !user) {
      router.push("/login");
    }
  }, [ready, user, router]);

  return (
    <div className={ui.page}>
      <Navbar />
      <div className={ui.container}>
        <h1 className={styles.title}>Messages</h1>
        <div className={styles.layout}>
          {user && <ConversationList />}
          <div className={`${styles.chat} ${styles.placeholder} ${styles.hideOnPhone}`}>
            <p>Choose a conversation to start chatting.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
