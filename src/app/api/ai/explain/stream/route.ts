import { NextRequest } from "next/server";

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_STREAM_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:streamGenerateContent";

type UserLevel = "beginner" | "mid" | "expert";
const VALID_LEVELS: UserLevel[] = ["beginner", "mid", "expert"];

interface StreamExplainRequest {
  question: string;
  level: UserLevel;
  appState: Record<string, unknown>;
  selectedArea: Record<string, unknown>;
  kernelSource?: string;
}

export async function POST(request: NextRequest) {
  if (!GEMINI_API_KEY) {
    return new Response(
      `data: ${JSON.stringify({ error: "AI service not configured. GEMINI_API_KEY is missing." })}\n\n`,
      { status: 503, headers: { "Content-Type": "text/event-stream" } }
    );
  }

  let body: StreamExplainRequest;
  try {
    body = await request.json();
  } catch {
    return new Response(
      `data: ${JSON.stringify({ error: "Invalid request body." })}\n\n`,
      { status: 400, headers: { "Content-Type": "text/event-stream" } }
    );
  }

  if (!body.level || !VALID_LEVELS.includes(body.level)) {
    return new Response(
      `data: ${JSON.stringify({ error: `Invalid level. Must be one of: ${VALID_LEVELS.join(", ")}` })}\n\n`,
      { status: 400, headers: { "Content-Type": "text/event-stream" } }
    );
  }

  if (!body.selectedArea || Object.keys(body.selectedArea).length === 0) {
    return new Response(
      `data: ${JSON.stringify({ error: "No area selected." })}\n\n`,
      { status: 400, headers: { "Content-Type": "text/event-stream" } }
    );
  }

  const question = body.question?.trim() || "Explain this.";
  const appStateStr = JSON.stringify(body.appState ?? {}, null, 2);
  const selectedAreaStr = JSON.stringify(body.selectedArea, null, 2);

  // Build kernel context section
  const kernelSection = body.kernelSource
    ? `\n\nKERNEL SOURCE CODE:\n\`\`\`cuda\n${body.kernelSource}\n\`\`\`\n\nUse this kernel source to provide context about what the GPU is executing.`
    : "";

  const prompt = `You are an AI assistant embedded inside a GPU visualization platform.

Your job is to help the user understand what they are currently seeing.

You are given:
1. The current application state.
2. The specific visualization area/object the user selected.
3. The user's knowledge level.
4. The user's question, or a request to "explain this".${body.kernelSource ? "\n5. The kernel source code currently being executed." : ""}

Use the provided state as the source of truth.

Do not invent GPU events, values, states, relationships, or behavior that are not present in the provided context.

USER LEVEL: ${body.level}

Adapt your explanation:

BEGINNER: Assume little prior GPU knowledge. Explain terminology. Use simple language and analogies.
MID: Assume familiarity with warps, SMs, caches, instructions, memory. Use normal GPU terminology.
EXPERT: Assume strong GPU architecture knowledge. Use precise technical terminology. Focus on execution details.

When answering:
- Start with the direct answer.
- Explain the relevant cause and effect.
- Keep the answer concise unless the user asks for more detail.
- If context is insufficient, say so rather than guessing.

CURRENT APPLICATION STATE:
${appStateStr}

SELECTED AREA:
${selectedAreaStr}${kernelSection}

USER QUESTION:
${question}`;

  try {
    const response = await fetch(`${GEMINI_STREAM_URL}?alt=sse&key=${GEMINI_API_KEY}`, {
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
      const status = response.status;
      const errorMsg = status === 429
        ? "Rate limit exceeded. Please wait a moment."
        : "AI service temporarily unavailable.";
      return new Response(
        `data: ${JSON.stringify({ error: errorMsg })}\n\n`,
        { status: 502, headers: { "Content-Type": "text/event-stream" } }
      );
    }

    // Create a ReadableStream that processes the Gemini SSE response
    const encoder = new TextEncoder();
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();

    const stream = new ReadableStream({
      async start(controller) {
        let buffer = "";

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });

            // Process complete SSE lines
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";

            for (const line of lines) {
              if (line.startsWith("data: ")) {
                const jsonStr = line.slice(6).trim();
                if (!jsonStr) continue;

                try {
                  const parsed = JSON.parse(jsonStr);
                  const parts = parsed?.candidates?.[0]?.content?.parts;
                  if (Array.isArray(parts)) {
                    for (const part of parts) {
                      if (part.text && !part.thought) {
                        controller.enqueue(
                          encoder.encode(`data: ${JSON.stringify({ text: part.text })}\n\n`)
                        );
                      }
                    }
                  }
                } catch {
                  // Skip malformed JSON chunks
                }
              }
            }
          }

          // Process any remaining buffer
          if (buffer.startsWith("data: ")) {
            const jsonStr = buffer.slice(6).trim();
            if (jsonStr) {
              try {
                const parsed = JSON.parse(jsonStr);
                const parts = parsed?.candidates?.[0]?.content?.parts;
                if (Array.isArray(parts)) {
                  for (const part of parts) {
                    if (part.text && !part.thought) {
                      controller.enqueue(
                        encoder.encode(`data: ${JSON.stringify({ text: part.text })}\n\n`)
                      );
                    }
                  }
                }
              } catch {
                // Ignore
              }
            }
          }

          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
        } catch {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ error: "Stream interrupted." })}\n\n`)
          );
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch {
    return new Response(
      `data: ${JSON.stringify({ error: "Failed to connect to AI service." })}\n\n`,
      { status: 502, headers: { "Content-Type": "text/event-stream" } }
    );
  }
}
