"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Navbar from "../../components/Navbar";
import DocumentViewer from "../../components/DocumentViewer";
import { api } from "../../lib/api";
import { useUser } from "../../lib/useUser";
import ui from "../../components/layout.module.css";
import styles from "../jobs/jobs.module.css";

type Stats = Record<string, number>;
type PendingV = {
  id: number;
  type: string;
  document_ref: string;
  user_name: string;
  email: string;
  category: string | null;
  hasFile: boolean;
};
type Alert = {
  id: number;
  trigger: string;
  created_at: string;
  booking_id: number;
  title: string;
  address: string | null;
  worker_name: string;
  worker_phone: string | null;
  worker_contact: string | null;
  hirer_name: string;
  hirer_phone: string | null;
  raised_by: string | null;
};

const STAT_LABELS: [string, string][] = [
  ["users", "Users"],
  ["workers", "Workers"],
  ["hirers", "Hirers"],
  ["openJobs", "Open jobs"],
  ["activeBookings", "Active bookings"],
  ["pendingVerifications", "Pending checks"],
  ["openAlerts", "Open alerts"],
];

export default function Admin() {
  const router = useRouter();
  const { user, ready } = useUser();
  const [stats, setStats] = useState<Stats | null>(null);
  const [pending, setPending] = useState<PendingV[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [error, setError] = useState("");
  const [viewing, setViewing] = useState<PendingV | null>(null);

  async function load() {
    try {
      const statsData = await api<Stats>("/admin/stats");
      const pendingData = await api<{ verifications: PendingV[] }>("/verifications?status=pending");
      const alertData = await api<{ alerts: Alert[] }>("/admin/alerts");

      setStats(statsData);
      setPending(pendingData.verifications);
      setAlerts(alertData.alerts);
      setError("");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  useEffect(() => {
    if (!ready) {
      return;
    }
    if (!user || user.role !== "admin") {
      router.push("/login");
      return;
    }

    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [ready, user, router]);

  async function review(id: number, status: "approved" | "rejected") {
    try {
      await api(`/verifications/${id}`, { method: "PATCH", body: { status } });
      setViewing(null);
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function resolve(id: number) {
    const note = window.prompt("How was this resolved? (e.g. 'Called worker, all safe')");
    if (!note || note.trim().length < 3) {
      return;
    }
    try {
      await api(`/admin/alerts/${id}`, { method: "PATCH", body: { note } });
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className={ui.page}>
      <Navbar />
      <div className={ui.container}>
        <h1 className={styles.title}>Admin</h1>
        {error && <div className={ui.error}>{error}</div>}
        {stats && (
          <div
            className={ui.card}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))",
              gap: 12,
            }}
          >
            {STAT_LABELS.map(([k, label]) => (
              <div key={k}>
                <div
                  style={{
                    fontSize: 26,
                    fontWeight: 700,
                    color: k === "openAlerts" && stats[k] > 0 ? "#b42318" : "#0b2a4a",
                  }}
                >
                  {stats[k]}
                </div>
                <div className={ui.muted}>{label}</div>
              </div>
            ))}
          </div>
        )}

        <div className={ui.card}>
          <h2>Open safety alerts ({alerts.length})</h2>
          {alerts.length === 0 && <p className={ui.empty}>No open alerts.</p>}
          {alerts.map((a) => (
            <div key={a.id} className={styles.item}>
              <div>
                <strong>
                  {a.trigger === "button" ? `🚨 SOS from ${a.raised_by}` : "⏰ Missed check-in"} ·
                  booking #{a.booking_id} “{a.title}”
                </strong>
                <p className={ui.muted}>
                  {new Date(a.created_at).toLocaleString()} · {a.address || "no address"} · Worker{" "}
                  {a.worker_name} {a.worker_phone || ""} (contact: {a.worker_contact || "none"}) ·
                  Hirer {a.hirer_name} {a.hirer_phone || ""}
                </p>
              </div>
              <button
                className={ui.btnOutline}
                style={{ width: "auto", padding: "0 14px" }}
                onClick={() => resolve(a.id)}
              >
                Resolve
              </button>
            </div>
          ))}
        </div>

        <div className={ui.card}>
          <h2>Verifications to review ({pending.length})</h2>
          {pending.length === 0 && <p className={ui.empty}>All caught up.</p>}
          {pending.map((v) => (
            <div key={v.id} className={styles.item}>
              <div>
                <strong>
                  {v.user_name} · {v.type === "id" ? "ID document" : `Licence – ${v.category}`}
                </strong>
                <p className={ui.muted}>
                  {v.email} · {v.document_ref}
                </p>
              </div>
              <button
                className={ui.btn}
                style={{ width: "auto", padding: "0 14px" }}
                onClick={() => setViewing(v)}
              >
                View document
              </button>
            </div>
          ))}
        </div>
      </div>

      {viewing && (
        <DocumentViewer
          verificationId={viewing.id}
          title={`${viewing.user_name} · ${viewing.type === "id" ? "ID document" : `Licence – ${viewing.category}`}`}
          subtitle={`${viewing.email} · ${viewing.document_ref}`}
          hasFile={viewing.hasFile}
          onApprove={() => review(viewing.id, "approved")}
          onReject={() => review(viewing.id, "rejected")}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  );
}
