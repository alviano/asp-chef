// The model of the local assistant: it runs in the service worker, one for all the pages of the browser. This page
// and the worker tell each other what is going on in a channel; the worker answers only when it is awake.
import {resolve} from "$app/paths";
import {CreateServiceWorkerMLCEngine, prebuiltAppConfig, type ServiceWorkerMLCEngine} from "@mlc-ai/web-llm";
import {get, writable} from "svelte/store";
import {NO_GPU, f32_version} from "./local_model_errors";

export const available_models = prebuiltAppConfig.model_list.map(({model_id}) => model_id);

export const kitchenState = writable({
    activeModel: null as string | null,
    contextSize: null as number | null,
    isBusy: false,
    isLoading: false,
    progressText: "",
    progress: 0,
});
type State = typeof kitchenState extends {subscribe: (run: (value: infer T) => void) => unknown} ? T : never;

let engine: ServiceWorkerMLCEngine | null = null;
let working = false;        // this page is loading a model or generating an answer
let answered: (() => void) | undefined;
const channel = typeof window === "undefined" ? undefined : new BroadcastChannel("kitchen_state_channel");

if (channel) {
    channel.onmessage = ({data}) => {
        if (data?.type === "KITCHEN_STATE_UPDATE") {
            answered?.();
            answered = undefined;
            // this page knows better what it is doing: the worker could have been sleeping
            kitchenState.update(state => ({...data.state, contextSize: data.state.contextSize ?? null,
                ...(working ? {isLoading: state.isLoading, isBusy: state.isBusy, progress: state.progress, progressText: state.progressText} : {})}));
        }
    };
    // otherwise the other pages, and this one when it is opened again, would wait for a model that nobody is loading
    window.addEventListener("pagehide", () => {
        if (working) {
            engine?.interruptGenerate();
            mutate_kitchen({isBusy: false, isLoading: false});
        }
    });
}

/** Change the state here and, if the worker is awake, for the other pages. */
export function mutate_kitchen(payload: Partial<State>) {
    kitchenState.update(state => ({...state, ...payload}));
    channel?.postMessage({type: "KITCHEN_MUTATE_STATE", payload});
}

/** Send a request to the worker: whether it answered (with its state) within `ms`. */
function ask_worker(type: string, ms: number): Promise<boolean> {
    return new Promise(done => {
        answered = () => done(true);
        setTimeout(() => done(false), ms);
        channel?.postMessage({type});
    });
}

/** Register the service worker and wait until it answers. The browser stops it when it is not used: a message starts it. */
export async function wake_worker() {
    if (!("serviceWorker" in navigator)) {
        throw new Error("This browser cannot keep the model in memory: service workers are off (e.g., in a private window).");
    }
    await navigator.serviceWorker.register(`${resolve("/")}service-worker.js`, {type: "module"});
    const registration = await navigator.serviceWorker.ready;
    for (let attempt = 0; attempt < 40; attempt++) {
        registration.active?.postMessage({kind: "keepAlive", uuid: crypto.randomUUID()});     // of web-llm: it wakes the worker
        if (await ask_worker("KITCHEN_REQUEST_STATE", 250)) {
            return;
        }
    }
    throw new Error("The service worker of the assistant does not answer: press the button to reset it.");
}

/** Whether the GPU can run `model`: what is wrong otherwise, and the version of the model to use instead. */
export async function check_gpu(model: string | undefined): Promise<{message: string, instead?: string} | undefined> {
    const adapter = await navigator.gpu?.requestAdapter().catch((): null => null);
    if (!adapter) {
        return {message: NO_GPU};
    }
    const record = prebuiltAppConfig.model_list.find(({model_id}) => model_id === model);
    if (record && (record.required_features?.includes("shader-f16") || /f16/.test(record.model_id)) && !adapter.features.has("shader-f16")) {
        const instead = f32_version(record.model_id, available_models);
        return {
            message: `This computer cannot run ${model}: it needs 16-bit numbers on the GPU.${instead ? "" : " Choose a model with f32 in its name."}`,
            instead,
        };
    }
}

/** The context to ask for: models made for a small one keep it. */
export function context_size_of(model: string, wanted: number): number {
    const own = prebuiltAppConfig.model_list.find(({model_id}) => model_id === model)?.overrides?.context_window_size ?? 4096;
    return own < 4096 ? own : wanted;
}

/** Load a model, from scratch also if it is the one in use (it could have been lost with the GPU). */
export async function load(model: string, context_size: number) {
    working = true;
    mutate_kitchen({isLoading: true, progress: 0, progressText: "Starting the assistant..."});
    try {
        await wake_worker();
        mutate_kitchen({isLoading: true, activeModel: null});     // now the worker knows it, and tells the other pages
        if (engine) {      // otherwise web-llm answers that the model is already there, also if the GPU lost it
            const stuck = await engine.unload().then(() => false, () => true);     // e.g., after the loss of the GPU
            if (stuck && !await ask_worker("KITCHEN_NEW_ENGINE", 5000)) {
                throw new Error("The model that was lost cannot be removed from memory: press the button to reset the service worker.");
            }
        }
        engine = await CreateServiceWorkerMLCEngine(model, {
            initProgressCallback: progress => mutate_kitchen({
                progress: Math.round((progress?.progress ?? 0) * 100),
                progressText: progress?.text ?? "",
            }),
        }, {context_window_size: context_size});
        mutate_kitchen({activeModel: model, contextSize: context_size});
    } finally {
        working = false;
        mutate_kitchen({isLoading: false});
    }
}

/** The engine with the active model: it can have been loaded before this page was opened, or by another one. */
export async function connect(): Promise<ServiceWorkerMLCEngine> {
    if (!engine) {
        const {activeModel, contextSize} = get(kitchenState);
        engine = await CreateServiceWorkerMLCEngine(activeModel, undefined, contextSize ? {context_window_size: contextSize} : undefined);
    }
    return engine;
}

export function start_answer() {
    working = true;
    mutate_kitchen({isBusy: true});
}

export function end_answer(lost = false) {
    working = false;
    mutate_kitchen({isBusy: false, ...(lost ? {activeModel: null} : {})});
}

export function interrupt() {
    engine?.interruptGenerate();
}
