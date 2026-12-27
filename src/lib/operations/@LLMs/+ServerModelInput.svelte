<script lang="ts">
    // The model of a server: its list is asked when the field is opened, not when a recipe arrives.
    import {Utils} from "$lib/utils";
    import {onDestroy} from "svelte";
    import {LLMs} from "./llms";
    import {is_listed, is_open, list_models} from "./server_models";
    import ModelInput from "./+ModelInput.svelte";

    interface Props {
        value: string;
        server: string;
        endpoint: string;
        onchoose: (model: string) => void;
        disabled?: boolean;
        placeholder?: string;
        testid?: string;
        unlisted?: string[];        // the models of the server, if the one in use is not there
    }

    let {value, server, endpoint, onchoose, disabled, placeholder, testid, unlisted = $bindable()}: Props = $props();

    let list = $state.raw<{of: string, models: string[], note?: string, enable?: boolean}>();
    const target = $derived(`${server} ${endpoint}`);
    const shown = $derived(list?.of === target ? list : undefined);     // not the one of another server

    let field: ModelInput;
    let open = $state.raw(false);
    const problem = $derived(!open && shown?.models.length > 0 && !is_listed(value, shown.models) ? shown.models : undefined);     // not while it is written
    $effect(() => { unlisted = problem; });

    /** After the user changed something, or sends a question: a recipe that is only opened does not contact its server. */
    export async function check() {
        if (LLMs.api_keys_in_session_storage()[server] || is_open({server})) {
            await load();
        }
    }

    export function go() {
        field.go();
    }

    $effect(() => {
        window.addEventListener(LLMs.API_KEYS_CHANGED, check);
        return () => window.removeEventListener(LLMs.API_KEYS_CHANGED, check);
    });

    // the server is being written
    let waiting: ReturnType<typeof setTimeout>;
    let checked: string | undefined;
    $effect(() => {
        const now = target;
        if (checked !== undefined && checked !== now) {
            clearTimeout(waiting);
            waiting = setTimeout(check, 600);
        }
        checked = now;
    });
    onDestroy(() => clearTimeout(waiting));

    async function load(enable = false) {
        const of = target;
        const show = (models: string[], more = {}) => { if (of === target) list = {of, models, ...more}; };
        const saved = LLMs.has_api_key(server);
        if (!saved && !is_open({server})) {
            return show([], {note: 'The models are listed here when the key of the server is registered.'});
        }
        const in_session = !!LLMs.api_keys_in_session_storage()[server];
        if (saved && !in_session && !enable) {
            return show([], {enable: true});        // the user is asked before the key is used
        }
        if (!shown?.models.length) {
            show([], {note: 'Asking the server...'});
        }
        try {
            show(await list_models({server, endpoint}, saved ? await LLMs.access_api_key(server, Utils.ask) : undefined));
        } catch (error) {
            show([], {note: error instanceof Error ? error.message : String(error)});
        }
    }
</script>

<ModelInput bind:this={field} bind:open invalid={problem !== undefined} {value} models={shown?.models ?? []} {onchoose} free {disabled} {placeholder} {testid} note={shown?.note}
            action={shown?.enable ? {text: 'Show the models, with the saved key', run: () => load(true)} : undefined} onopen={() => load()} />
