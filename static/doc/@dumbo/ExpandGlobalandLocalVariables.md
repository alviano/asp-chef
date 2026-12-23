The **@dumbo/Expand Global and Local Variables** operation can be used to expand _global and local variables_ in the program stored in `__program__`.

§§§§

This operation rewrites an ASP program by expanding its variables, both the global variables of the rules and the local variables (e.g., those occurring in aggregates and conditional literals).
Contrary to **@dumbo/Expand Global Variables**, there is nothing to select: all variables are expanded.

#### How it works

For each input model, the program is decoded from the (Base64-encoded) atoms of predicate `__program__` (field **Program**) and sent to the endpoint `expand-global-and-local-variables/` of the Dumbo server (the server URL is set in the **Server** field of the **Options** dialog of ASP Chef).
The atoms of `__program__` are replaced by the rewritten program (Base64-encoded); the other atoms of the model are forwarded unchanged.

#### Use Case

Obtaining a (partially) ground version of a program, for example to inspect how rules are instantiated, or to process it with tools that do not support variables.
