import styles from "./ui.module.css";

export function Avatar({ name, size = 48 }: { name: string; size?: number }) {
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");
  return (
    <div className={styles.avatar} style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {initials}
    </div>
  );
}

export function Badges({ verification }: { verification: { id: boolean; licensed: boolean } }) {
  return (
    <div className={styles.badges}>
      {verification.id && <span className={styles.badgeId}>✓ ID verified</span>}
      {verification.licensed && <span className={styles.badgeLicensed}>★ Licensed</span>}
    </div>
  );
}

export function TrustScore({ score }: { score: number }) {
  let level = styles.trustLow;
  if (score >= 90) {
    level = styles.trustHigh;
  } else if (score >= 75) {
    level = styles.trustMid;
  }
  return <span className={`${styles.trust} ${level}`}>Trust {score}</span>;
}

export function Stars({ rating }: { rating: number | null }) {
  return <span className={styles.stars}>{rating == null ? "New" : `★ ${rating.toFixed(1)}`}</span>;
}
