<script module>
	import { Option, Recipe } from '$lib/recipe';

	const operation = '@DTDL/Query';
	export const default_extra_options = {
		predicate: Option("__base64__", "Predicate containing the natural language query (a Base64-encoded string)", "predicate_name"),
		predicate_config: Option("__llms_config__", "Predicate containing the LLMs configuration (a Base64-encoded string)", "predicate_name"),
		echo: Option(false, "Whether to keep the query atoms in the output", "boolean")
	};
	const listeners = new Map();

	Recipe.register_operation_type(operation, async (input, options, index, id) => {
		try {
			await listeners.get(id)(input);
		} catch (error) {
			/* component not mounted, possibly because of headless mode */
		}
		return options.echo
			? input
			: input.map((model) => model.filter((atom) => atom.predicate !== options.predicate));
	});
</script>

<script>
	import Operation from '$lib/Operation.svelte';
	import { onMount, onDestroy } from 'svelte';
	import QueryView from './+Query.svelte';

	let {
		id,
		options = $bindable(),
		index,
		add_to_recipe,
		keybinding
	} = $props();

	let inputData = $state.raw([]);

	onMount(() => {
		listeners.set(id, (input) => {
			inputData = input;
		});
	});

	onDestroy(() => {
		listeners.set(id, null);
	});
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
	{#snippet output()}
		<div >
			{#key inputData}
				<QueryView {id} {inputData} bind:options {index} />
			{/key}
		</div>
	{/snippet}
</Operation>
