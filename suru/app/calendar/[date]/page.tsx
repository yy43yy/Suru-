import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { isValidDate } from "@/app/lib/date-validation";
import CalendarHeader from "../calendar-header";
import { dayParts, shiftDay } from "../calendar-display";
import styles from "../calendar.module.css";
import DayTrainings from "./day-trainings";

type DayPageProps = { params: Promise<{ date: string }> };

async function DayContent({ params }: DayPageProps) {
  const { date } = await params;
  if (!isValidDate(date)) notFound();
  const parts = dayParts(date);
  const previous = shiftDay(date, -1);
  const next = shiftDay(date, 1);
  const calendarUrl = `/calendar?month=${date.slice(0, 7)}`;

  return (
    <>
      <nav className={styles.breadcrumb} aria-label="Calendar navigation"><Link href={calendarUrl}><span aria-hidden="true">←</span> Back to calendar</Link><span>CALENDAR / {parts.year} / YOUR TRAINING DAY</span></nav>
      <CalendarHeader eyebrow="THE DAILY RUNNING JOURNAL" title={<>{parts.weekday},<br /><span>{parts.day} {parts.month}.</span></>} description="The distance, the time, the effort. Here’s what you logged for this day." footer={`YOUR TRAINING DAY / ${date}`} stamp={{ day: parts.day, month: parts.shortMonth, weekday: parts.weekday }} />
      <nav className={styles.dayNavigation} aria-label="Browse training days">
        {previous ? <Link href={`/calendar/${previous}`} prefetch={false} aria-label={`Previous day: ${previous}`}><span aria-hidden="true">←</span> Previous day</Link> : <span className={styles.disabledDay}>← Previous day</span>}
        <span className={styles.selectedDay}>{date}</span>
        {next ? <Link href={`/calendar/${next}`} prefetch={false} aria-label={`Next day: ${next}`}>Next day <span aria-hidden="true">→</span></Link> : <span className={styles.disabledDay}>Next day →</span>}
      </nav>
      <DayTrainings key={date} date={date} />
      <div className={styles.bottomLinks}><Link href={calendarUrl}>← Back to {parts.month} {parts.year}</Link><Link href="/">Open training log ↗</Link></div>
    </>
  );
}

export default function TrainingDayPage({ params }: DayPageProps) {
  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <Suspense fallback={<p role="status" className={styles.loading}>Opening your training day…</p>}><DayContent params={params} /></Suspense>
        <footer className={styles.pageFooter}><span>SURU / MOVE WITH INTENTION.</span><span>ONE DAY. EVERY EFFORT.</span></footer>
      </div>
    </main>
  );
}
