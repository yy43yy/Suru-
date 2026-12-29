import { isValidDate } from "./date-validation";
import { CHAT_LIMITS, type HistoryMessage } from "./chat-conversation";

type ChatValidation =
  | {
      ok: true;
      data: {
        date: string;
        message: string;
        history: HistoryMessage[];
      };
    }
  | {
      ok: false;
      error: string;
    };

export function validateChatRequest(body: unknown): ChatValidation {
  if (
    body === null ||
    typeof body !== "object" ||
    !("message" in body) ||
    typeof body.message !== "string"
  ) {
    return { ok: false, error: "Provide a message as text." };
  }

  const message = body.message.trim();

  if (message.length === 0 || message.length > CHAT_LIMITS.messageCharacters) {
    return {
      ok: false,
      error: `Message must be between 1 and ${CHAT_LIMITS.messageCharacters} characters.`,
    };
  }

  const rawHistory = "history" in body ? body.history : [];

  if (!Array.isArray(rawHistory) || rawHistory.length > CHAT_LIMITS.historyMessages) {
    return {
      ok: false,
      error: `History must contain at most ${CHAT_LIMITS.historyMessages} messages.`,
    };
  }

  const history: HistoryMessage[] = [];
  const entries: unknown[] = rawHistory;

  for (const item of entries) {
    if (
      item === null ||
      typeof item !== "object" ||
      !("role" in item) ||
      (item.role !== "user" && item.role !== "assistant") ||
      !("content" in item) ||
      typeof item.content !== "string" ||
      item.content.trim().length === 0 ||
      item.content.length > CHAT_LIMITS.historyMessageCharacters
    ) {
      return {
        ok: false,
        error: `Each history message needs a user or assistant role and 1–${CHAT_LIMITS.historyMessageCharacters} characters.`,
      };
    }

    history.push({
      role: item.role,
      content: item.content.trim(),
    });
  }

  if (history.reduce((total, item) => total + item.content.length, 0) > CHAT_LIMITS.historyCharacters) {
    return { ok: false, error: "Conversation history is too long. Start a new conversation." };
  }

  const date = "date" in body ? body.date : null;

  if (!isValidDate(date)) {
    return {
      ok: false,
      error: "Provide a valid date in YYYY-MM-DD format.",
    };
  }

  return {
    ok: true,
    data: { date, message, history },
  };
}
