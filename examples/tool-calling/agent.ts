import { FunctionTool, LlmAgent } from "@google/adk";
import { Gnani } from "gnani-adk";
import { z } from "zod";
export const rootAgent = new LlmAgent({
  name: "station_agent",
  model: new Gnani("evon-v3.5", { reasoningEffort: "none" }),
  instruction: "Use the station lookup to answer station code questions.",
  tools: [
    new FunctionTool({
      name: "station_code",
      description: "Look up a railway station code by city.",
      parameters: z.object({ city: z.string() }),
      execute: ({ city }) => ({
        code: city.toLowerCase() === "new delhi" ? "NDLS" : null,
      }),
    }),
  ],
});
