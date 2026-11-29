"use client";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Navbar from "../../components/Navbar";
import { api, readFileAsDataUrl, type Category } from "../../lib/api";
import { useUser } from "../../lib/useUser";
import ui from "../../components/layout.module.css";
import styles from "../jobs/jobs.module.css";

const MAX_FILE_BYTES = 5 * 1024 * 1024;

type V = {
  id: number;
  type: "id" | "licence";
  status: string;
  document_ref: string;
  category: string | null;
};

const STATUS_CLASS: Record<string, string> = {
  pending: "requested",
  approved: "paid",
  rejected: "declined",
};

export default function Verify() {
  const router = useRouter();
  const { user, ready } = useUser();
  const [items, setItems] = useState<V[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [type, setType] = useState<"id" | "licence">("id");
  const [categoryId, setCategoryId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  async function load() {
    try {
      const data = await api<{ verifications: V[] }>("/verifications/me");
      setItems(data.verifications);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function loadLicensedTrades(myCategoryId: number | null | undefined) {
    try {
      const data = await api<{ categories: Category[] }>("/categories");
      const licensedTrades = data.categories.filter((category) => category.needsLicence);
      setCategories(licensedTrades);

      const myTrade = licensedTrades.find((category) => category.id === myCategoryId);
      if (myTrade) {
        setCategoryId(String(myTrade.id));
      } else if (licensedTrades.length > 0) {
        setCategoryId(String(licensedTrades[0].id));
      }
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
    loadLicensedTrades(user.categoryId);
  }, [ready, user, router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!file) {
      setError("Choose a photo or scan of the document.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError("The file is too large. The limit is 5 MB.");
      return;
    }
    setError("");
    setDone("");
    try {
      const fileData = await readFileAsDataUrl(file);
      await api("/verifications", {
        method: "POST",
        body: {
          type,
          documentRef: file.name,
          fileData: fileData,
          ...(type === "licence" ? { categoryId: Number(categoryId) } : {}),
        },
      });
      setDone("Submitted. An admin will review it shortly.");
      setFile(null);
      (e.target as HTMLFormElement).reset();
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const hasId = items.some((v) => v.type === "id" && v.status !== "rejected");

  return (
    <div className={ui.page}>
      <Navbar />
      <div className={ui.container}>
        <h1 className={styles.title}>Verification</h1>
        <div className={ui.twoCol}>
          <div className={ui.card}>
            <h2>Your documents</h2>
            {items.length === 0 && (
              <p className={ui.empty}>Nothing submitted yet. Start with your ID.</p>
            )}
            {items.map((v) => (
              <div key={v.id} className={styles.item}>
                <div>
                  <strong>
                    {v.type === "id" ? "Identity document" : `Licence – ${v.category}`}
                  </strong>
                  <p className={ui.muted}>{v.document_ref}</p>
                </div>
                <span className={`${styles.status} ${styles[STATUS_CLASS[v.status]]}`}>
                  {v.status}
                </span>
              </div>
            ))}
          </div>
          <form className={ui.card} onSubmit={submit}>
            <h2>Submit a document</h2>
            {error && <div className={ui.error}>{error}</div>}
            {done && <div className={ui.success}>{done}</div>}
            <div className={ui.field}>
              <span className={ui.label}>Type</span>
              <div className={ui.radioGroup}>
                <button
                  type="button"
                  className={type === "id" ? ui.radioActive : ui.radio}
                  onClick={() => setType("id")}
                >
                  ID (licence, passport, national ID)
                </button>
                {user?.role === "worker" && (
                  <button
                    type="button"
                    className={type === "licence" ? ui.radioActive : ui.radio}
                    onClick={() => setType("licence")}
                  >
                    Trade licence / certificate
                  </button>
                )}
              </div>
            </div>
            {type === "licence" && (
              <div className={ui.field}>
                <label htmlFor="cat">Trade</label>
                <select
                  id="cat"
                  className={ui.input}
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className={ui.field}>
              <label htmlFor="doc">Photo or scan (JPG, PNG or PDF, up to 5 MB)</label>
              <input
                id="doc"
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                className={ui.input}
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                style={{ paddingTop: 9 }}
              />
            </div>
            <button className={ui.btn} type="submit">
              Submit for review
            </button>
            {hasId && (
              <button
                type="button"
                className={ui.btnOutline}
                style={{ marginTop: 10 }}
                onClick={() => router.push(user?.role === "worker" ? "/jobs" : "/")}
              >
                Continue
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
