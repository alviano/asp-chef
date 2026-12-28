The **@DTDL/Query** operation answers questions on a digital twin, written in your language, by means of a language model and ASP.

Put it after **@DTDL/Parse**, whose facts it reads from `__base64__`. Write the question and press **Execute Query**: the language model translates it to ASP rules, the rules run on the facts, and the model explains the result in a few words. You see all three.

It needs a key of OpenRouter, or of the server in **@LLMs/Config**: register it with **@LLMs/Register API Key**.

The answer is only shown, and is not in the output. `__base64__` is removed from it, unless the option `echo` is true; the other atoms stay.

§§§§

#### Questions

- `Find interfaces with writable properties`
- `Show all telemetries with their schemas`
- `Which interfaces can communicate with dtmi:home:Lamp;1?`

The model does not see your digital twin: only the question, the names of the predicates of **@DTDL/Parse**, and then the result of the rules. So write the names as they are in the digital twin, and for an interface its whole `@id`.

The rules can also use `can_communicate(I,J,HOPS)` (up to 5 hops), `relationship_count(I,N)`, `telemetry_count(I,N)`, `property_count(I,N)` and `command_count(I,N)`.

#### Check the answer

Read **Generated ASP Code**: if the rules are not what you asked, the answer is wrong, also if it sounds right.

- *ASP execution error*: the rules have a mistake. Ask again with other words, or use a larger model.
- *No results found for this query*: often a name in the question is not exactly the one of the digital twin.

If the rules are good, copy them in **Search Models** after **@DTDL/Parse**: they need no language model anymore, and their atoms go to the next ingredients. The predicates of the paragraph above are not there: write also their rules.

#### Language model

The default is `qwen/qwen2.5-coder-7b-instruct` on `https://openrouter.ai/api/v1`, with temperature 0. Put **@LLMs/Config** before this ingredient to change them.

#### Options

- `predicate` (default `__base64__`): the predicate of the facts.
- `predicate_config` (default `__llms_config__`): the predicate of **@LLMs/Config**.
- `echo` (default false): keep the facts in the output.

They have no field in the ingredient. The buttons **JSON** and **YAML** download the question, the rules, the result and the answer.

Without a language model, use **@DTDL/Analysis** for the usual measures, and **@DTDL/Debug** for the mistakes.
