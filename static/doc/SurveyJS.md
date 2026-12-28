The **SurveyJS** operation shows a form, and adds the answers of the user to the model.

The form is described by a JSON of the SurveyJS library, Base64-encoded in an atom of **Predicate** (default `__survey__`): write it with **Encode**. Mustache queries can take questions and choices from the model.

When the user presses **OK**, the answers are added in an atom of **Predicate for the answers** (default `__output__`), as Base64-encoded JSON: read them with **JSON Path Plus**. Before that, nothing is added.

The form is removed from the output, unless **Keep encoded content** is on.

[Open an example](/example/SurveyJS)

§§§§

#### Example

The input has the dishes with their price:
```asp
dish("Lasagne",12). dish("Risotto",14). dish("Parmigiana",11).
```
This content in **Encode**, with predicate `__survey__`, asks how many people there are, and a dish of the model:
```javascript
{{+ separator(", ") }}
{
  elements: [
    { type: "text", name: "guests", title: "How many are you?", inputType: "number", min: 1, isRequired: true },
    {
      type: "radiogroup", name: "dish", title: "Which dish for everybody?", isRequired: true,
      choices: [{{= {{f"{ value: '${D}', text: '${D} (${P} €)' }"}} : dish(D,P) }}],
    },
  ],
}
```
If the answers are 4 and Risotto, the output has the encoding of `{"guests":4,"dish":"Risotto"}`. **JSON Path Plus**, with predicate `__output__`, query `$` and output predicate `order`, gives
```asp
order(guests(4),dish("Risotto")).
```
The answers are in the order in which they were given, and those not given are missing. So, the last ingredient looks for them in both positions:
```asp
% the answers are in the order in which they were given
answer(X) :- order(X,_).
answer(X) :- order(_,X).
bill(G*P) :- answer(guests(G)), answer(dish(D)), dish(D,P).
#show bill/1.
```
With query `$.guests`, instead, there is only the value: `order(4).`

#### Buttons

- **OK** checks the answers (for example, those with `isRequired: true`), and adds them to the output.
- **Clear** removes the answers, also from the output.
- The button **Complete** of the library is hidden. To show it, write `showCompleteButton: true` in the form: it does the same as **OK**.

Initial answers can be in the form, as `data: { guests: 2 }`. They are added to the output only with **OK**.

#### Answers and changes of the input

The answers are stored in the recipe, and so they are also in its links. They are used only for the form they were given to: if the input changes the form, they are ignored, until the same form is back.

#### Options

- **Predicate** (default `__survey__`): its atoms contain the form.
- **Predicate for the answers** (default `__output__`): wraps the answers. If it is empty, they are not added.
- **Expand queries again** (default off): expands also the queries that come from other queries.
- **Keep encoded content** (default off): leaves the form in the output.
- **Model numbers** (default off): writes the number of the model above its form.

Types of questions and settings are in https://surveyjs.io/form-library/documentation/overview. For one number, **Slider** is simpler.
