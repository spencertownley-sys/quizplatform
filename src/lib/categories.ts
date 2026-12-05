import type { Category } from "./engine/types";

/** `name` is the stored category value; `label` is what visitors see. */
export const CATEGORIES: { slug: string; name: Category; label: string; blurb: string; emoji: string }[] = [
  { slug: "personality", name: "Personality", label: "Personality", emoji: "🧭", blurb: "Type, traits and what drives you." },
  { slug: "relationships", name: "Relationships", label: "Relationships", emoji: "💞", blurb: "How you love, attach and connect." },
  { slug: "brain", name: "Brain", label: "Brain", emoji: "🧠", blurb: "Reasoning, reaction time and how your mind works." },
  { slug: "career", name: "Career & money", label: "Career & money", emoji: "🧰", blurb: "Work that fits and how you handle money." },
  { slug: "style", name: "Style", label: "Style", emoji: "🎨", blurb: "Colors, looks and taste, matched to you." },
  { slug: "spiritual", name: "Spiritual", label: "Spiritual", emoji: "✨", blurb: "Animal guides, charts and symbols." },
  { slug: "fandom", name: "Fandom-style", label: "Fandom-style", emoji: "🏰", blurb: "Houses, heroes and worlds of your own." },
  { slug: "wellbeing", name: "Wellbeing (free)", label: "Wellbeing", emoji: "🌱", blurb: "Validated screening questionnaires, with where to get support." },
];

export const categoryBySlug = (slug: string) => CATEGORIES.find((c) => c.slug === slug);
export const categorySlug = (name: Category) => CATEGORIES.find((c) => c.name === name)?.slug ?? "personality";
export const categoryLabel = (name: Category) => CATEGORIES.find((c) => c.name === name)?.label ?? name;
