import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";
import {LOCAL_SYSTEM_PROMPT, common_extra_options} from "./ai_assistant_options";

export const operation = "@preview/@LLMs/Local AI Assistant";

export const default_extra_options = {
    system_prompt: Option(LOCAL_SYSTEM_PROMPT, "System prompt for the local LLM", "string"),
    model: Option("Qwen3-1.7B-q4f16_1-MLC", "The model ID to use", "string"),
    ...common_extra_options(),
    repetition_penalty: Option(1.1, "Repetition penalty", "number"),
    top_p: Option(0.95, "Top P (nucleus sampling)", "number"),
};

/** The input is unchanged: the assistant (in the UI) chats about it. */
export async function apply(input: Model[], _options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    await context.show(input);
    return input;
}
