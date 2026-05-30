import type { ProtectedWorkKey } from "@/lib/afterauth/protected-work";

export type MockWorkResult = {
  generatedAt: string;
  summary: string;
  artifacts: string[];
};

export async function runMockResearchWork(workKey: ProtectedWorkKey): Promise<MockWorkResult> {
  await new Promise((resolve) => setTimeout(resolve, 250));

  if (workKey === "research_annotation_api") {
    return {
      generatedAt: new Date().toISOString(),
      summary: "Annotated 12 founder-research snippets with market, buyer, and urgency labels.",
      artifacts: ["12 snippets classified", "3 buyer objections tagged", "1 handoff batch prepared"],
    };
  }

  return {
    generatedAt: new Date().toISOString(),
    summary: "Generated a mock research brief for a founder pipeline review.",
    artifacts: ["5 accounts ranked", "2 warm-intro angles drafted", "1 diligence note prepared"],
  };
}
