<script>
    import {Model} from "survey-core";
    import "survey-js-ui";
    import "survey-core/survey-core.min.css";
    import {onMount} from "svelte";
    import {Button} from "$lib/ui";
    import {view_errors} from "$lib/view_errors.svelte";
    import {expand_template} from "$lib/view_template";
    import {Utils} from "$lib/utils";
    import {fingerprint} from "./SurveyJS.logic";

    let {
        part,
        index,
        configuration_atom,
        multistage,
        stored,     // the answers, and the fingerprint of the survey they were given to
        on_ok = (_data, _survey) => {},
        on_clear = () => {}
    } = $props();

    const report_error = view_errors(() => index);

    let survey_container = $state.raw();
    let survey = $state.raw();
    let survey_fingerprint;
    let initial_data;

    function clear() {
        survey?.clear();
        if (survey && initial_data) {
            survey.data = initial_data;
        }
        on_clear();
    }

    onMount(async () => {
        try {
            const text = await expand_template('SurveyJS', {part, index, configuration_atom, multistage});
            if (text === undefined) return;
            survey_fingerprint = fingerprint(text);
            const configuration = await Utils.parse_relaxed_json(text);
            survey = new Model(configuration);
            initial_data = configuration.data;
            if (stored && (stored.survey === null || stored.survey === survey_fingerprint)) {
                survey.data = stored.answers;
            }
            else if (initial_data) {
                survey.data = initial_data;
            }
            if (configuration.showCompleteButton === undefined) {
                survey.showCompleteButton = false;
            }
            survey.onComplete.add(sender => on_ok(sender.data, survey_fingerprint));    // the button of the survey, if shown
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
<Button class="inputButton" onclick={() => { if (survey?.validate()) on_ok(survey.data, survey_fingerprint); } }>OK</Button>
<Button class="inputButton" onclick={clear}>Clear</Button>
