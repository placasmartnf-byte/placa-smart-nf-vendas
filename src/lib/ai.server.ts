import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";

const MODEL = "openai/gpt-6-astra";

export type ChatTurn = { role: "user" | "assistant"; content: string };

function explain(error: unknown): Error {
  if (error instanceof GatewayError) {
    console.error("AI gateway error", error.code, error.httpStatus, error.message);
    if (error.httpStatus === 402) {
      return new Error("Os créditos de IA acabaram. Adicione créditos para continuar usando a IA.");
    }
    if (error.httpStatus === 429) {
      return new Error("A IA está recebendo muitos pedidos agora. Tente novamente em instantes.");
    }
    return new Error("A IA não conseguiu responder agora. Tente novamente.");
  }
  return error instanceof Error ? error : new Error("Falha inesperada na IA.");
}

async function collect(stream: AsyncIterable<{ type: string }>): Promise<string> {
  let text = "";
  for await (const event of stream) {
    if (event.type === "response.output_text.delta" && "delta" in event && typeof event.delta === "string") {
      text += event.delta;
    }
  }
  return text;
}

export async function aiText(instructions: string, input: string | ChatTurn[]): Promise<string> {
  try {
    const stream = await streamResponse({ model: MODEL, instructions, input });
    const text = (await collect(stream)).trim();
    if (!text) throw new Error("A IA devolveu uma resposta vazia. Tente novamente.");
    return text;
  } catch (error) {
    throw explain(error);
  }
}

export async function aiJson(
  instructions: string,
  input: string,
  name: string,
  schema: Record<string, unknown>,
): Promise<unknown> {
  try {
    const stream = await streamResponse({
      model: MODEL,
      instructions,
      input,
      text: { format: { type: "json_schema", name, schema, strict: true } },
    });
    return JSON.parse(await collect(stream));
  } catch (error) {
    throw explain(error);
  }
}
