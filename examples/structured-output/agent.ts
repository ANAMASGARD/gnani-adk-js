import { LlmAgent } from "@google/adk";
import { Type } from "@google/genai";
import { Gnani } from "gnani-adk";
export const rootAgent = new LlmAgent({
  name: "quantity_agent",
  model: new Gnani("evon-v3.5", { reasoningEffort: "none" }),
  instruction: "Extract the quantity from the user's message.",
  outputSchema: {
    type: Type.OBJECT,
    properties: { quantity: { type: Type.INTEGER } },
    required: ["quantity"],
  },
});
