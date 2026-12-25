"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import styles from "./workouts.module.css";
import { workoutTypes, formatSavedDate } from "./workout-display";

type WorkoutSummary = {
  id: string;
  name: string;
  workoutType: string;
  stepCount: number;
  createdAt: string;
};


function Arrow({ diagonal = false }: { diagonal?: boolean }) {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d={diagonal ? "M6 18 18 6M6 6h12v12" : "M4 12h15m-6-6 6 6-6 6"} /></svg>;
}

// Decorative running-track artwork, not a representation of workout data.
function TrackArtwork() {
  return (
    <svg className={styles.track} viewBox="0 0 430 390" fill="none" aria-hidden="true">
      <g transform="rotate(-28 215 195)" stroke="currentColor" strokeWidth="1.2">
        {[0, 1, 2, 3, 4].map(lane => <rect key={lane} x={61 + lane * 18} y={24 + lane * 18} width={308 - lane * 36} height={342 - lane * 36} rx={154 - lane * 18} />)}
        <path d="M61 195h72M61 201h72M297 195h72" />
        <path d="M97 188v19m10-19v19m10-19v19m10-19v19" strokeDasharray="2 3" />
        <circle cx="341" cy="232" r="10" fill="#d9f56c" stroke="#d9f56c" />
        <circle cx="341" cy="232" r="17" stroke="#d9f56c" opacity=".4" />
      </g>
    </svg>
  );
}

function WorkoutMark({ type }: { type: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      {type === "intervals" ? (
        <><path d="M9 34V20h6v14m6 0V11h6v23m6 0V20h6v14" /><path d="M7 39h34" /></>
      ) : type === "tempo" ? (
        <><path d="m8 32 9-16h7l-9 16zm16 0 9-16h7l-9 16z" /><path d="M9 38h30" /></>
      ) : type === "long_run" ? (
        <><rect x="8" y="8" width="32" height="32" rx="16" /><path d="M24 14a10 10 0 0 1 0 20m0-14a4 4 0 0 1 0 8" /></>
      ) : type === "recovery" ? (
        <><path d="M35 18a13 13 0 1 0 1 11M35 10v9h-9" /><path d="M24 17v8l5 3" /></>
      ) : (
        <><path d="M7 28c5 0 5-9 11-9s6 9 12 9 6-9 11-9M7 36c5 0 5-9 11-9s6 9 12 9 6-9 11-9" /></>
      )}
    </svg>
  );
}


export default function WorkoutsPage() {
  const [workouts, setWorkouts] = useState<WorkoutSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [activeType, setActiveType] = useState("all");
  const [sort, setSort] = useState("newest");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function loadWorkouts() {
      setIsLoading(true);
      setError("");
      try {
        const response = await fetch("/api/workouts", { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data?.error || "Unable to load workouts.");
        if (!Array.isArray(data?.workouts)) throw new Error("Unable to read your workout library.");
        if (!controller.signal.aborted) setWorkouts(data.workouts);
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load workouts.");
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }
    loadWorkouts();
    return () => controller.abort();
  }, [reload]);

  const visibleWorkouts = workouts.filter(workout => {
    const label = workoutTypes.find(type => type.value === workout.workoutType)?.label ?? workout.workoutType;
    return (activeType === "all" || workout.workoutType === activeType) &&
      `${workout.name} ${label}`.toLowerCase().includes(query.trim().toLowerCase());
  }).sort((a, b) => sort === "name"
    ? a.name.localeCompare(b.name) || a.id.localeCompare(b.id)
    : (new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) || b.id.localeCompare(a.id));

  function clearFilters() {
    setQuery("");
    setActiveType("all");
  }

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.hero}>
          <div className={styles.heroTop}>
            <span><span className={styles.liveDot} /> SURU TRAINING CLUB</span>
            <span className={styles.heroEdition}>YOUR PERSONAL WORKOUT LIBRARY</span>
          </div>
          <div className={styles.heroContent}>
            <div className={styles.heroCopy}>
              <p className={styles.eyebrow}>THE WORKOUT COLLECTION</p>
              <h1>Your run.<br />Your <span>rhythm.</span></h1>
              <p className={styles.heroDescription}>From an easy reset to your next big effort.<br className={styles.desktopBreak} /> Build the sessions you want to come back to.</p>
              <Link href="/workouts/new" className={styles.createButton}>Create a workout <span><Arrow diagonal /></span></Link>
            </div>
            <div className={styles.heroArt}>
              <TrackArtwork />
              <div className={styles.artCaption}><span>ONE STEP AT A TIME.</span><span>MAKE IT YOURS. ↗</span></div>
            </div>
          </div>
          <div className={styles.heroBottom}>
            <span>BUILT BY YOU. READY WHEN YOU ARE.</span>
            <span>{isLoading ? "LOADING COLLECTION…" : error ? "COLLECTION UNAVAILABLE" : `${String(workouts.length).padStart(2, "0")} SAVED ${workouts.length === 1 ? "WORKOUT" : "WORKOUTS"}`}</span>
          </div>
        </header>

        <section className={styles.library} aria-labelledby="library-heading" aria-busy={isLoading}>
          <div className={styles.libraryHeading}>
            <div><p className={styles.sectionIndex}>01 / YOUR SESSIONS</p><h2 id="library-heading">The collection<span>.</span></h2></div>
            <p className={styles.libraryDescription}>Good sessions are worth keeping.<br />Find one. Make it part of your day.</p>
          </div>

          <div className={styles.tools}>
            <div className={styles.search}>
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" /></svg>
              <label className={styles.srOnly} htmlFor="workout-search">Search workouts</label>
              <input id="workout-search" type="search" placeholder="Find your next session…" value={query} onChange={event => setQuery(event.target.value)} disabled={isLoading || Boolean(error)} />
            </div>
            <div className={styles.sort}>
              <label htmlFor="workout-sort">SORT BY</label>
              <select id="workout-sort" value={sort} onChange={event => setSort(event.target.value)} disabled={isLoading || Boolean(error)}><option value="newest">Newest first</option><option value="name">Name A–Z</option></select>
            </div>
          </div>

          <div className={styles.filters} role="group" aria-label="Filter by workout type">
            {[{ value: "all", label: "All sessions" }, ...workoutTypes].map(type => {
              const count = type.value === "all" ? workouts.length : workouts.filter(workout => workout.workoutType === type.value).length;
              return <button key={type.value} type="button" data-type={type.value} aria-pressed={activeType === type.value} onClick={() => setActiveType(type.value)} disabled={isLoading || Boolean(error)}>{type.label}<span>{isLoading || error ? "—" : count}</span></button>;
            })}
          </div>

          {isLoading ? (
            <div className={styles.loading} role="status"><span className={styles.loader} />Getting your sessions ready…</div>
          ) : error ? (
            <div className={styles.emptyState}><span className={styles.stateNumber}>!</span><h3>Couldn’t open the collection.</h3><p role="alert">{error}</p><button className={styles.textButton} type="button" onClick={() => setReload(value => value + 1)}>Try again <Arrow /></button></div>
          ) : workouts.length === 0 ? (
            <div className={styles.emptyState}><span className={styles.stateNumber}>01</span><h3>Every collection starts with one.</h3><p>Give your next run a little structure.<br />Create your first workout and keep it here for another day.</p><Link className={styles.textButton} href="/workouts/new">Build your first workout <Arrow diagonal /></Link></div>
          ) : visibleWorkouts.length === 0 ? (
            <div className={styles.emptyState}><span className={styles.stateNumber}>∅</span><h3>No sessions in this lane.</h3><p>Try another name or workout type.</p><button className={styles.textButton} type="button" onClick={clearFilters}>Clear filters <Arrow /></button></div>
          ) : (
            <>
              <div className={styles.listHeader} aria-hidden="true"><span>WORKOUT / TYPE</span><span>STRUCTURE</span><span>ADDED TO LIBRARY</span><span /></div>
              <ul className={styles.workoutList}>
                {visibleWorkouts.map(workout => {
                  const type = workoutTypes.find(type => type.value === workout.workoutType);
                  return (
                    <li key={workout.id}>
                      <Link href={`/workouts/${workout.id}`} className={styles.workoutRow} data-type={workout.workoutType}>
                        <div className={styles.workoutIdentity}>
                          <span className={styles.workoutMark}><WorkoutMark type={workout.workoutType} /><span>{type?.code ?? "WK"}</span></span>
                          <div className={styles.workoutName}><span className={styles.typeLabel}>{type?.label ?? workout.workoutType.replaceAll("_", " ")}</span><h3>{workout.name}</h3><p>{type?.description ?? "Your custom session"}</p></div>
                        </div>
                        <div className={styles.stepCount}><strong>{String(workout.stepCount).padStart(2, "0")}</strong><span>{workout.stepCount === 1 ? "step" : "steps"}</span></div>
                        <span className={styles.savedDate}>{formatSavedDate(workout.createdAt)}</span>
                        <span className={styles.openWorkout}><Arrow diagonal /><span className={styles.srOnly}>View workout</span></span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {!isLoading && !error && workouts.length > 0 && <div className={styles.resultsFooter}><p aria-live="polite" role="status">Showing {visibleWorkouts.length} of {workouts.length} saved {workouts.length === 1 ? "workout" : "workouts"}</p><button type="button" className={styles.resetButton} onClick={clearFilters} disabled={activeType === "all" && query === ""}>Reset filters</button></div>}
        </section>

        <Link href="/workouts/new" className={styles.buildStrip}><span className={styles.buildPlus} aria-hidden="true">+</span><div><h2>A new idea for your next run?</h2><p>Turn it into a workout. Keep it in your collection.</p></div><span className={styles.buildAction}>MAKE A SESSION <Arrow diagonal /></span></Link>
        <footer className={styles.pageFooter}><span>SURU / MOVE WITH INTENTION.</span><span>YOUR TRAINING, ON YOUR TERMS.</span></footer>
      </div>
    </main>
  );
}
