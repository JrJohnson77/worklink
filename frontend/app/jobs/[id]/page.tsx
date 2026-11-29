"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import Navbar from "../../../components/Navbar";
import { Avatar, Badges, TrustScore } from "../../../components/ui";
import { CURRENCY } from "../../../lib/brand";
import { api } from "../../../lib/api";
import { useUser } from "../../../lib/useUser";
import ui from "../../../components/layout.module.css";
import styles from "./job.module.css";

type Detail = {
  booking: {
    id: number;
    status: string;
    title: string;
    location: string;
    address: string | null;
    onsiteContact: string | null;
    startTime: string;
    endTime: string;
    completionDeadline: string;
    arrivedAt: string | null;
    startedAt: string | null;
    completedAt: string | null;
    paymentMethod: "cash" | "bank";
    rate: number;
    hours: number;
    subtotal: number;
    fee: number;
    total: number;
  };
  myRole: "hirer" | "worker" | "admin";
  worker: {
    id: number;
    name: string;
    trade: string;
    trustScore: number;
    phone: string | null;
    verification: { id: boolean; licensed: boolean };
  };
  hirer: { id: number; name: string; trustScore: number; phone: string | null };
  payment: { amount: number; fee: number; method: string; status: "sent" | "received" } | null;
  alerts: {
    id: number;
    trigger: "button" | "missed_checkin";
    status: string;
    createdAt: string;
    raisedByMe: boolean;
  }[];
  reviews: { rating: number; comment: string | null; byMe: boolean }[];
  allowedNext: string[];
  canMessage: boolean;
};

const STEPS = [
  { key: "requested", label: "Requested" },
  { key: "accepted", label: "Accepted" },
  { key: "arrived", label: "Worker arrived" },
  { key: "in_progress", label: "In progress" },
  { key: "completed", label: "Completed" },
  { key: "paid", label: "Paid" },
];

const ACTION_LABEL: Record<string, string> = {
  accepted: "Accept booking",
  declined: "Decline",
  arrived: "I've arrived",
  in_progress: "Start job",
  completed: "Confirm job is complete",
  cancelled: "Cancel booking",
};

const fmt = (d: string | null) =>
  d
    ? new Date(d).toLocaleString(undefined, {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      })
    : "–";
const fmtTime = (d: string | null) =>
  d ? new Date(d).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : "–";

function getLocation(): Promise<{ latitude?: number; longitude?: number }> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve({});
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude }),
      () => resolve({}),
      { timeout: 4000 },
    );
  });
}

export default function BookingTracker() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, ready } = useUser();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sosOpen, setSosOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");

  async function load() {
    try {
      const data = await api<Detail>(`/bookings/${id}`);
      setDetail(data);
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

    load();
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, [ready, user, id, router]);

  async function runAction(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  }

  function changeStatus(status: string) {
    runAction(async () => {
      await api(`/bookings/${id}/status`, { method: "PATCH", body: { status: status } });
    });
  }

  function sendSos() {
    setSosOpen(false);
    runAction(async () => {
      const myLocation = await getLocation();
      await api(`/bookings/${id}/sos`, { method: "POST", body: myLocation });
    });
  }

  function recordPayment() {
    runAction(async () => {
      await api(`/bookings/${id}/payment`, { method: "POST" });
    });
  }

  function confirmPayment() {
    runAction(async () => {
      await api(`/bookings/${id}/payment/confirm`, { method: "POST" });
    });
  }

  function submitReview() {
    runAction(async () => {
      const body = { rating: rating, comment: comment || undefined };
      await api(`/bookings/${id}/reviews`, { method: "POST", body: body });
    });
  }

  if (!detail) {
    return (
      <div className={ui.page}>
        <Navbar />
        <div className={ui.container}>
          {error ? <div className={ui.error}>{error}</div> : <p className={ui.empty}>Loading...</p>}
        </div>
      </div>
    );
  }

  const { booking, myRole, worker, hirer, payment, alerts, reviews } = detail;

  let stepIndex = STEPS.findIndex((step) => step.key === booking.status);
  if (booking.status === "paid") {
    stepIndex = STEPS.length;
  }

  const ended = booking.status === "declined" || booking.status === "cancelled";
  const active = !ended && booking.status !== "paid";

  let other = null;
  if (myRole === "worker") {
    other = { name: hirer.name, sub: "Hirer", trust: hirer.trustScore, phone: hirer.phone };
  }

  const myReview = reviews.find((review) => review.byMe);
  const openAlerts = alerts.filter((alert) => alert.status === "open");
  const deadlineTime = fmtTime(booking.completionDeadline);

  function getStepClass(index: number) {
    if (index < stepIndex) {
      return styles.done;
    }
    if (index === stepIndex) {
      return styles.current;
    }
    return styles.todo;
  }

  function getNextStepText() {
    const status = booking.status;

    if (myRole === "worker") {
      if (status === "requested")
        return "A hirer has asked to book you. Accept to see the address.";
      if (status === "accepted") return 'Tap "I\'ve arrived" when you get to the address.';
      if (status === "arrived") return "Start the job when you begin work.";
    }

    if (myRole === "hirer") {
      if (status === "requested") return "Waiting for the worker to accept.";
      if (status === "accepted") return "The worker has accepted. They'll check in on arrival.";
      if (status === "arrived" || status === "in_progress") {
        return `Confirm when the work is finished. If it isn't closed by ${deadlineTime}, we check on both of you.`;
      }
    }

    return "";
  }

  return (
    <div className={ui.page}>
      <Navbar />
      <div className={ui.container}>
        <Link href="/jobs" className={ui.back}>
          ← My bookings
        </Link>
        <div className={styles.topRow}>
          <div>
            <span className={ui.muted}>
              Booking #{booking.id} · you are the {myRole}
            </span>
            <h1 className={styles.title}>{booking.title}</h1>
          </div>
          {active && myRole !== "admin" && (
            <button className={styles.sos} onClick={() => setSosOpen(true)} aria-label="SOS">
              SOS
            </button>
          )}
        </div>

        {error && <div className={ui.error}>{error}</div>}
        {openAlerts.map((a) =>
          a.trigger === "button" ? (
            <div key={a.id} className={styles.alertRed}>
              🚨 SOS {a.raisedByMe ? "sent" : "raised by the other party"} at {fmtTime(a.createdAt)}
              . Trusted contacts and the safety team have been alerted.
            </div>
          ) : (
            <div key={a.id} className={styles.alertAmber}>
              ⏰ This job passed its end time plus the grace period without being closed. Trusted
              contacts were messaged at {fmtTime(a.createdAt)} and the safety team is following up.
            </div>
          ),
        )}
        {ended && <div className={styles.alertAmber}>This booking was {booking.status}.</div>}

        {!ended && (
          <div className={ui.card}>
            <ol className={styles.steps}>
              {STEPS.map((step, index) => (
                <li key={step.key} className={getStepClass(index)}>
                  <span className={styles.dot}>{index < stepIndex ? "✓" : index + 1}</span>
                  <span className={styles.stepLabel}>{step.label}</span>
                </li>
              ))}
            </ol>
          </div>
        )}

        <div className={`${ui.twoCol} ${styles.body}`}>
          <div>
            {detail.allowedNext.length > 0 && (
              <div className={ui.card}>
                <h2>Next step</h2>
                <p className={styles.lead}>{getNextStepText()}</p>
                <div className={styles.actions}>
                  {detail.allowedNext.map((s) => (
                    <button
                      key={s}
                      className={["declined", "cancelled"].includes(s) ? ui.btnOutline : ui.btn}
                      onClick={() => changeStatus(s)}
                      disabled={busy}
                    >
                      {ACTION_LABEL[s] || s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {detail.allowedNext.length === 0 && active && booking.status !== "completed" && (
              <div className={ui.card}>
                <h2>{STEPS[stepIndex] ? STEPS[stepIndex].label : ""}</h2>
                <p className={styles.lead}>
                  {myRole === "worker"
                    ? `When you're done, the hirer confirms completion. If it isn't closed by ${fmtTime(booking.completionDeadline)}, we check on you.`
                    : "Waiting on the worker."}
                </p>
              </div>
            )}

            {booking.status === "completed" && myRole === "hirer" && !payment && (
              <div className={ui.card}>
                <h2>Pay {worker.name.split(" ")[0]}</h2>
                <p className={styles.lead}>
                  Payment method:{" "}
                  <strong>{booking.paymentMethod === "bank" ? "Bank transfer" : "Cash"}</strong>
                </p>
                <div className={styles.payBox}>
                  <div className={ui.row}>
                    <span>
                      Work ({booking.hours} hrs × {CURRENCY}
                      {booking.rate.toLocaleString()})
                    </span>
                    <span>
                      {CURRENCY}
                      {booking.subtotal.toLocaleString()}
                    </span>
                  </div>
                  <div className={ui.row}>
                    <span>Service fee</span>
                    <span>
                      {CURRENCY}
                      {booking.fee.toLocaleString()}
                    </span>
                  </div>
                  <div className={`${ui.row} ${ui.total}`}>
                    <span>Total</span>
                    <span>
                      {CURRENCY}
                      {booking.total.toLocaleString()}
                    </span>
                  </div>
                </div>
                <button className={ui.btn} disabled={busy} onClick={recordPayment}>
                  {booking.paymentMethod === "bank"
                    ? "I've sent the transfer"
                    : "I've paid in cash"}
                </button>
              </div>
            )}
            {payment && payment.status === "sent" && (
              <div className={ui.card}>
                <h2>Payment sent</h2>
                <p className={styles.lead}>
                  {CURRENCY}
                  {payment.amount.toLocaleString()} by{" "}
                  {payment.method === "bank" ? "bank transfer" : "cash"}.{" "}
                  {myRole === "worker"
                    ? "Confirm once you have it."
                    : "Waiting for the worker to confirm receipt."}
                </p>
                {myRole === "worker" && (
                  <button className={ui.btn} disabled={busy} onClick={confirmPayment}>
                    I received the payment
                  </button>
                )}
              </div>
            )}
            {booking.status === "completed" && myRole === "worker" && !payment && (
              <div className={ui.card}>
                <h2>Job complete</h2>
                <p className={styles.lead}>
                  The hirer has confirmed the job. Waiting for them to pay.
                </p>
              </div>
            )}

            {["completed", "paid"].includes(booking.status) && myRole !== "admin" && !myReview && (
              <div className={ui.card}>
                <h2>
                  Rate {myRole === "hirer" ? worker.name.split(" ")[0] : hirer.name.split(" ")[0]}
                </h2>
                <div className={styles.rating}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      className={n <= rating ? styles.starOn : styles.starOff}
                      onClick={() => setRating(n)}
                      aria-label={`${n} stars`}
                    >
                      ★
                    </button>
                  ))}
                </div>
                <textarea
                  className={ui.input}
                  placeholder="How did it go? (optional)"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                />
                <div className={styles.actions}>
                  <button className={ui.btn} disabled={busy || rating === 0} onClick={submitReview}>
                    Submit review
                  </button>
                </div>
              </div>
            )}
            {myReview && (
              <div className={ui.success}>
                Thanks, you rated this job {"★".repeat(myReview.rating)}.
              </div>
            )}

            <div className={ui.card}>
              <h2>Details</h2>
              <div className={ui.row}>
                <span className={ui.muted}>When</span>
                <span>
                  {fmt(booking.startTime)} – {fmtTime(booking.endTime)} ({booking.hours} hrs)
                </span>
              </div>
              <div className={ui.row}>
                <span className={ui.muted}>Where</span>
                <span>
                  {booking.address || `${booking.location} (address shared after you accept)`}
                </span>
              </div>
              {booking.onsiteContact && (
                <div className={ui.row}>
                  <span className={ui.muted}>On-site contact</span>
                  <span>{booking.onsiteContact}</span>
                </div>
              )}
              <div className={ui.row}>
                <span className={ui.muted}>Payment</span>
                <span>
                  {booking.paymentMethod === "bank" ? "Bank transfer" : "Cash"} on completion ·{" "}
                  {CURRENCY}
                  {booking.total.toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          <aside className={ui.card}>
            {other ? (
              <div className={styles.workerTop}>
                <Avatar name={other.name} size={56} />
                <div>
                  <strong>{other.name}</strong>
                  <p className={ui.muted}>{other.sub}</p>
                </div>
              </div>
            ) : (
              <div className={styles.workerTop}>
                <Avatar name={worker.name} size={56} />
                <div>
                  <strong>{worker.name}</strong>
                  <p className={ui.muted}>{worker.trade}</p>
                </div>
              </div>
            )}
            <div className={styles.workerMeta}>
              {!other && <Badges verification={worker.verification} />}
              <TrustScore score={other ? other.trust : worker.trustScore} />
            </div>
            <div className={styles.checkin}>
              <strong>Check-ins</strong>
              <p>
                {booking.arrivedAt ? `✓ Arrived ${fmtTime(booking.arrivedAt)}` : "Not arrived yet"}
              </p>
              {booking.startedAt && <p>✓ Started {fmtTime(booking.startedAt)}</p>}
              {booking.completedAt && <p>✓ Completed {fmtTime(booking.completedAt)}</p>}
              {active && !booking.completedAt && (
                <p className={ui.muted}>Must be closed by {fmtTime(booking.completionDeadline)}</p>
              )}
            </div>
            {detail.canMessage && myRole !== "admin" && (
              <div className={styles.contactBtns}>
                <Link href={`/messages/${booking.id}`} className={styles.linkBtn}>
                  💬 Message{" "}
                  {myRole === "worker" ? hirer.name.split(" ")[0] : worker.name.split(" ")[0]}
                </Link>
              </div>
            )}
            {(other?.phone || (!other && worker.phone)) && (
              <div className={styles.contactBtns}>
                <a
                  className={ui.btnOutline}
                  href={`tel:${other ? other.phone : worker.phone}`}
                  style={{ display: "grid", placeItems: "center", textDecoration: "none" }}
                >
                  📞 {other ? other.phone : worker.phone}
                </a>
              </div>
            )}
          </aside>
        </div>
      </div>

      {sosOpen && (
        <div className={styles.overlay} onClick={() => setSosOpen(false)}>
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <div className={styles.sosBig}>SOS</div>
            <h2>Do you need help?</h2>
            <p className={ui.muted}>
              We&apos;ll alert your trusted contact and our safety team, with your location if your
              browser allows it.
            </p>
            <button className={styles.sosConfirm} onClick={sendSos}>
              Send SOS alert
            </button>
            <a href="tel:119" className={styles.callPolice}>
              Call police (119)
            </a>
            <button className={styles.cancel} onClick={() => setSosOpen(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
