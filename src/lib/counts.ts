import type { QuizDefinition } from "./engine/types";

/** "60 questions", "5 trials", "3 details": shown on cards and landing pages. */
export const itemCountLabel = (q: QuizDefinition) =>
  q.structure === "performance"
    ? `${q.performance?.trials ?? 5} trials`
    : q.structure === "chart"
      ? "3 details"
      : `${q.questions.filter((x) => x.kind !== "attention").length} questions`;
