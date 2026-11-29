"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "../lib/api";
import styles from "./ConversationList.module.css";

type Conversation = {
  bookingId: number;
  title: string;
  status: string;
  otherName: string;
  lastMessage: string | null;
  lastMessageAt: string | null;
  lastMessageMine: boolean;
};

type Props = {
  activeBookingId?: number;
  refreshKey?: number;
};

function formatTime(value: string | null) {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  const isToday = date.toDateString() === new Date().toDateString();
  if (isToday) {
    return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export default function ConversationList({ activeBookingId, refreshKey }: Props) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadConversations() {
      try {
        const data = await api<{ conversations: Conversation[] }>("/messages/conversations");
        setConversations(data.conversations);
        setError("");
      } catch (err) {
        setError((err as Error).message);
      }
      setLoaded(true);
    }

    loadConversations();
    const timer = setInterval(loadConversations, 10000);
    return () => clearInterval(timer);
  }, [refreshKey]);

  return (
    <div className={styles.list}>
      <h2 className={styles.heading}>Conversations</h2>

      {error && <p className={styles.empty}>{error}</p>}

      {loaded && !error && conversations.length === 0 && (
        <p className={styles.empty}>
          No conversations yet. Chat opens when a worker accepts a booking.
        </p>
      )}

      {conversations.map((conversation) => {
        const isActive = conversation.bookingId === activeBookingId;

        let preview = "No messages yet";
        if (conversation.lastMessage) {
          preview = conversation.lastMessage;
          if (conversation.lastMessageMine) {
            preview = "You: " + preview;
          }
        }

        return (
          <Link
            key={conversation.bookingId}
            href={`/messages/${conversation.bookingId}`}
            className={isActive ? styles.itemActive : styles.item}
          >
            <div className={styles.itemTop}>
              <strong>{conversation.otherName}</strong>
              <span className={styles.time}>{formatTime(conversation.lastMessageAt)}</span>
            </div>
            <div className={styles.jobTitle}>{conversation.title}</div>
            <div className={styles.preview}>{preview}</div>
          </Link>
        );
      })}
    </div>
  );
}
