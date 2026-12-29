# Conversational running assistant

The chat can discuss or propose a session before the user saves a check-in or
selects a workout. It asks for useful missing details and uses earlier turns
when the user changes their time limit or asks a follow-up question.

## Request flow

1. `app/chat/page.tsx` sends the selected date, new message and bounded recent
   history. Changing the date or starting a new chat clears local messages.
2. `app/lib/chat-validation.ts` accepts only user/assistant history roles and
   enforces the shared limits in `chat-conversation.ts`.
3. `app/api/chat/route.ts` reloads the saved check-in, selected workout summary
   and preceding seven days of logged training for each request.
4. Actionable assessments (`keep`, `adjust`, `rest`) reach the model. Form states
   such as `workout_required` remain in the UI response, but do not become
   instructions that prevent a conversational workout proposal.
5. The model receives recent conversation followed by the latest context and
   question. `chat-prompt.ts` describes how to discuss, suggest and revise a
   session while distinguishing proposals from saved records.
6. Only completed, nonempty replies are displayed. Failures keep the user's
   message ready to resend.

## Cost and memory

The existing `gpt-5.4-nano` model remains in use, with reasoning disabled and
`store: false`. Responses can use up to 700 output tokens, replacing the old
80-token cap. This is a ceiling, not a fixed amount billed on every response.
Requests include at most 12 earlier messages and 12,000 history characters;
individual earlier messages are limited to 4,000 characters. The new user
message can contain 1,000 characters.

The server validates these limits independently of the browser. The browser
keeps the latest complete messages that fit; older messages eventually leave
the context window. Chat is currently held in page memory, not saved to the
database, and clears on refresh. Database context is reloaded each turn.

## Scope

Suggestions do not write to workouts, plans, check-ins or completed training
logs. The assistant sees the check-in's selected workout summary; it does not
search all saved plans or library workouts. No PB or personal baseline is
inferred from the recent logged totals. Model instructions guide behavior;
they do not guarantee every generated recommendation is correct.

Run isolated chat tests with `npm run test:chat`. The HRV integration suite
also checks that the existing assessments still reach chat consistently.
