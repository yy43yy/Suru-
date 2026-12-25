import { isValidDate } from "./date-validation";

type HistoryMessage = {
  role: "user" | "assistant";
  content: string;
};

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

  if (message.length === 0 || message.length > 500) {
    return {
      ok: false,
      error: "Message must be between 1 and 500 characters.",
    };
  }

  const rawHistory = "history" in body ? body.history : [];

  if (!Array.isArray(rawHistory) || rawHistory.length > 4) {
    return {
      ok: false,
      error: "History must contain at most four messages.",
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
      item.content.length > 1000
    ) {
      return {
        ok: false,
        error: "Each history message needs a valid role and 1–1000 characters.",
      };
    }

    history.push({
      role: item.role,
      content: item.content.trim(),
    });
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