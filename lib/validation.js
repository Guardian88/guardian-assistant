export const MAX_CONTEXT_CHARS = 12000;
export const RESPONSE_LANGUAGES = Object.freeze({
  auto: "",
  id: "Indonesian",
  en: "English",
  es: "Spanish",
  fr: "French",
  de: "German",
  pt: "Portuguese",
  it: "Italian",
  ar: "Arabic",
  hi: "Hindi",
  ja: "Japanese",
  ko: "Korean",
  zh: "Chinese",
  ru: "Russian",
});
const MAX_MESSAGES = 12;
const MAX_MESSAGE_CHARS = 8000;

export function validateChatPayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new TypeError("Request body must be an object");
  }

  const { messages, context = "", responseLanguage = "auto" } = payload;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_MESSAGES) {
    throw new TypeError(`Messages must contain between 1 and ${MAX_MESSAGES} items`);
  }

  const validatedMessages = messages.map((message) => {
    if (
      !message ||
      typeof message !== "object" ||
      !["user", "assistant"].includes(message.role) ||
      typeof message.content !== "string" ||
      message.content.trim() === "" ||
      message.content.length > MAX_MESSAGE_CHARS
    ) {
      throw new TypeError("Each message must have a supported role and non-empty text");
    }

    return { role: message.role, content: message.content };
  });

  if (validatedMessages.at(-1).role !== "user") {
    throw new TypeError("The latest message must be from the user");
  }
  if (typeof context !== "string" || context.length > MAX_CONTEXT_CHARS) {
    throw new TypeError(`Context must be text no longer than ${MAX_CONTEXT_CHARS} characters`);
  }
  if (typeof responseLanguage !== "string" || !Object.hasOwn(RESPONSE_LANGUAGES, responseLanguage)) {
    throw new TypeError("Response language is not supported");
  }

  return { messages: validatedMessages, context, responseLanguage };
}
