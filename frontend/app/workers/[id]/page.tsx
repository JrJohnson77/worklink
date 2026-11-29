"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import Navbar from "../../../components/Navbar";
import { Avatar, Badges, Stars, TrustScore } from "../../../components/ui";
import { CURRENCY } from "../../../lib/brand";
import { api, type Worker } from "../../../lib/api";
import { useUser } from "../../../lib/useUser";
import ui from "../../../components/layout.module.css";
import styles from "./worker.module.css";

type Profile = {
  worker: Worker;
  reviews: { id: number; rating: number; comment: string | null; author: string }[];
  trustFactors: { label: string; ok: boolean }[];
};

function tomorrow() {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

export default function WorkerProfile() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, ready } = useUser();
  const [data, setData] = useState<Profile | null>(null);
  const [error, setError] = useState("");

  const isWorker = user !== null && user.role === "worker";

  useEffect(() => {
    if (ready && isWorker) {
      router.replace("/jobs");
    }
  }, [ready, isWorker, router]);

  const [date, setDate] = useState(tomorrow());
  const [start, setStart] = useState("09:00");
  const [hours, setHours] = useState(4);
  const [payment, setPayment] = useState<"cash" | "bank">("bank");
  const [address, setAddress] = useState("");
  const [jobId, setJobId] = useState<string | null>(null);
  const [booking, setBooking] = useState(false);
  const [bookError, setBookError] = useState("");

  useEffect(() => {
    async function loadProfile() {
      try {
        const profile = await api<Profile>(`/workers/${id}`);
        setData(profile);
      } catch (err) {
        setError((err as Error).message);
      }
    }

    const urlParams = new URLSearchParams(window.location.search);
    setJobId(urlParams.get("jobId"));
    loadProfile();
  }, [id]);

  if (!ready || isWorker) {
    return (
      <div className={ui.page}>
        <Navbar />
      </div>
    );
  }

  if (error) {
    return (
      <div className={ui.page}>
        <Navbar />
        <div className={ui.container}>
          <div className={ui.error}>{error}</div>
          <Link href="/" className={ui.back}>
            ← Back to results
          </Link>
        </div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className={ui.page}>
        <Navbar />
        <div className={ui.container}>
          <p className={ui.empty}>Loading...</p>
        </div>
      </div>
    );
  }

  const { worker, reviews, trustFactors } = data;
  const rate = worker.hourlyRate || 0;
  const subtotal = rate * hours;
  const fee = Math.round(subtotal * 0.05);

  async function requestBooking() {
    setBookError("");
    if (!user) return router.push("/login");
    setBooking(true);
    try {
      const startTime = new Date(`${date}T${start}`).toISOString();
      const res = await api<{ id: number }>("/bookings", {
        method: "POST",
        body: {
          workerId: worker.id,
          startTime,
          hours,
          paymentMethod: payment,
          ...(jobId ? { jobId: Number(jobId) } : { address: address || undefined }),
        },
      });
      router.push(`/jobs/${res.id}`);
    } catch (e) {
      setBookError((e as Error).message);
    } finally {
      setBooking(false);
    }
  }

  return (
    <div className={ui.page}>
      <Navbar />
      <div className={ui.container}>
        <Link href="/" className={ui.back}>
          ← Back to results
        </Link>
        <div className={ui.twoCol}>
          <div>
            <div className={ui.card}>
              <div className={styles.header}>
                <Avatar name={worker.name} size={72} />
                <div className={styles.headerInfo}>
                  <h1>{worker.name}</h1>
                  <p>
                    {worker.trade || worker.category} · {worker.location || "Location not set"}
                  </p>
                  <div className={styles.headerMeta}>
                    <Stars rating={worker.rating} />
                    <span className={ui.muted}>{worker.jobsDone} jobs completed</span>
                  </div>
                  <Badges verification={worker.verification} />
                </div>
              </div>
            </div>

            <div className={ui.card}>
              <h2>About</h2>
              <p className={styles.about}>
                {worker.bio || "This worker hasn't written a bio yet."}
              </p>
              {worker.category && (
                <div className={styles.skills}>
                  <span className={styles.skill}>{worker.category}</span>
                </div>
              )}
            </div>

            <div className={ui.card}>
              <div className={styles.trustHeader}>
                <h2>Safety &amp; trust</h2>
                <TrustScore score={worker.trustScore} />
              </div>
              <p className={ui.muted}>
                The trust score is calculated by our risk engine from verification, ratings, job
                history and safety reports.
              </p>
              <ul className={styles.factors}>
                {trustFactors.map((f) => (
                  <li key={f.label} className={f.ok ? styles.factorOk : styles.factorNo}>
                    {f.ok ? "✓" : "–"} {f.label}
                  </li>
                ))}
              </ul>
            </div>

            <div className={ui.card}>
              <h2>Reviews ({worker.reviewCount})</h2>
              {reviews.length === 0 && <p className={ui.muted}>No reviews yet.</p>}
              {reviews.map((r) => (
                <div key={r.id} className={styles.review}>
                  <div className={styles.reviewTop}>
                    <strong>{r.author}</strong>
                    <span>{"★".repeat(r.rating)}</span>
                  </div>
                  {r.comment && <p>{r.comment}</p>}
                </div>
              ))}
            </div>
          </div>

          <aside className={`${ui.card} ${styles.booking}`}>
            <h2>
              {CURRENCY}
              {rate.toLocaleString()}
              <span className={ui.muted}> / hour</span>
            </h2>
            {jobId && <p className={ui.success}>Booking for your posted job #{jobId}</p>}
            <div className={ui.field}>
              <label htmlFor="date">Date</label>
              <input
                id="date"
                type="date"
                className={ui.input}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div className={styles.inline}>
              <div className={ui.field}>
                <label htmlFor="start">Start</label>
                <input
                  id="start"
                  type="time"
                  className={ui.input}
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                />
              </div>
              <div className={ui.field}>
                <label htmlFor="hours">Hours</label>
                <input
                  id="hours"
                  type="number"
                  min={1}
                  max={24}
                  className={ui.input}
                  value={hours}
                  onChange={(e) => setHours(Math.min(24, Math.max(1, Number(e.target.value) || 1)))}
                />
              </div>
            </div>
            {!jobId && (
              <div className={ui.field}>
                <label htmlFor="address">Address</label>
                <input
                  id="address"
                  className={ui.input}
                  placeholder="Shared only after they accept"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>
            )}
            <div className={ui.field}>
              <span className={ui.label}>Pay on completion by</span>
              <div className={ui.radioGroup}>
                {(["cash", "bank"] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={payment === p ? ui.radioActive : ui.radio}
                    onClick={() => setPayment(p)}
                  >
                    {p === "cash" ? "💵 Cash" : "🏦 Bank transfer"}
                  </button>
                ))}
              </div>
            </div>
            <div className={ui.row}>
              <span>
                {CURRENCY}
                {rate.toLocaleString()} × {hours} hrs
              </span>
              <span>
                {CURRENCY}
                {subtotal.toLocaleString()}
              </span>
            </div>
            <div className={ui.row}>
              <span>Service fee (5%)</span>
              <span>
                {CURRENCY}
                {fee.toLocaleString()}
              </span>
            </div>
            <div className={`${ui.row} ${ui.total}`}>
              <span>Total due after job</span>
              <span>
                {CURRENCY}
                {(subtotal + fee).toLocaleString()}
              </span>
            </div>
            {bookError && <div className={`${ui.error} ${styles.bookBtn}`}>{bookError}</div>}
            {ready && user && user.role !== "hirer" ? (
              <p className={`${ui.muted} ${styles.bookBtn}`}>
                Sign in with a hirer account to book workers.
              </p>
            ) : (
              <button
                className={`${ui.btn} ${styles.bookBtn}`}
                onClick={requestBooking}
                disabled={booking || !worker.isAvailable}
              >
                {!worker.isAvailable
                  ? "Not taking bookings"
                  : booking
                    ? "Sending request..."
                    : user
                      ? "Request Service"
                      : "Sign in to book"}
              </button>
            )}
            <p className={styles.note}>
              You won&apos;t pay anything until you confirm the job is complete.
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}
