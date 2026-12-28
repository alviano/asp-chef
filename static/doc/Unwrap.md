The **Unwrap** operation takes atoms out of a predicate: `__atom__(person(ann))` becomes `person(ann)`.

It is the inverse of **Wrap**. The name `__atom__` can be changed, so that atoms chosen by rules can be taken out, as those in `chosen(ATOM)`.

**All the other atoms are dropped**, including those of the same predicate with a number of arguments other than one.

[Open an example](/example/Wrap)

§§§§

#### Example

The model
```asp
__atom__(person(ann)). __atom__(rain). __atom__(a,b). city(rome).
```
becomes
```asp
person(ann).
rain.
```

If the argument is not an atom, the result is a term: `__atom__(3)` gives `3`. The next ingredients that run clingo do not accept it as a fact, and fail with `expected a comparison but got '.'`.

To keep also the other atoms, **Store** the models before this ingredient, and add them again with **Restore**; or use a rule for each predicate in **Search Models**, as `person(X) :- __atom__(person(X)).`
