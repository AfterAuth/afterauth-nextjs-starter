import { runAfterAuthProtectedWork } from "../_protected-work";

export async function POST() {
  return runAfterAuthProtectedWork("research_llm_run");
}
