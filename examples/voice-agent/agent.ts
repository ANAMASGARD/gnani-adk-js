import { LlmAgent } from "@google/adk";
import { GnaniVoice } from "gnani-adk";
export const rootAgent = new LlmAgent({
  name: "voice_assistant",
  model: new GnaniVoice({ reasoningEffort: "none" }),
  instruction: "Answer briefly in the user's language.",
});
