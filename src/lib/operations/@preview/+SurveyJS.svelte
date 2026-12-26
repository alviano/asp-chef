<script>
    import {Model} from "survey-core";
    import "survey-js-ui";
    import "survey-core/survey-core.min.css";
    import {onMount} from "svelte";
    import {Button} from "$lib/ui";
    import {view_errors} from "$lib/view_errors.svelte";
    import {expand_configuration} from "$lib/view_template";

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
        try {
            const configuration = await expand_configuration('SurveyJS', {part, index, configuration_atom, multistage});
            if (configuration === undefined) return;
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
