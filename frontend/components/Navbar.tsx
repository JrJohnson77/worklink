"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { APP_NAME } from "../lib/brand";
import { clearSession } from "../lib/api";
import { useUser } from "../lib/useUser";
import styles from "./Navbar.module.css";

export default function Navbar() {
  const { user, ready } = useUser();
  const router = useRouter();

  function signOut() {
    clearSession();
    router.push("/login");
  }

  const isWorker = user !== null && user.role === "worker";
  const homeLink = isWorker ? "/jobs" : "/";

  return (
    <header className={styles.nav}>
      <div className={styles.inner}>
        <Link href={homeLink} className={styles.logo}>
          <span className={styles.logoMark}>W</span>
          {APP_NAME}
        </Link>
        <nav className={styles.links}>
          {!isWorker && <Link href="/">Find workers</Link>}
          {(!user || user.role === "hirer") && <Link href="/post-job">Post a job</Link>}
          {user && user.role !== "admin" && <Link href="/jobs">My jobs</Link>}
          {user && user.role !== "admin" && <Link href="/messages">Messages</Link>}
          {user && <Link href="/verify">Verification</Link>}
          {user?.role === "admin" && <Link href="/admin">Admin</Link>}
        </nav>
        <div className={styles.actions}>
          {ready && user ? (
            <>
              <span className={styles.userName}>
                {user.name.split(" ")[0]} · {user.role}
              </span>
              <button onClick={signOut} className={styles.signIn}>
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className={styles.signIn}>
                Sign in
              </Link>
              <Link href="/register" className={styles.join}>
                Join
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
