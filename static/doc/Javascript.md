The **Javascript** operation runs JavaScript code on all the models in input, and gives the models that the code returns.

The code is the body of a function with arguments `input` (an array of models) and `options`. A model is an array of atoms; an atom has `predicate`, `terms` and `str`. The code must `return` an array of models, whose atoms need only `str`:
```javascript
return input.map(model => [...model, {str: `size(${model.length})`}]);
```

The atoms in input are lost if the code does not return them. The code runs apart from the page, for at most 5 seconds (more with **Set Timeout**).

[Open an example](/example/Javascript)

§§§§

Use this operation for what is hard to write in ASP: dates, texts, numeric functions, data in unusual formats. With no code, the input is forwarded. **@preview/Python** does the same with Python.

#### Input

For the input
```asp
p(1,"a",1.5). -q(f(b)).
§
p(2).
```
the argument `input` is
```javascript
[
  [ // model 1
    { predicate: 'p', str: 'p(1,"a",1.5)', terms: [
      { number: 1, str: '1' }, { string: 'a', str: '"a"' }, { number: 1.5, str: '1.5' }
    ] },
    { predicate: 'q', strongly_negated: true, str: '-q(f(b))', terms: [
      { functor: 'f', str: 'f(b)', terms: [ { functor: 'b', terms: [], str: 'b' } ] }
    ] }
  ],
  [ // model 2
    { predicate: 'p', str: 'p(2)', terms: [ { number: 2, str: '2' } ] }
  ]
]
```

Every term has `str`, and one of `number`, `string` (without the quotes) or `functor`. A constant is a `functor` with no `terms`; a tuple has an empty `functor`.

#### Output

Only `str` is read, and it must be an atom, without the final dot. Put strings between double quotes.
The number of models can change: `return [input.flat()];` gives one model with all the atoms, `return [];` gives no model.

Example: the sum of the values of `val/1` in each model.
```javascript
return input.map(model => {
  const sum = model
    .filter(atom => atom.predicate === 'val')
    .reduce((acc, atom) => acc + atom.terms[0].number, 0);
  return [{ str: `total(${sum})` }];
});
```
From `val(3). val(4). § val(10). other(1).` it gives
```asp
total(7).
§
total(10).
```

#### Options of your code

The code can have options, shown as fields above it. ASP Chef asks for them by running the code with `options` equal to `"DESCRIBE"`:
```javascript
if (options === "DESCRIBE") {
  return {
    name: "Multiply",
    doc: "Multiplies the argument of `val/1`.",
    options: ["Factor|number|a number|10"]
  };
}
const factor = Number(options.Factor);
return input.map(model => model
  .filter(atom => atom.predicate === 'val')
  .map(atom => ({ str: `val(${atom.terms[0].number * factor})` })));
```

Each option is a string `NAME|TYPE|PLACEHOLDER|DEFAULT`, and its value is in `options.NAME`. (It is also possible to return only the array of options.)
Values are strings, also for numbers: hence `Number(...)` above. Only `bool` options are `true` or `false`, and are shown as a button.

`TYPE` is one of `bool`, `color`, `date`, `datetime-local`, `email`, `month`, `number`, `password`, `range`, `search`, `tel`, `text`, `time`, `url`, `week`. Any other type is shown as a text.

To use the same code in many recipes as an operation with its own name, see **@config/Register Javascript**.

#### Libraries

The code runs in a web worker: it cannot access the page, nor the libraries of ASP Chef. It has no databases, caches or other workers (`indexedDB`, `caches`, `BroadcastChannel`, `Worker`, `URL.createObjectURL`...), so a library that needs them does not work. It can import modules from the web:
```javascript
const _ = (await import("https://esm.run/lodash")).default;
```
The time to download libraries and data counts for the timeout.

#### Errors

An error stops the recipe, as for the other operations. If it is thrown while the code runs, its line is marked in the code. Other errors:
- `The code returned nothing (is a return statement missing?)`, or which model or atom is not as it must be;
- `"Hello" cannot be the name of a predicate`, or `This is not an atom`: a `str` is not an atom;
- `TIMEOUT 5 seconds`: the code needs more time, or it never ends;
- `Terminated`: the recipe was changed while the code was running.

The result is reused until something changes in the ingredient or above it. If the code reads data from the web, or uses random numbers or the current time, add **Invalidate Cache** above it.
