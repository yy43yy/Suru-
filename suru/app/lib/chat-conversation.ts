export const CHAT_LIMITS = {
  messageCharacters: 1000,
  historyMessages: 12,
  historyMessageCharacters: 4000,
  historyCharacters: 12000,
  outputTokens: 700,
} as const;

export type HistoryMessage = {
  role: "user" | "assistant";
  content: string;
};

// Keep a recent, bounded window without cutting a reply in the middle.
export function recentChatHistory(messages: readonly HistoryMessage[]): HistoryMessage[] {
  const history: HistoryMessage[] = [];
  let characters = 0;
  for (let index = messages.length - 1; index >= 0; index--) {
    const { role, content } = messages[index];
    if (history.length >= CHAT_LIMITS.historyMessages ||
        content.length > CHAT_LIMITS.historyMessageCharacters ||
        characters + content.length > CHAT_LIMITS.historyCharacters) break;
    history.unshift({ role, content });
    characters += content.length;
  }
  return history;
}
