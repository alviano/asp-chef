The **Set Configuration** operation chooses a ready-made configuration of clingo for the ingredients below it.

The models do not change, only the time needed to find them: use it when a program is slow or ends with a `TIMEOUT`. With **Models to find** set to `1`, another configuration can find another model.

There is no rule to know the best one: for a slow program, try `trendy`, `crafty`, `jumpy` and `handy`, and keep the fastest. The default, `auto`, uses `tweety` for ASP programs.

§§§§

#### Values

- `auto` (default): chosen by the type of the problem; for ASP programs it is `tweety`
- `frumpy`: conservative defaults
- `jumpy`: aggressive defaults
- `tweety`: for ASP problems
- `handy`: for large problems
- `crafty`: for crafted problems, e.g. puzzles
- `trendy`: for industrial problems
- `many`: a set of configurations for parallel solving; here clingo runs with one thread, so it is seldom useful

#### Notes

- It applies to the ingredients below that use clingo, as **Search Models**, **Optimize**, **Union** and **Intersection**. A second **Set Configuration** replaces the first one.
- It has effect on the search only. If the time is spent in grounding (too many instances of the rules), no configuration helps: change the rules.
- **Set SAT Preprocessing**, **Set Transformation of Extended Rules** and **Set Optimization Strategy** change one part of the configuration, and win over it.
- For optimization problems, **Set Optimization Strategy** usually matters more.
