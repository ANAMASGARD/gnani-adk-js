import { LlmAgent } from "@google/adk";
import { Gnani } from "gnani-adk";

export const rootAgent = new LlmAgent({
  name: "assistant",
  model: new Gnani("evon-v3.5", { reasoningEffort: "none" }),
  instruction: "Answer in the user's language. Keep spoken responses brief.",
});
