The **Set Timeout** operation sets how many seconds clingo, MiniZinc, SWI Prolog, Javascript and Python can run in the ingredients below it.

Without it, the limit is 5 seconds. A new ingredient starts with 30 seconds: move the sliders for seconds, minutes and hours.

The limit is for each run, not for the whole recipe: an ingredient that solves ten models can take ten times as long. A run that takes longer is stopped, with the error `TIMEOUT 30 seconds`.

§§§§

#### When the time ends

The program is stopped and the recipe stops at that ingredient, with an error. The models already found by that run are lost. The button **Go on without the models that failed**, in the error, lets the recipe continue with the other models.

The loading of clingo, MiniZinc, SWI Prolog or Python does not count.

#### Notes

- It applies to the ingredients below it. Another **Set Timeout** changes the limit again: use a high limit for one hard ingredient, and a low one after it.
- While you write new rules, a low limit shows early that something is wrong, e.g. a program that has no end.
- Before a very high limit, look for a better program: fewer instances of the rules, constraints that remove symmetric solutions, or another **Set Configuration**.
- The limit is also sent to the solvers of **@dumbo/Casper**, **@dumbo/Pasta** and **@dumbo/PyQASP**.
