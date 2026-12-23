The **@dumbo/Expand Global Variables** operation can be used to expand _global safe variables_ of rules in the program stored in `__program__`.

**Attention!** This operation works with one input part.

§§§§

This operation rewrites an ASP program by replacing _global safe variables_ of its rules with the values they can take, so that the rules are partially grounded.

#### How it works

The program is decoded from the (Base64-encoded) atoms of predicate `__program__` (field **Program**) and shown by the ingredient, which asks the Dumbo server for the global safe variables of each rule.
Rules with such variables are listed (**Rule #1**, **Rule #2**, ...) with a button for each variable: click a button to select (or unselect) the variable for expansion.
The button **Clear expanded variables** unselects all variables.

The program and the selected variables are sent to the endpoint `expand-global-safe-variables/` of the Dumbo server (the server URL is set in the **Server** field of the **Options** dialog of ASP Chef).
The atoms of `__program__` are replaced by the rewritten program (Base64-encoded); the other atoms are forwarded unchanged.

#### Herbrand Base

The field **Herbrand base** (empty by default) can name a predicate containing a Base64-encoded Herbrand base (e.g., produced by **@dumbo/Herbrand Base**), which is sent to the server together with the program.
The atoms of this predicate are forwarded to the next ingredient.

#### Use Cases

*   **Grounding control**: Expanding a variable that ranges over few values splits a rule into simpler rules, which may help the grounder or the solver.
*   **Inspection**: Looking at the instantiations of a rule for some of its variables.
