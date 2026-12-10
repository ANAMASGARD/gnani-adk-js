import type { LlmRequest } from "@google/adk";

function record(x: unknown): x is Record<string, unknown> {
  return !!x && typeof x === "object" && !Array.isArray(x);
}

// Google schemas use uppercase types. Preserve property names, enums and literal defaults.
function schema(x: unknown): unknown {
  if (!record(x)) return x;
  return Object.fromEntries(
    Object.entries(x)
      .filter(([k]) => k !== "propertyOrdering" && k !== "nullable")
      .map(([k, v]) => {
        if (k === "type" && typeof v === "string")
          return [k, x.nullable ? [v.toLowerCase(), "null"] : v.toLowerCase()];
        if ((k === "properties" || k === "$defs") && record(v))
          return [
            k,
            Object.fromEntries(
              Object.entries(v).map(([name, s]) => [name, schema(s)]),
            ),
          ];
        if (["items", "additionalProperties", "not"].includes(k))
          return [k, schema(v)];
        if (
          ["anyOf", "oneOf", "allOf", "prefixItems"].includes(k) &&
          Array.isArray(v)
        )
          return [k, v.map(schema)];
        return [k, v];
      }),
  );
}

function instruction(x: unknown): string {
  if (typeof x === "string") return x;
  if (Array.isArray(x)) return x.map(instruction).join("\n");
  if (record(x) && typeof x.text === "string") return x.text;
  if (record(x) && Array.isArray(x.parts)) return instruction(x.parts);
  throw new Error("Evon accepts text instructions only.");
}

export function chatRequest({ contents, config = {} }: LlmRequest) {
  if (
    config.responseModalities?.some((m) => m !== "TEXT") ||
    config.speechConfig ||
    config.imageConfig ||
    config.safetySettings?.length
  )
    throw new Error(
      "Evon accepts text output and does not support Gemini speech, image or safety settings.",
    );
  const messages: Record<string, unknown>[] = [];
  if (config.systemInstruction)
    messages.push({
      role: "system",
      content: instruction(config.systemInstruction),
    });
  for (const { role, parts = [] } of contents) {
    const text: string[] = [],
      calls = [];
    for (const part of parts) {
      if (part.thought) continue;
      if (part.functionCall) {
        const { id, name, args } = part.functionCall;
        if (!id || !name)
          throw new Error("Evon requires a tool call ID and name.");
        calls.push({
          id,
          type: "function",
          function: { name, arguments: JSON.stringify(args ?? {}) },
        });
      } else if (part.functionResponse) {
        const { id, response } = part.functionResponse;
        if (!id) throw new Error("Missing tool response ID.");
        messages.push({
          role: "tool",
          tool_call_id: id,
          content: JSON.stringify(response ?? {}),
        });
      } else if (typeof part.text === "string") text.push(part.text);
      else throw new Error("Evon only accepts text and function calls.");
    }
    if (text.length || calls.length)
      messages.push({
        role: role === "model" ? "assistant" : "user",
        content: text.length ? text.join("") : null,
        ...(calls.length && { tool_calls: calls }),
      });
  }

  const fc = config.toolConfig?.functionCallingConfig;
  if (
    fc?.mode &&
    !["AUTO", "ANY", "NONE", "MODE_UNSPECIFIED"].includes(fc.mode)
  )
    throw new Error("Unsupported Evon function calling mode.");
  const tools = config.tools?.flatMap((tool) => {
    if (!("functionDeclarations" in tool) || !tool.functionDeclarations)
      throw new Error("Evon supports function declarations only.");
    return tool.functionDeclarations
      .filter(
        (f) =>
          !fc?.allowedFunctionNames?.length ||
          fc.allowedFunctionNames.includes(f.name ?? ""),
      )
      .map((f) => ({
        type: "function",
        function: {
          name: f.name,
          description: f.description,
          parameters: f.parametersJsonSchema ??
            schema(f.parameters) ?? { type: "object", properties: {} },
        },
      }));
  });
  const output = config.responseJsonSchema ?? schema(config.responseSchema);
  if (config.candidateCount && config.candidateCount !== 1)
    throw new Error("Evon supports one candidate.");
  if (
    config.responseMimeType &&
    !["text/plain", "application/json"].includes(config.responseMimeType)
  )
    throw new Error("Unsupported Evon response MIME type.");
  if (fc?.mode === "ANY" && tools?.length !== 1)
    throw new Error("Required Evon tool choice needs exactly one function.");
  const budget = config.thinkingConfig?.thinkingBudget;
  if (
    budget !== undefined &&
    (!Number.isInteger(budget) || budget < -1 || budget > 65536)
  )
    throw new RangeError("Expected a thinking budget from -1 to 65536.");
  const level = config.thinkingConfig?.thinkingLevel;
  return {
    model: "evon-v3.5",
    messages,
    tools: tools?.length ? tools : undefined,
    tool_choice:
      fc?.mode === "ANY"
        ? "required"
        : fc?.mode === "NONE"
          ? "none"
          : undefined,
    temperature: config.temperature,
    top_p: config.topP,
    top_k: config.topK,
    max_tokens: config.maxOutputTokens,
    stop: config.stopSequences,
    seed: config.seed,
    frequency_penalty: config.frequencyPenalty,
    presence_penalty: config.presencePenalty,
    reasoning_budget: budget !== undefined && budget > 0 ? budget : undefined,
    reasoning_effort:
      budget === 0
        ? "none"
        : level && level !== "THINKING_LEVEL_UNSPECIFIED"
          ? level.toLowerCase()
          : undefined,
    response_format: output
      ? {
          type: "json_schema",
          json_schema: { name: "response", schema: output },
        }
      : config.responseMimeType === "application/json"
        ? { type: "json_object" }
        : undefined,
  };
}
