import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";
import {REMOTE_SYSTEM_PROMPT, common_extra_options} from "./ai_assistant_options";

export const operation = "@preview/@LLMs/Remote AI Assistant";

export const default_extra_options = {
    system_prompt: Option(REMOTE_SYSTEM_PROMPT,"System prompt for the remote assistant","string"),
    server_type: Option("Groq", "Server type (Groq, OpenAI, Ollama, OpenRouter)", "string"),
    server: Option("https://api.groq.com/openai/v1", "The LLM server URL", "string"),
    endpoint: Option("chat/completions", "API endpoint", "string"),
    model: Option("openai/gpt-oss-120b", "Model ID", "string"),
    ...common_extra_options(),
    temperature: Option(20, "Temperature (0-100, rescaled to the range of the server)", "number"),
    max_tokens: Option(4096, "Maximum output tokens, with those of the reasoning", "number"),
    thinking: Option(false, "Let the model think before it answers: slower, and it can use all the tokens of the answer", "boolean"),
    send_data: Option(false, "Send also the input of the recipe and the models that arrive to the server", "boolean"),
};

/** The input is unchanged: the assistant (in the UI) chats about it. */
export async function apply(input: Model[], _options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    await context.show(input);
    return input;
}
