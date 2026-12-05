import { ImageResponse } from "next/og";
import { BRAND } from "@/lib/brand";
import { itemCountLabel } from "@/lib/counts";
import { categoryLabel, getQuiz } from "@/lib/quizzes";

export const alt = "Quiz preview card";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 3600;

/** Link-preview card for a quiz landing page: title, tagline, length. No prices, no results. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const quiz = await getQuiz((await params).slug);
  const title = quiz?.title ?? BRAND.name;
  const titleSize = Math.min(84, Math.floor(2000 / Math.max(10, title.length)));
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "linear-gradient(160deg, #faf7f2 0%, #efe7da 100%)",
          color: "#1d1a17",
          padding: "70px 80px",
          fontFamily: "serif",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 30, letterSpacing: 2, textTransform: "uppercase", color: "#6f675e" }}>
          <span>{BRAND.name}</span>
          {quiz && <span>{categoryLabel(quiz.category)}</span>}
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          {quiz?.outcomes[0]?.emoji && <div style={{ display: "flex", fontSize: 110, lineHeight: 1 }}>{quiz.outcomes[0].emoji}</div>}
          <div style={{ display: "flex", fontSize: titleSize, lineHeight: 1.05, marginTop: 24, fontWeight: 700 }}>{title}</div>
          {quiz?.tagline && <div style={{ display: "flex", fontSize: 36, marginTop: 20, color: "#3d3833", maxWidth: 1000 }}>{quiz.tagline}</div>}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 30, color: "#6f675e" }}>
          <span>{quiz ? `${itemCountLabel(quiz)} · about ${quiz.minutes} min` : ""}</span>
          <span style={{ display: "flex", background: "#1d1a17", color: "#faf7f2", borderRadius: 999, padding: "10px 26px" }}>Start the quiz</span>
        </div>
      </div>
    ),
    { ...size, emoji: "twemoji" },
  );
}
