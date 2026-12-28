The **Slider** operation adds to each model an atom with the integer chosen on a slider.

With the default options, the atom is `__slider__(1).`, and the slider goes from 1 to 10. When you move it, the recipe runs again: the next ingredients can use the number, for example as a limit in **Search Models**.

**Minimum** and **Maximum** are numbers, or names of predicates: with a predicate, the range is given by the first arguments of its atoms, in all the models in input.

[Open an example](/example/Slider)

§§§§

#### Example

The input has things with their price:
```asp
price(89,"tent"). price(35,"sleeping bag"). price(18,"torch"). price(64,"stove"). price(12,"rope"). price(120,"rucksack").
```
A slider with **Predicate for the value** `budget`, and `price` as **Minimum** and **Maximum**, goes from 12 to 120. After it, **Search Models** uses the number:
```asp
affordable(X,P) :- price(P,X), budget(B), P <= B.
#show affordable/2.
```
With the slider on 50, the output is
```asp
affordable("sleeping bag",35).
affordable("torch",18).
affordable("rope",12).
```

#### Options

- **Label** (default empty): shown, with the value and some buttons, only if the ingredient is read-only, as in a page for other people.
- **Minimum** (default 1) and **Maximum** (default 10): numbers, or predicates whose first argument is a number.
- **Predicate for the value** (default `__slider__`): wraps the number.

The value is shown when the pointer is on the slider. It is stored in the recipe (option `value`, default 1), so a link to the recipe opens with the same value.

#### Notes

- If the range changes with the input, the stored value may be out of it, until you move the slider.
- The predicate of the range must have an atom in input: with no atoms, there is no range.

For more fields, or for texts, use **SurveyJS**.
