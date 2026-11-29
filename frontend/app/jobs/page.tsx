"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Navbar from "../../components/Navbar";
import { api } from "../../lib/api";
import { useUser } from "../../lib/useUser";
import ui from "../../components/layout.module.css";
import styles from "./jobs.module.css";

type Row = {
  id: number;
  status: string;
  startTime: string;
  title: string;
  location: string;
  otherParty: string;
};

const STATUS_LABEL: Record<string, string> = {
  requested: "Requested",
  accepted: "Accepted",
  declined: "Declined",
  arrived: "Worker arrived",
  in_progress: "In progress",
  completed: "Completed – awaiting payment",
  paid: "Paid",
  cancelled: "Cancelled",
};

export default function MyBookings() {
  const router = useRouter();
  const { user, ready } = useUser();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadBookings() {
      try {
        const data = await api<{ bookings: Row[] }>("/bookings/mine");
        setRows(data.bookings);
      } catch (err) {
        setError((err as Error).message);
      }
    }

    if (!ready) {
      return;
    }
    if (!user) {
      router.push("/login");
      return;
    }
    loadBookings();
  }, [ready, user, router]);

  const finishedStatuses = ["paid", "declined", "cancelled"];
  const active: Row[] = [];
  const past: Row[] = [];
  for (const row of rows || []) {
    if (finishedStatuses.includes(row.status)) {
      past.push(row);
    } else {
      active.push(row);
    }
  }

  const list = (items: Row[]) =>
    items.map((r) => (
      <Link key={r.id} href={`/jobs/${r.id}`} className={styles.item}>
        <div>
          <strong>{r.title}</strong>
          <p className={ui.muted}>
            {new Date(r.startTime).toLocaleString(undefined, {
              weekday: "short",
              day: "numeric",
              month: "short",
              hour: "numeric",
              minute: "2-digit",
            })}{" "}
            · {r.location} · {r.otherParty}
          </p>
        </div>
        <span className={`${styles.status} ${styles[r.status] || ""}`}>
          {STATUS_LABEL[r.status] || r.status}
        </span>
      </Link>
    ));

  return (
    <div className={ui.page}>
      <Navbar />
      <div className={ui.container}>
        <h1 className={styles.title}>My bookings</h1>
        {error && <div className={ui.error}>{error}</div>}
        {rows && rows.length === 0 && (
          <p className={ui.empty}>
            No bookings yet.{" "}
            {user?.role === "hirer" ? (
              <Link href="/">Find a worker</Link>
            ) : (
              "When a hirer books you, it will show up here."
            )}
          </p>
        )}
        {active.length > 0 && (
          <div className={ui.card}>
            <h2>Active</h2>
            {list(active)}
          </div>
        )}
        {past.length > 0 && (
          <div className={ui.card}>
            <h2>Past</h2>
            {list(past)}
          </div>
        )}
      </div>
    </div>
  );
}
