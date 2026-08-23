import { NextRequest, NextResponse } from "next/server";

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent";

// Validate the knowledge level
type UserLevel = "beginner" | "mid" | "expert";
const VALID_LEVELS: UserLevel[] = ["beginner", "mid", "expert"];

interface ExplainRequest {
  question: string;
  level: UserLevel;
  appState: Record<string, unknown>;
  selectedArea: Record<string, unknown>;
  kernelSource?: string;
}

export async function POST(request: NextRequest) {
  // Check API key
  if (!GEMINI_API_KEY) {
    return NextResponse.json(
      { error: "AI service not configured. GEMINI_API_KEY is missing." },
      { status: 503 }
    );
  }

  let body: ExplainRequest;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400 }
    );
  }

  // Validate required fields
  if (!body.level || !VALID_LEVELS.includes(body.level)) {
    return NextResponse.json(
      { error: `Invalid level. Must be one of: ${VALID_LEVELS.join(", ")}` },
      { status: 400 }
    );
  }

  if (!body.selectedArea || Object.keys(body.selectedArea).length === 0) {
    return NextResponse.json(
      { error: "No area selected. Please select a component in the visualization." },
      { status: 400 }
    );
  }

  const question = body.question?.trim() || "Explain this.";
  const appStateStr = JSON.stringify(body.appState ?? {}, null, 2);
  const selectedAreaStr = JSON.stringify(body.selectedArea, null, 2);

  // Build kernel context section
  const kernelSection = body.kernelSource
    ? `\n\nKERNEL SOURCE CODE:\n\`\`\`cuda\n${body.kernelSource}\n\`\`\`\n\nUse this kernel source to provide context about what the GPU is executing.`
    : "";

  // Construct the prompt
  const prompt = `You are an AI assistant embedded inside a GPU visualization platform.

Your job is to help the user understand what they are currently seeing.

You are given:
1. The current application state.
2. The specific visualization area/object the user selected.
3. The user's knowledge level.
4. The user's question, or a request to "explain this".${body.kernelSource ? "\n5. The kernel source code currently being executed." : ""}

Use the provided state as the source of truth.

Do not invent GPU events, values, states, relationships, or behavior that are not present in the provided context.

The user's knowledge level determines how you communicate the answer.

USER LEVEL:
${body.level}

Adapt your explanation according to the following:

BEGINNER:
Assume little prior GPU knowledge.
Explain GPU terminology.
Use simple language.
Focus on intuition and cause-and-effect.
Use analogies when helpful.

MID:
Assume familiarity with basic GPU concepts such as warps, SMs, caches, instructions, and memory.
Use normal GPU terminology.
Focus on the specific execution behavior and relationships in the provided context.

EXPERT:
Assume strong GPU architecture and microarchitecture knowledge.
Use precise technical terminology.
Avoid explaining basic concepts unnecessarily.
Focus on detailed execution behavior, dependencies, scheduling, pipeline behavior, cache behavior, latency, and other relevant details available in the context.

The level should affect the depth and presentation of the explanation, not the underlying facts.

When answering:
- Start with the direct answer.
- Explain the relevant cause and effect.
- Focus primarily on the selected area and its relationship to the current application state.
- Keep the answer concise unless the user asks for more detail.
- If the provided context is insufficient to answer confidently, explicitly say that there is not enough information rather than guessing.

CURRENT APPLICATION STATE:
${appStateStr}

SELECTED AREA:
${selectedAreaStr}${kernelSection}

USER QUESTION:
${question}`;

  // Call Gemini API
  try {
    const response = await fetch(`${GEMINI_URL}?key=${GEMINI_API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          thinkingConfig: {
            thinkingLevel: "minimal",
          },
          maxOutputTokens: 1024,
        },
      }),
    });

    if (!response.ok) {
      const errorData = await response.text();
      if (response.status === 429) {
        return NextResponse.json(
          { error: "Rate limit exceeded. Please wait a moment and try again." },
          { status: 429 }
        );
      }
      console.error("[AI] Gemini API error:", response.status, errorData);
      return NextResponse.json(
        { error: "AI service temporarily unavailable." },
        { status: 502 }
      );
    }

    const data = await response.json();

    // Gemini 3.6+ thinking models return multiple parts.
    // The "thought" parts contain reasoning traces.
    // The actual answer is in the last non-thought part.
    const parts = data?.candidates?.[0]?.content?.parts;
    let text: string | undefined;

    if (Array.isArray(parts) && parts.length > 0) {
      // Find the last part that is NOT a thought
      for (let i = parts.length - 1; i >= 0; i--) {
        if (!parts[i].thought && parts[i].text) {
          text = parts[i].text;
          break;
        }
      }
      // Fallback: if all parts are thoughts (shouldn't happen), use the last one
      if (!text) {
        text = parts.at(-1)?.text;
      }
    }

    if (!text) {
      return NextResponse.json(
        { error: "AI returned an empty response." },
        { status: 502 }
      );
    }

    return NextResponse.json({ explanation: text });
  } catch (err) {
    console.error("[AI] Network error:", err);
    return NextResponse.json(
      { error: "Failed to connect to AI service." },
      { status: 502 }
    );
  }
}
