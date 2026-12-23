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
    ...common_extra_options()
};

/** The input is unchanged: the assistant (in the UI) chats about it. */
export async function apply(input: Model[], _options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    await context.show(input);
    return input;
}
