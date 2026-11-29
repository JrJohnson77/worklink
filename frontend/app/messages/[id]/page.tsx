"use client";
import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import Navbar from "../../../components/Navbar";
import ConversationList from "../../../components/ConversationList";
import { api } from "../../../lib/api";
import { useUser } from "../../../lib/useUser";
import ui from "../../../components/layout.module.css";
import styles from "../messages.module.css";

type Message = {
  id: number;
  body: string;
  createdAt: string;
  senderName: string;
  mine: boolean;
};

type Thread = {
  booking: { id: number; title: string; status: string };
  otherName: string;
  messages: Message[];
};

function formatTime(value: string) {
  return new Date(value).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function ChatPage() {
  const params = useParams<{ id: string }>();
  const bookingId = Number(params.id);
  const router = useRouter();
  const { user, ready } = useUser();

  const [thread, setThread] = useState<Thread | null>(null);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  async function loadThread() {
    try {
      const data = await api<Thread>(`/messages/${bookingId}`);
      setThread(data);
      setError("");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  useEffect(() => {
    if (!ready) {
      return;
    }
    if (!user) {
      router.push("/login");
      return;
    }

    loadThread();
    const timer = setInterval(loadThread, 4000);
    return () => clearInterval(timer);
  }, [ready, user, bookingId]);

  const messageCount = thread ? thread.messages.length : 0;

  useEffect(() => {
    if (bottomRef.current) {
      bottomRef.current.scrollIntoView({ block: "nearest" });
    }
  }, [messageCount]);

  async function handleSend(event: FormEvent) {
    event.preventDefault();

    const body = text.trim();
    if (body === "") {
      return;
    }

    setSending(true);
    try {
      await api(`/messages/${bookingId}`, { method: "POST", body: { body: body } });
      setText("");
      await loadThread();
    } catch (err) {
      setError((err as Error).message);
    }
    setSending(false);
  }

  return (
    <div className={ui.page}>
      <Navbar />
      <div className={ui.container}>
        <h1 className={styles.title}>Messages</h1>
        <div className={styles.layout}>
          <div className={styles.hideOnPhone}>
            {user && <ConversationList activeBookingId={bookingId} refreshKey={messageCount} />}
          </div>

          <div className={styles.chat}>
            <div className={styles.chatHeader}>
              <Link href="/messages" className={styles.backLink}>
                ← All
              </Link>
              <div>
                <strong>{thread ? thread.otherName : "Conversation"}</strong>
                {thread && (
                  <Link href={`/jobs/${thread.booking.id}`} className={styles.bookingLink}>
                    {thread.booking.title} · booking #{thread.booking.id}
                  </Link>
                )}
              </div>
            </div>

            <div className={styles.thread}>
              {error && <div className={ui.error}>{error}</div>}

              {thread && thread.messages.length === 0 && (
                <p className={styles.emptyThread}>
                  No messages yet. Say hello to {thread.otherName.split(" ")[0]}.
                </p>
              )}

              {thread &&
                thread.messages.map((message) => (
                  <div
                    key={message.id}
                    className={message.mine ? styles.rowMine : styles.rowTheirs}
                  >
                    <div className={message.mine ? styles.bubbleMine : styles.bubbleTheirs}>
                      <p>{message.body}</p>
                      <span>{formatTime(message.createdAt)}</span>
                    </div>
                  </div>
                ))}

              <div ref={bottomRef} />
            </div>

            <form className={styles.composer} onSubmit={handleSend}>
              <input
                className={ui.input}
                placeholder="Type a message"
                value={text}
                maxLength={1000}
                onChange={(event) => setText(event.target.value)}
                disabled={!thread || user?.role === "admin"}
                aria-label="Message"
              />
              <button
                className={styles.sendBtn}
                type="submit"
                disabled={sending || !thread || text.trim() === ""}
              >
                Send
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
