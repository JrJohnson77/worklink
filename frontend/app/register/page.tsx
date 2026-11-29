"use client";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { APP_NAME } from "../../lib/brand";
import { api, saveSession, type Category, type User } from "../../lib/api";
import base from "../login/login.module.css";
import styles from "./register.module.css";

type Role = "hirer" | "worker";

export default function Register() {
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [role, setRole] = useState<Role>("hirer");
  const [accountType, setAccountType] = useState("individual");
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    password: "",
    businessName: "",
    categoryId: "",
    hourlyRate: "",
    location: "",
    trustedContact: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function loadCategories() {
      try {
        const data = await api<{ categories: Category[] }>("/categories");
        setCategories(data.categories);
        if (data.categories.length > 0) {
          const firstId = String(data.categories[0].id);
          setForm((current) => ({ ...current, categoryId: current.categoryId || firstId }));
        }
      } catch (err) {
        setError((err as Error).message);
      }
    }

    loadCategories();
  }, []);

  function updateField(key: keyof typeof form, value: string) {
    setForm({ ...form, [key]: value });
  }
  const trade = categories.find((c) => String(c.id) === form.categoryId);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const body: Record<string, unknown> = {
        name: `${form.firstName} ${form.lastName}`.trim(),
        email: form.email,
        phone: form.phone || undefined,
        password: form.password,
        role,
        trustedContact: form.trustedContact || undefined,
        location: form.location || undefined,
      };
      if (role === "hirer") {
        body.accountType = accountType;
        if (accountType === "business") body.businessName = form.businessName || undefined;
      } else {
        body.categoryId = Number(form.categoryId);
        body.hourlyRate = form.hourlyRate ? Number(form.hourlyRate) : undefined;
      }
      const { token, user } = await api<{ token: string; user: User }>("/auth/register", {
        method: "POST",
        body,
      });
      saveSession(token, user);
      router.push("/verify");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={base.page}>
      <form className={`${base.form} ${styles.wide}`} onSubmit={handleSubmit}>
        <div className={base.formHeader}>
          <div className={base.brand}>
            <span className={base.brandMark}>W</span>
            {APP_NAME}
          </div>
          <h1>Create your Account</h1>
          <p className={base.subtitle}>Every account is ID-verified before the first job.</p>
        </div>

        {error && <div className={base.error}>{error}</div>}

        <div className={styles.roleToggle}>
          <button
            type="button"
            className={role === "hirer" ? styles.roleActive : styles.role}
            onClick={() => setRole("hirer")}
          >
            <strong>I want to hire</strong>
            <span>Find help for a day or a contract</span>
          </button>
          <button
            type="button"
            className={role === "worker" ? styles.roleActive : styles.role}
            onClick={() => setRole("worker")}
          >
            <strong>I want to work</strong>
            <span>Offer my skills and get booked</span>
          </button>
        </div>

        <div className={styles.grid}>
          <div className={styles.field}>
            <label htmlFor="first">First name</label>
            <input
              id="first"
              required
              className={styles.input}
              value={form.firstName}
              onChange={(event) => updateField("firstName", event.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="last">Last name</label>
            <input
              id="last"
              required
              className={styles.input}
              value={form.lastName}
              onChange={(event) => updateField("lastName", event.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              required
              className={styles.input}
              value={form.email}
              onChange={(event) => updateField("email", event.target.value)}
              autoComplete="email"
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="phone">Phone</label>
            <input
              id="phone"
              type="tel"
              placeholder="+1 876 ..."
              className={styles.input}
              value={form.phone}
              onChange={(event) => updateField("phone", event.target.value)}
            />
          </div>
          <div className={`${styles.field} ${styles.full}`}>
            <label htmlFor="password">Password (at least 8 characters)</label>
            <input
              id="password"
              type="password"
              required
              minLength={8}
              className={styles.input}
              value={form.password}
              onChange={(event) => updateField("password", event.target.value)}
              autoComplete="new-password"
            />
          </div>

          {role === "hirer" ? (
            <div className={`${styles.field} ${styles.full}`}>
              <label>Hiring as</label>
              <div className={styles.pills}>
                {[
                  ["individual", "Individual"],
                  ["business", "Business"],
                  ["abroad", "Family member abroad"],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={accountType === value ? styles.pillActive : styles.pill}
                    onClick={() => setAccountType(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {accountType === "business" && (
                <input
                  placeholder="Business name"
                  className={`${styles.input} ${styles.mt}`}
                  value={form.businessName}
                  onChange={(event) => updateField("businessName", event.target.value)}
                />
              )}
            </div>
          ) : (
            <>
              <div className={`${styles.field} ${styles.full}`}>
                <label htmlFor="trade">Main trade</label>
                <select
                  id="trade"
                  className={styles.input}
                  value={form.categoryId}
                  onChange={(event) => updateField("categoryId", event.target.value)}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {trade?.needsLicence && (
                  <p className={styles.notice}>
                    ★ {trade.name} is a regulated trade. You&apos;ll upload a licence or certificate
                    for the credential check after ID verification.
                  </p>
                )}
              </div>
              <div className={styles.field}>
                <label htmlFor="rate">Hourly rate (J$)</label>
                <input
                  id="rate"
                  type="number"
                  min={1}
                  className={styles.input}
                  value={form.hourlyRate}
                  onChange={(event) => updateField("hourlyRate", event.target.value)}
                />
              </div>
            </>
          )}

          <div className={role === "worker" ? styles.field : `${styles.field} ${styles.full}`}>
            <label htmlFor="location">Location</label>
            <input
              id="location"
              placeholder="e.g. Kingston"
              className={styles.input}
              value={form.location}
              onChange={(event) => updateField("location", event.target.value)}
            />
          </div>

          <div className={`${styles.field} ${styles.full}`}>
            <label htmlFor="contact">Trusted contact (for safety check-ins)</label>
            <input
              id="contact"
              placeholder="Name and phone number"
              className={styles.input}
              value={form.trustedContact}
              onChange={(event) => updateField("trustedContact", event.target.value)}
            />
          </div>
        </div>

        <label className={styles.terms}>
          <input type="checkbox" required /> I agree to the Terms and the Safety Policy
        </label>

        <div className={base.btnContainer}>
          <button type="submit" className={base.btn} disabled={loading}>
            {loading ? "Creating account..." : "Continue to ID verification"}
          </button>
        </div>
        <p className={styles.footer}>
          Already have an account?{" "}
          <Link href="/login" className={base.link}>
            Sign in
          </Link>
        </p>
      </form>
    </div>
  );
}
