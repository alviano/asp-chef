<script>
    import {Model} from "survey-core";
    import "survey-js-ui";
    import "survey-core/survey-core.min.css";
    import {Utils} from "$lib/utils.js";
    import {Base64} from "js-base64";
    import {onMount} from "svelte";
    import {Button} from "$lib/ui";
    import {view_errors} from "$lib/view_errors.svelte";

    let {
        part,
        index,
        configuration_atom,
        multistage,
        data,
        on_ok = (_data) => {},
        on_clear = (_data) => {}
    } = $props();

    const report_error = view_errors(() => index);

    let survey_container = $state.raw();
    let survey = $state();

    onMount(async () => {
        let atom = configuration_atom;
        
        if (atom.terms.length !== 1) {
            Utils.snackbar(`Unexpected predicate ${atom.predicate}/${atom.terms.length} in #${index + 1}. SurveyJS`, {color: 'warning'});
            return;
        }
        atom = atom.terms[0];
        if (atom.string === undefined) {
            Utils.snackbar(`Unexpected non-string argument in #${index + 1}. SurveyJS`, {color: 'warning'});
            return;
        }

        try {
            const content = Base64.decode(atom.string);
            const expanded_content = await Utils.expand_mustache_queries(part, content, index, multistage);
            const configuration = await Utils.parse_relaxed_json(expanded_content);
            survey = new Model(configuration);
            if (data) {
                survey.data = data;
            }
            else if (configuration.data) {
                survey.data = configuration.data;
            }
            if (configuration.showCompleteButton === undefined) {
                survey.showCompleteButton = false;
            }
            survey.render(survey_container);

            //survey.onValueChanged.add(sender => {
                //on_value_change(sender.data);
            //});
            // survey.applyTheme(LayeredDarkPanelless);
            // survey.onValueChanged.add(sender => {
            //     if (survey.validate()) {
            //         on_data_change(sender.data);
            //     }
            // })
        } catch (err) {
            report_error(err);
        }
    });
</script>

<div class="survey-container paper" data-theme="chef" bind:this={survey_container}></div>
<Button class="inputButton" onclick={() => { if (survey.validate()) on_ok(survey.data) } }>OK</Button>
<Button class="inputButton" onclick={() => { on_clear(); }}>Clear</Button>
