import { runMockResearchWork, type MockWorkResult } from "@/lib/mock-work";

export type ProtectedWorkKey = "research_llm_run" | "research_annotation_api";

export type ProtectedWorkDefinition<Result = MockWorkResult> = {
  key: ProtectedWorkKey;
  title: string;
  unit: string;
  requestedAmount: number;
  completionEventType: string;
  baseline: string;
  trustUpgrade: string;
  metadata: Record<string, string>;
  run: () => Promise<Result>;
};

export const RESEARCH_LLM_RUN: ProtectedWorkDefinition = {
  key: "research_llm_run",
  title: "Run LLM research brief",
  unit: "brief",
  requestedAmount: 1,
  completionEventType: "research_llm_run_completed",
  baseline: "5 briefs per week",
  trustUpgrade: "GitHub connection can support an operator-issued one-time grant",
  metadata: {
    product: "FounderOS Research",
    work: "research brief",
  },
  run: () => runMockResearchWork("research_llm_run"),
};

export const RESEARCH_ANNOTATION_API: ProtectedWorkDefinition = {
  key: "research_annotation_api",
  title: "Classify research snippets",
  unit: "annotation",
  requestedAmount: 1,
  completionEventType: "research_annotation_api_completed",
  baseline: "100 annotations per week",
  trustUpgrade: "Phone verification upgrades the recurring allowance to 500 per week",
  metadata: {
    product: "FounderOS Research",
    work: "snippet classification",
  },
  run: () => runMockResearchWork("research_annotation_api"),
};

export const PROTECTED_WORK = [
  RESEARCH_LLM_RUN,
  RESEARCH_ANNOTATION_API,
] as const;

export function protectedWorkByKey(key: ProtectedWorkKey): ProtectedWorkDefinition {
  return PROTECTED_WORK.find((work) => work.key === key) ?? RESEARCH_LLM_RUN;
}
