"use client";

import { useEffect,useState } from "react";


type Checkin = {
    date: string;
    sleepHours: number | null;
    energy: string;
    fatigue: string;
    soreness: string;
  };

export default function CheckinPage() {

    const [message, setMessage] = useState("");
    const [isSaving, setIsSaving] = useState(false);
    const [date, setDate] = useState("");

    const [existingCheckin, setExistingCheckin] = useState<Checkin | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [loadError, setLoadError] = useState("");

    async function saveCheckin(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if(isSaving) return;

        const formData = new FormData(event.currentTarget);
        const sleepValues = String(formData.get("sleepHours") ?? "").trim();
    
        setIsSaving(true);
        setMessage("");

        try{
            const response = await fetch("/api/checkins", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    date: formData.get("date"),
                    sleepHours: sleepValues === "" ? null : Number(sleepValues),
                    energy: formData.get("energy"),
                    fatigue: formData.get("fatigue"),
                    soreness: formData.get("soreness"),
                }),
        })

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error ?? "Unable to save the check-in.");
          }
          setExistingCheckin(data.checkin);
          setMessage("Check-in saved.");
        }catch(error) {
            setMessage(
                error instanceof Error
                  ? error.message
                  : "Unable to save the check-in."
            );
        }finally{
            setIsSaving(false);
        }
    }



    useEffect(() => {
        if(!date) return;

        let actice = true;

        async function loadCheckin() {
            setIsLoading(true);
            setLoadError("");
            setExistingCheckin(null);

            try{
                const response = await fetch(`/api/checkins?date=${date}`);
                const data = await response.json();

                if(!response.ok){
                    throw new Error(data.error ?? "Unable to load the daily check-in.");
                }

                if(actice){
                    setExistingCheckin(data.checkin);
                }
            }catch(error){
                if(actice){
                    setLoadError(
                        error instanceof Error
                          ? error.message
                          : "Unable to load the daily check-in."
                    );
                }
            }finally{
                if(actice){
                    setIsLoading(false);
                }
            }
        }

        loadCheckin();

        return () => {
            actice =false;
        }
},[date])


    return (
      <main>
        <h1>Daily check-in</h1>
        <p>How are you feeling today?</p>

        <form onSubmit={saveCheckin}>
            <p>
            <label htmlFor="date">Date</label>
            <input
  id="date"
  name="date"
  type="date"
  value={date}
  onChange={(event) => setDate(event.target.value)}
  required
/>
            </p>

            <p>
                <label htmlFor="sleepHours">Hours of sleep</label>
                <input
                    id="sleepHours"
                    name="sleepHours"
                    type="number"
                    min="0"
                    max="24"
                    step="0.1"
                />
            </p>

            <p>
                <label htmlFor="energy">Energy</label>
                <select id="energy" name="energy" defaultValue="" required>
                    <option value="" disabled>Choose your energy level</option>
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                </select>
            </p>

            <p>
                <label htmlFor="fatigue">Fatigue</label>
                <select id="fatigue" name="fatigue" defaultValue="" required>
                    <option value="" disabled>Choose your fatigue level</option>
                    <option value="low">Low</option>
                    <option value="moderate">Moderate</option>
                    <option value="high">High</option>
                </select>
            </p>

            <p>
                <label htmlFor="soreness">Soreness</label>
                <select id="soreness" name="soreness" defaultValue="" required>
                    <option value="" disabled>Choose your soreness level</option>
                    <option value="none">None</option>
                    <option value="mild">Mild</option>
                    <option value="significant">Significant</option>
                    <option value="pain">Pain</option>
                </select>
            </p>

            <button type="submit" disabled={isSaving}>
                {isSaving ? "Saving..." : "Save check-in"}
            </button>
            <p role="status">{message}</p>
        </form>

        {date && (
            <section>
                <h2>Saved check-in</h2>

                {isLoading ? (
                <p>Loading...</p>
                ) : loadError ? (
                <p role="alert">{loadError}</p>
                ) : existingCheckin ? (
                <dl>
                    <dt>Sleep</dt>
                    <dd>
                    {existingCheckin.sleepHours === null
                        ? "Not recorded"
                        : `${existingCheckin.sleepHours} hours`}
                    </dd>

                    <dt>Energy</dt>
                    <dd>{existingCheckin.energy}</dd>

                    <dt>Fatigue</dt>
                    <dd>{existingCheckin.fatigue}</dd>

                    <dt>Soreness</dt>
                    <dd>{existingCheckin.soreness}</dd>
                </dl>
                ) : (
                <p>No check-in recorded for this date.</p>
                )}
            </section>
)}
      </main>
    );
  }