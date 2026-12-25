"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import CalendarHeader, { CalendarArrow } from "./calendar-header";
import { getCalendarDays, isValidMonth, monthLabel, shiftMonth, weekdays } from "./calendar-display";
import styles from "./calendar.module.css";

function CalendarView({ initialMonth }: { initialMonth: string }) {
  const [month, setMonth] = useState(initialMonth);
  const days = getCalendarDays(month);
  const previousMonth = shiftMonth(month, -1);
  const nextMonth = shiftMonth(month, 1);

  function showThisMonth() {
    const today = new Date();
    setMonth(`${String(today.getFullYear()).padStart(4, "0")}-${String(today.getMonth() + 1).padStart(2, "0")}`);
  }

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <CalendarHeader eyebrow="THE TRAINING CALENDAR" title={<>Your days.<br /><span>Your distance.</span></>} description="Your running journal, one day at a time. Open a date to revisit the runs you logged." footer="BROWSE BY DATE / REVISIT THE EFFORT" />
        <section className={styles.calendarSection} id="calendar-grid" aria-labelledby="calendar-heading">
          <div className={styles.sectionHeading}><div><p className={styles.sectionIndex}>01 / THE MONTH VIEW</p><h2 id="calendar-heading">{monthLabel(month)}</h2></div><p className={styles.sectionHint}>Pick a day.<br />See the runs behind it.</p></div>
          <div className={styles.calendarToolbar}>
            <div className={styles.monthField}><label htmlFor="calendar-month">JUMP TO MONTH</label><input id="calendar-month" type="month" min="0001-01" max="9999-12" value={month} onChange={event => setMonth(event.target.value)} /></div>
            <div className={styles.monthActions}><button type="button" className={styles.thisMonth} onClick={showThisMonth}>This month</button><div className={styles.monthArrows}><button type="button" aria-label="Previous month" disabled={!previousMonth} onClick={() => previousMonth && setMonth(previousMonth)}>←</button><button type="button" aria-label="Next month" disabled={!nextMonth} onClick={() => nextMonth && setMonth(nextMonth)}>→</button></div></div>
          </div>
          {days.length > 0 ? (
            <>
              <div className={styles.weekdays} aria-hidden="true">{weekdays.map(day => <span key={day}>{day}</span>)}</div>
              <div className={styles.grid}>
                {days.map((day, index) => {
                  if (day === null) return <span className={styles.blankDay} key={`blank-${index}`} aria-hidden="true" />;
                  const date = `${month}-${String(day).padStart(2, "0")}`;
                  return <Link key={date} href={`/calendar/${date}`} aria-label={`View training on ${date}`} prefetch={false} className={styles.dayCell} data-weekend={index % 7 >= 5}><span className={styles.dayNumber}>{String(day).padStart(2, "0")}</span><CalendarArrow /><span className={styles.viewDay}>View day</span></Link>;
                })}
              </div>
              <div className={styles.calendarCaption}><span>MONDAY — SUNDAY</span><p>Open any date to view its logged runs.</p></div>
            </>
          ) : (
            <div className={styles.emptyMonth}><span aria-hidden="true">↗</span><h3>A month of possibilities.</h3><p>Choose a month above to open your training calendar.</p><button type="button" onClick={showThisMonth}>Start with this month <CalendarArrow /></button></div>
          )}
        </section>
        <Link href="/" className={styles.journalStrip}><span className={styles.stripIcon} aria-hidden="true">+</span><div><h2>Keep the story going.</h2><p>Save a run to your training log. Revisit it here.</p></div><span className={styles.stripAction}>OPEN TRAINING LOG <CalendarArrow /></span></Link>
        <footer className={styles.pageFooter}><span>SURU / MOVE WITH INTENTION.</span><span>YOUR TRAINING, ON YOUR TERMS.</span></footer>
      </div>
    </main>
  );
}

function CalendarRoute() {
  const params = useSearchParams();
  const requestedMonth = params.get("month") ?? "";
  const initialMonth = isValidMonth(requestedMonth) ? requestedMonth : "";
  return <CalendarView key={initialMonth} initialMonth={initialMonth} />;
}

export default function CalendarPage() {
  return <Suspense fallback={<main className={styles.page}><div className={styles.shell}><p role="status" className={styles.loading}>Opening your calendar…</p></div></main>}><CalendarRoute /></Suspense>;
}
