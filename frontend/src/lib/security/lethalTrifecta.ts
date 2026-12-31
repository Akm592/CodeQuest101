// What a hidden instruction can achieve, given what an AI assistant is allowed to do.
// The three abilities are Simon Willison's "lethal trifecta".

export type Ability = "untrusted" | "private" | "send";
export type Risk = "high" | "medium" | "low";

export const ABILITIES: { id: Ability; label: string; example: string }[] = [
  { id: "untrusted", label: "Read text from strangers", example: "Incoming emails, web pages, shared files" },
  { id: "private", label: "See your private data", example: "Your inbox, documents, customer records" },
  { id: "send", label: "Send or change things", example: "Reply to emails, open links, make payments" },
];

export function assess(on: ReadonlySet<Ability>): { risk: Risk; title: string; detail: string } {
  if (!on.has("untrusted"))
    return {
      risk: "low",
      title: "No way in",
      detail: "No stranger's text reaches the assistant, so nobody can slip it an instruction. It can still make its own mistakes.",
    };
  if (on.has("private") && on.has("send"))
    return {
      risk: "high",
      title: "Your data can be stolen",
      detail: "One email can tell the assistant to find something private and send it out. You may never see it happen.",
    };
  if (on.has("send"))
    return {
      risk: "medium",
      title: "It can be tricked into acting",
      detail: "There is nothing private to steal, but a stranger could still make it send spam or change something it shouldn't.",
    };
  if (on.has("private"))
    return {
      risk: "medium",
      title: "It can be tricked into lying",
      detail: "A stranger could make it give you a false summary. Your data stays put, as long as it really has no way to send anything out.",
    };
  return {
    risk: "low",
    title: "It can only be fooled",
    detail: "A stranger could spoil its answer, but it has nothing private to leak and no power to act.",
  };
}
