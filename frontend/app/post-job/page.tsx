"use client";
import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Navbar from "../../components/Navbar";
import { Avatar, Badges, TrustScore } from "../../components/ui";
import { CATEGORY_ICONS, CURRENCY, LOCATIONS } from "../../lib/brand";
import { api, type Category, type Worker } from "../../lib/api";
import { useUser } from "../../lib/useUser";
import ui from "../../components/layout.module.css";
import styles from "./postjob.module.css";

const DURATIONS = [
  ["one_day", "One day"],
  ["short_term", "Short-term (2-14 days)"],
  ["long_term", "Long-term contract"],
  ["recurring", "Recurring"],
] as const;

export default function PostJob() {
  const router = useRouter();
  const { user, ready } = useUser();
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [duration, setDuration] = useState<string>("one_day");
  const [payment, setPayment] = useState<"cash" | "bank">("cash");
  const [forSomeoneElse, setForSomeoneElse] = useState(false);
  const [form, setForm] = useState({
    title: "",
    description: "",
    startDate: "",
    location: LOCATIONS[0],
    address: "",
    budget: "",
    onsite: "",
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [posted, setPosted] = useState<{
    jobId: number;
    category: string;
    matches: Worker[];
  } | null>(null);

  useEffect(() => {
    async function loadCategories() {
      try {
        const data = await api<{ categories: Category[] }>("/categories");
        setCategories(data.categories);
        if (data.categories.length > 0) {
          setCategoryId(data.categories[0].id);
        }
      } catch (err) {
        setError((err as Error).message);
      }
    }

    loadCategories();
  }, []);

  useEffect(() => {
    if (ready && !user) {
      router.push("/login");
    }
  }, [ready, user, router]);

  function updateField(key: keyof typeof form, value: string) {
    setForm({ ...form, [key]: value });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const { job } = await api<{ job: { id: number; category: string } }>("/jobs", {
        method: "POST",
        body: {
          title: form.title,
          categoryId,
          description: form.description || undefined,
          location: form.location,
          address: form.address || undefined,
          startDate: form.startDate || undefined,
          durationType: duration,
          budget: form.budget ? Number(form.budget) : undefined,
          paymentMethod: payment,
          onsiteContact: forSomeoneElse && form.onsite ? form.onsite : undefined,
        },
      });
      const { matches } = await api<{ matches: Worker[] }>(`/jobs/${job.id}/matches`);
      setPosted({ jobId: job.id, category: job.category, matches: matches.slice(0, 3) });
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (posted) {
    return (
      <div className={ui.page}>
        <Navbar />
        <div className={ui.container}>
          <div className={`${ui.card} ${styles.success}`}>
            <div className={styles.successIcon}>✓</div>
            <h1>Your job is live</h1>
            <p className={ui.muted}>
              Here are the best {posted.category.toLowerCase()} matches for job #{posted.jobId}.
            </p>
          </div>
          <h2 className={styles.matchTitle}>Suggested matches</h2>
          <div className={styles.matches}>
            {posted.matches.map((w, i) => (
              <div key={w.id} className={ui.card}>
                {i === 0 && <span className={styles.bestMatch}>Best match</span>}
                <div className={styles.matchTop}>
                  <Avatar name={w.name} />
                  <div>
                    <strong>{w.name}</strong>
                    <p className={ui.muted}>
                      {w.trade} · {w.location}
                    </p>
                  </div>
                </div>
                <div className={styles.matchMeta}>
                  <Badges verification={w.verification} />
                  <TrustScore score={w.trustScore} />
                </div>
                {w.match && w.match.reasons.length > 0 && (
                  <p className={ui.muted}>Why: {w.match.reasons.join(" · ")}</p>
                )}
                <Link href={`/workers/${w.id}?jobId=${posted.jobId}`} className={styles.viewBtn}>
                  View &amp; book · {CURRENCY}
                  {w.hourlyRate?.toLocaleString()}/hr
                </Link>
              </div>
            ))}
          </div>
          <button className={`${ui.btnOutline} ${styles.again}`} onClick={() => setPosted(null)}>
            Post another job
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={ui.page}>
      <Navbar />
      <div className={ui.container}>
        <h1 className={styles.title}>Post a job</h1>
        <p className={ui.muted}>
          Describe the work and we&apos;ll match you with verified workers.
        </p>
        {ready && user && user.role !== "hirer" && (
          <div className={ui.error}>Only hirer accounts can post jobs.</div>
        )}
        {error && <div className={ui.error}>{error}</div>}
        <form className={ui.twoCol} onSubmit={handleSubmit}>
          <div>
            <div className={ui.card}>
              <h2>The job</h2>
              <div className={ui.field}>
                <label htmlFor="title">Job title</label>
                <input
                  id="title"
                  required
                  minLength={3}
                  className={ui.input}
                  placeholder="e.g. Rewire kitchen outlets"
                  value={form.title}
                  onChange={(event) => updateField("title", event.target.value)}
                />
              </div>
              <div className={ui.field}>
                <span className={ui.label}>Category</span>
                <div className={styles.catGrid}>
                  {categories.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={categoryId === c.id ? ui.radioActive : ui.radio}
                      onClick={() => setCategoryId(c.id)}
                    >
                      {CATEGORY_ICONS[c.name]} {c.name}
                    </button>
                  ))}
                </div>
              </div>
              <div className={ui.field}>
                <label htmlFor="desc">Description</label>
                <textarea
                  id="desc"
                  className={ui.input}
                  placeholder="What needs doing? Any tools or materials provided?"
                  value={form.description}
                  onChange={(event) => updateField("description", event.target.value)}
                />
              </div>
            </div>

            <div className={ui.card}>
              <h2>When &amp; where</h2>
              <div className={ui.field}>
                <span className={ui.label}>Duration</span>
                <div className={styles.durationGrid}>
                  {DURATIONS.map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      className={duration === value ? ui.radioActive : ui.radio}
                      onClick={() => setDuration(value)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className={styles.inline}>
                <div className={ui.field}>
                  <label htmlFor="date">Start date</label>
                  <input
                    id="date"
                    type="date"
                    className={ui.input}
                    value={form.startDate}
                    onChange={(event) => updateField("startDate", event.target.value)}
                  />
                </div>
                <div className={ui.field}>
                  <label htmlFor="loc">Location</label>
                  <select
                    id="loc"
                    className={ui.input}
                    value={form.location}
                    onChange={(event) => updateField("location", event.target.value)}
                  >
                    {LOCATIONS.map((l) => (
                      <option key={l}>{l}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className={ui.field}>
                <label htmlFor="addr">Address</label>
                <input
                  id="addr"
                  className={ui.input}
                  placeholder="Shared with the worker only after they accept"
                  value={form.address}
                  onChange={(event) => updateField("address", event.target.value)}
                />
              </div>
            </div>
          </div>

          <aside>
            <div className={ui.card}>
              <h2>Budget &amp; payment</h2>
              <div className={ui.field}>
                <label htmlFor="budget">Budget ({CURRENCY})</label>
                <input
                  id="budget"
                  type="number"
                  min={1}
                  className={ui.input}
                  placeholder="e.g. 15000"
                  value={form.budget}
                  onChange={(event) => updateField("budget", event.target.value)}
                />
              </div>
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
                      {p === "cash" ? "Cash" : "Bank transfer"}
                    </button>
                  ))}
                </div>
              </div>
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={forSomeoneElse}
                  onChange={(e) => setForSomeoneElse(e.target.checked)}
                />
                I&apos;m booking for someone else (e.g. a parent while I&apos;m abroad)
              </label>
              {forSomeoneElse && (
                <div className={ui.field}>
                  <label htmlFor="onsite">On-site contact</label>
                  <input
                    id="onsite"
                    className={ui.input}
                    placeholder="Name and phone of person at the address"
                    value={form.onsite}
                    onChange={(event) => updateField("onsite", event.target.value)}
                  />
                </div>
              )}
            </div>
            <div className={`${ui.card} ${styles.safetyBox}`}>
              <strong>🛡 Safety built in</strong>
              <p>
                Address hidden until you accept a worker · Both sides get an SOS button · Automatic
                check-in if the job isn&apos;t closed on time
              </p>
            </div>
            <div className={styles.submit}>
              <button
                type="submit"
                className={ui.btn}
                disabled={saving || user?.role !== "hirer" || !categoryId}
              >
                {saving ? "Posting..." : "Post job & find matches"}
              </button>
            </div>
          </aside>
        </form>
      </div>
    </div>
  );
}
