"use client";
import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Navbar from "../components/Navbar";
import { Avatar, Badges, Stars, TrustScore } from "../components/ui";
import { CATEGORY_ICONS, CURRENCY, LOCATIONS } from "../lib/brand";
import { api, type Category, type Worker } from "../lib/api";
import { useUser } from "../lib/useUser";
import styles from "./home.module.css";

export default function Home() {
  const router = useRouter();
  const { user, ready } = useUser();
  const [categories, setCategories] = useState<Category[]>([]);
  const [results, setResults] = useState<Worker[]>([]);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [location, setLocation] = useState("");
  const [category, setCategory] = useState<Category | null>(null);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const isWorker = user !== null && user.role === "worker";

  useEffect(() => {
    if (ready && isWorker) {
      router.replace("/jobs");
    }
  }, [ready, isWorker, router]);

  useEffect(() => {
    async function loadCategories() {
      try {
        const data = await api<{ categories: Category[] }>("/categories");
        setCategories(data.categories);
      } catch (err) {
        setError((err as Error).message);
      }
    }

    loadCategories();
  }, []);

  useEffect(() => {
    async function loadWorkers() {
      const params = new URLSearchParams();
      if (search) params.set("q", search);
      if (location) params.set("location", location);
      if (category) params.set("categoryId", String(category.id));
      if (verifiedOnly) params.set("licensed", "1");

      setLoading(true);
      try {
        const data = await api<{ workers: Worker[] }>(`/workers?${params}`);
        setResults(data.workers);
        setError("");
      } catch (err) {
        setError((err as Error).message);
      }
      setLoading(false);
    }

    loadWorkers();
  }, [search, location, category, verifiedOnly]);

  function onSearch(e: FormEvent) {
    e.preventDefault();
    setSearch(query.trim());
  }

  if (!ready || isWorker) {
    return (
      <div className={styles.page}>
        <Navbar />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <Navbar />

      <section className={styles.hero}>
        <div className={styles.heroInner}>
          <h1>Hire trusted local help, by the hour, day or contract.</h1>
          <p>Verified workers, pay when the job is done, and safety check-ins on every booking.</p>
          <form className={styles.search} onSubmit={onSearch}>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="What do you need done? e.g. fix a leak"
              className={styles.searchInput}
            />
            <select
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className={styles.searchSelect}
            >
              <option value="">All locations</option>
              {LOCATIONS.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
            <button type="submit" className={styles.searchBtn}>
              Search
            </button>
          </form>
        </div>
      </section>

      <main className={styles.main}>
        <h2 className={styles.sectionTitle}>Browse by category</h2>
        <div className={styles.categories}>
          {categories.map((c) => (
            <button
              key={c.id}
              className={category?.id === c.id ? styles.categoryActive : styles.category}
              onClick={() => setCategory(category?.id === c.id ? null : c)}
            >
              <span className={styles.categoryIcon}>{CATEGORY_ICONS[c.name]}</span>
              {c.name}
            </button>
          ))}
        </div>

        <div className={styles.resultsHeader}>
          <h2 className={styles.sectionTitle}>
            {results.length} worker{results.length === 1 ? "" : "s"} available
            {category ? ` in ${category.name}` : ""}
          </h2>
          <label className={styles.toggle}>
            <input
              type="checkbox"
              checked={verifiedOnly}
              onChange={(e) => setVerifiedOnly(e.target.checked)}
            />
            Licensed trades only
          </label>
        </div>

        {error && <p className={styles.error}>{error}</p>}
        <div className={styles.grid}>
          {results.map((w) => (
            <Link key={w.id} href={`/workers/${w.id}`} className={styles.card}>
              <div className={styles.cardTop}>
                <Avatar name={w.name} />
                <div className={styles.cardInfo}>
                  <h3>{w.name}</h3>
                  <p>{w.trade || w.category}</p>
                  <p className={styles.muted}>{w.location}</p>
                </div>
                <TrustScore score={w.trustScore} />
              </div>
              <Badges verification={w.verification} />
              <div className={styles.cardBottom}>
                <span>
                  <Stars rating={w.rating} />{" "}
                  <span className={styles.muted}>({w.jobsDone} jobs)</span>
                </span>
                <span className={styles.rate}>
                  {CURRENCY}
                  {w.hourlyRate ? w.hourlyRate.toLocaleString() : "–"}/hr
                </span>
              </div>
            </Link>
          ))}
          {!loading && !error && results.length === 0 && (
            <p className={styles.empty}>No workers match. Try another category or location.</p>
          )}
        </div>

        <section className={styles.safety}>
          <div>
            <span className={styles.safetyIcon}>🪪</span>
            <h3>Verified profiles</h3>
            <p>
              ID checks for everyone, plus licence checks for electricians, plumbers and other
              regulated trades.
            </p>
          </div>
          <div>
            <span className={styles.safetyIcon}>💵</span>
            <h3>Pay on completion</h3>
            <p>Pay by cash or bank transfer only after you confirm the job is done.</p>
          </div>
          <div>
            <span className={styles.safetyIcon}>🆘</span>
            <h3>SOS &amp; check-ins</h3>
            <p>
              In-app SOS for both sides. If a job isn&apos;t closed on time, we alert a trusted
              contact.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
