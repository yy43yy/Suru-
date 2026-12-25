import type { ReactNode } from "react";
import styles from "./calendar.module.css";

export function CalendarArrow({ back = false }: { back?: boolean }) {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d={back ? "M19 12H5m6-6-6 6 6 6" : "M6 18 18 6M6 6h12v12"} /></svg>;
}

export default function CalendarHeader({ eyebrow, title, description, footer, stamp }: {
  eyebrow: string;
  title: ReactNode;
  description: string;
  footer: string;
  stamp?: { day: string; month: string; weekday: string };
}) {
  return (
    <header className={styles.hero}>
      <div className={styles.heroTop}><span><i aria-hidden="true" /> SURU TRAINING CLUB</span><span>YOUR PERSONAL RUNNING JOURNAL</span></div>
      <div className={styles.heroContent}>
        <div className={styles.heroCopy}><p className={styles.eyebrow}>{eyebrow}</p><h1>{title}</h1><p className={styles.heroDescription}>{description}</p></div>
        <div className={styles.heroArtwork} aria-hidden="true">
          <svg viewBox="0 0 270 240" fill="none"><g stroke="currentColor" strokeWidth="1">{[0, 1, 2, 3].map(lane => <rect key={lane} x={24 + lane * 12} y={15 + lane * 12} width={222 - lane * 24} height={210 - lane * 24} rx={105 - lane * 12} transform="rotate(-22 135 120)" />)}<circle cx="245" cy="141" r="6" fill="#d9f56c" stroke="#d9f56c" /></g></svg>
          {stamp ? <div className={styles.dateStamp}><span>{stamp.month}</span><strong>{stamp.day}</strong><span>{stamp.weekday}</span></div> : <strong className={styles.journalStamp}>DAY<br /><span>BY DAY.</span></strong>}
        </div>
      </div>
      <div className={styles.heroBottom}><span>{footer}</span><span>EVERY EFFORT HAS ITS PLACE.</span></div>
    </header>
  );
}
