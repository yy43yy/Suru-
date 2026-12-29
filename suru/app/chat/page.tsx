"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import styles from "./chat.module.css";
import type { WorkoutAssessment } from "../lib/workout-assessment";
import { CHAT_LIMITS, recentChatHistory } from "../lib/chat-conversation";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

const assessmentLabels: Record<WorkoutAssessment["decision"], string> = {
  checkin_required: "No saved check-in for this day",
  workout_required: "No saved workout selected",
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

  function startNewChat() {
    if (requestRef.current) return;
    changeDate(date);
    inputRef.current?.focus();
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = message.trim();
    if (!date || !text || text.length > CHAT_LIMITS.messageCharacters || requestRef.current) return;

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
          history: recentChatHistory(messages),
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

          <p>{assessment.decision === "checkin_required"
            ? "You can still chat and explore a workout. A saved check-in adds your daily condition to the conversation."
            : assessment.decision === "workout_required"
            ? "Ask Suru to help build a session. Choose a saved workout in check-in when you want it assessed."
            : assessment.explanation}</p>
        </section>
      )}
      <section className={styles.chat} aria-label="Chat with Suru">
        <div className={styles.chatHeader}>
          <span className={styles.avatar} aria-hidden="true">s.</span>
          <div><h2>Suru assistant</h2><p>A space to talk through your run</p></div>
          <button className={styles.newChat} type="button" onClick={startNewChat} disabled={isSending || messages.length === 0}>New chat</button>
        </div>

        <div className={styles.conversation} ref={conversationRef} role="log" aria-label="Conversation" aria-live="polite" aria-relevant="additions text" tabIndex={0}>
          {messages.length === 0 ? (
            <div className={styles.empty}>
              <span className={styles.emptyIcon} aria-hidden="true">↗</span>
              <h3>Let’s find your next run.</h3>
              <p>{date ? "Ask for a workout, talk through your plan, or tell me how you feel. We can work it out together." : "Choose a date above, then start a conversation. You can chat before saving a check-in."}</p>
              <div className={styles.suggestions}>
                {[
                  "Can you help me choose a workout?",
                  "I have 30 minutes and want an easy run. I usually run three times a week.",
                  "Can we talk through my planned workout?",
                ].map((suggestion, index) => <button key={suggestion} type="button" className={styles.suggestion} disabled={!date} onClick={() => {
                  setMessage(suggestion);
                  inputRef.current?.focus();
                }}>{["Help me choose a workout", "Build a 30-minute easy run", "Talk through my planned workout"][index]} <span aria-hidden="true">↗</span></button>)}
              </div>
            </div>
          ) : messages.map(item => (
            <div key={item.id} className={`${styles.message} ${item.role === "user" ? styles.user : styles.assistant}`}>
              <span className={styles.speaker}>{item.role === "user" ? "You" : "Suru"}</span>
              <p>{item.content}</p>
            </div>
          ))}
          {isSending && <p className={styles.thinking} role="status">Suru is thinking…</p>}
        </div>

        {needsCheckin && <div className={styles.checkinLink}><Link href={`/checkin?date=${encodeURIComponent(date)}`}>Add a check-in for more context <span aria-hidden="true">↗</span></Link></div>}

        <form className={styles.composer} onSubmit={sendMessage} aria-busy={isSending}>
        <label htmlFor="chat-message">Your message</label>
        <textarea
          id="chat-message"
          ref={inputRef}
          placeholder={date ? "Ask something about your run…" : "Choose a date to start chatting…"}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          maxLength={CHAT_LIMITS.messageCharacters}
          rows={3}
          disabled={!date || isSending}
          required
          aria-describedby="chat-count"
        />

          <div className={styles.composerFooter}>
            <p id="chat-count">{message.length}/{CHAT_LIMITS.messageCharacters} characters</p>
            <button type="submit" className={styles.send} disabled={!date || !message.trim() || isSending}>
              {isSending ? "Sending…" : "Send message"}<span aria-hidden="true">↑</span>
            </button>
          </div>
          {error && <p className={styles.error} role="alert">{error} Your message is ready to resend.</p>}
        </form>
      </section>
      <p className={styles.note}>Suru uses recent conversation and the selected day’s saved data. Workout suggestions aren’t saved automatically. Chat clears when you change the date, refresh, or start a new chat.</p>
    </main>
  );
}
