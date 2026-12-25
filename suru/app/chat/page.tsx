"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import styles from "./chat.module.css";
import type { WorkoutAssessment } from "../lib/workout-assessment";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

const assessmentLabels: Record<WorkoutAssessment["decision"], string> = {
  checkin_required: "Complete your check-in",
  workout_required: "Choose a workout",
  keep: "No adjustment suggested",
  adjust: "Consider adjusting your workout",
  rest: "Pause your planned run",
};

export default function ChatPage() {
  const [date, setDate] = useState("");
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");
  const [needsCheckin, setNeedsCheckin] = useState(false);
  const requestRef = useRef<AbortController | null>(null);
  const conversationRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [assessment, setAssessment] =
  useState<WorkoutAssessment | null>(null);

  useEffect(() => {
    const conversation = conversationRef.current;
    if (conversation) conversation.scrollTop = conversation.scrollHeight;
  }, [messages, isSending]);

  useEffect(() => () => {
    requestRef.current?.abort();
    requestRef.current = null;
  }, []);

  function changeDate(value: string) {
    setDate(value);
    setMessages([]);
    setMessage("");
    setError("");
    setNeedsCheckin(false);
    setAssessment(null);
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = message.trim();
    if (!date || !text || text.length > 500 || requestRef.current) return;

    const controller = new AbortController();
    requestRef.current = controller;
    const userMessage: ChatMessage = { id: crypto.randomUUID(), role: "user", content: text };
    setMessages(previous => [...previous, userMessage]);
    setMessage("");
    setError("");
    setNeedsCheckin(false);
    setAssessment(null);
    setIsSending(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          message: text,
          history: messages.slice(-4).map((item) => ({
            role: item.role,
            content: item.content,
          })),
        }),
        signal: controller.signal,
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(typeof data?.error === "string" ? data.error : "Unable to send your message. Please try again.");
      }
      if (typeof data?.reply !== "string" || !data.reply.trim()) {
        throw new Error("Suru returned an empty reply. Please try again.");
      }
      if (controller.signal.aborted) return;

      setMessages(previous => [...previous, {
        id: crypto.randomUUID(), role: "assistant", content: data.reply.trim(),
      }]);
      setNeedsCheckin(data.checkin === null);
      setAssessment(data.assessment ?? null);
    } catch (cause) {
      if (controller.signal.aborted) return;
      setMessages(previous => previous.filter(item => item.id !== userMessage.id));
      setMessage(text);
      setError(cause instanceof SyntaxError
        ? "Suru could not read the reply. Please try again."
        : cause instanceof Error ? cause.message : "Unable to send your message. Please try again.");
    } finally {
      if (!controller.signal.aborted) {
        requestRef.current = null;
        setIsSending(false);
      }
    }
  }

  return (
    <main className={styles.page}>
      <header className={styles.intro}>
        <p className={styles.eyebrow}>A LITTLE CLARITY BEFORE YOUR RUN</p>
        <h1>Chat with Suru</h1>
        <p>Talk through how you feel and the run you have in mind.</p>
      </header>

      <div className={styles.dateBar}>
        <div>
          <label htmlFor="chat-date">Check-in date</label>
          <p>Choose the day you want to talk about.</p>
        </div>
        <input
          id="chat-date"
          type="date"
          value={date}
          onChange={(event) => changeDate(event.target.value)}
          disabled={isSending}
          required
        />
      </div>

      {assessment && (
        <section
          className={styles.assessment}
          data-decision={assessment.decision}
          aria-labelledby="chat-assessment-heading"
        >
          <span>SURU ASSESSMENT · {date}</span>

          <h2 id="chat-assessment-heading">
            {assessmentLabels[assessment.decision]}
          </h2>

          <p>{assessment.explanation}</p>
        </section>
      )}
      <section className={styles.chat} aria-label="Chat with Suru">
        <div className={styles.chatHeader}>
          <span className={styles.avatar} aria-hidden="true">s.</span>
          <div><h2>Suru assistant</h2><p>A space to talk through your run</p></div>
        </div>

        <div className={styles.conversation} ref={conversationRef} role="log" aria-label="Conversation" aria-live="polite" aria-relevant="additions text" tabIndex={0}>
          {messages.length === 0 ? (
            <div className={styles.empty}>
              <span className={styles.emptyIcon} aria-hidden="true">↗</span>
              <h3>Start with how you feel.</h3>
              <p>{date ? "What would you like to talk through today?" : "Choose a check-in date above, then ask a question about your run."}</p>
              <button type="button" className={styles.suggestion} disabled={!date} onClick={() => {
                setMessage("What should I consider before my run today?");
                inputRef.current?.focus();
              }}>What should I consider before my run? <span aria-hidden="true">↗</span></button>
            </div>
          ) : messages.map(item => (
            <div key={item.id} className={`${styles.message} ${item.role === "user" ? styles.user : styles.assistant}`}>
              <span className={styles.speaker}>{item.role === "user" ? "You" : "Suru"}</span>
              <p>{item.content}</p>
            </div>
          ))}
          {isSending && <p className={styles.thinking} role="status">Suru is thinking…</p>}
        </div>

        {needsCheckin && <div className={styles.checkinLink}><Link href="/checkin">Go to daily check-in <span aria-hidden="true">↗</span></Link></div>}

        <form className={styles.composer} onSubmit={sendMessage} aria-busy={isSending}>
        <label htmlFor="chat-message">Your message</label>
        <textarea
          id="chat-message"
          ref={inputRef}
          placeholder={date ? "Ask something about your run…" : "Choose a date to start chatting…"}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          maxLength={500}
          rows={3}
          disabled={!date || isSending}
          required
          aria-describedby="chat-count"
        />

          <div className={styles.composerFooter}>
            <p id="chat-count">{message.length}/500 characters</p>
            <button type="submit" className={styles.send} disabled={!date || !message.trim() || isSending}>
              {isSending ? "Sending…" : "Send message"}<span aria-hidden="true">↑</span>
            </button>
          </div>
          {error && <p className={styles.error} role="alert">{error} Your message is ready to resend.</p>}
        </form>
      </section>
      <p className={styles.note}>Suru remembers the last few messages. This chat clears when you change the date or refresh.</p>
    </main>
  );
}
