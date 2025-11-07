import { HfInference } from "@huggingface/inference";
import { env } from "~/env";

const hf = new HfInference(env.HUGGINGFACE_API_KEY);

/**
 * Generate a chat response using RAG context
 * Uses Hugging Face's free models (text-generation task)
 */
export async function generateChatResponse(
  question: string,
  context: string[],
): Promise<string> {
  const contextText = context.join("\n\n---\n\n");

  const prompt = `You are a helpful assistant that answers questions based on provided document context.
Only use information from the context to answer questions. If the answer is not in the context, say so clearly.

Context from documents:
${contextText}

Question: ${question}

Answer:`;

  try {
    // Try multiple HuggingFace models with fallbacks
    const models = [
      "microsoft/Phi-3-mini-4k-instruct",
      "google/flan-t5-large",
      "HuggingFaceH4/zephyr-7b-beta",
    ];

    let lastError: Error | null = null;

    for (const model of models) {
      try {
        console.log(`🤖 Trying model: ${model}`);
        const response = await hf.textGeneration({
          model,
          inputs: prompt,
          parameters: {
            max_new_tokens: 500,
            temperature: 0.7,
            return_full_text: false,
          },
        });

        if (response.generated_text) {
          console.log(`✅ Success with model: ${model}`);
          return response.generated_text;
        }
      } catch (error) {
        console.warn(`⚠️  Model ${model} failed:`, error);
        lastError = error as Error;
        continue; // Try next model
      }
    }

    // If all models fail, return context-based answer
    console.error("❌ All models failed, returning context summary");
    return `Based on the documents, here are the relevant excerpts:\n\n${contextText.substring(0, 500)}...\n\nPlease rephrase your question or try again later.`;
  } catch (error) {
    console.error("Chat generation error:", error);
    return "Sorry, I couldn't generate a response at this time. Please try again.";
  }
}

/**
 * Stream a chat response using Hugging Face
 */
export async function* streamChatResponse(
  question: string,
  context: string[],
): AsyncGenerator<string> {
  const contextText = context.join("\n\n---\n\n");

  const prompt = `You are a helpful assistant that answers questions based on provided document context.
Only use information from the context to answer questions. If the answer is not in the context, say so clearly.

Context from documents:
${contextText}

Question: ${question}

Answer:`;

  try {
    const stream = hf.textGenerationStream({
      model: "google/flan-t5-base",
      inputs: prompt,
      parameters: {
        max_new_tokens: 500,
        temperature: 0.7,
        return_full_text: false,
      },
    });

    for await (const chunk of stream) {
      if (chunk.token.text) {
        yield chunk.token.text;
      }
    }
  } catch (error) {
    console.error("Streaming error:", error);
    yield "Sorry, I couldn't generate a response at this time.";
  }
}
