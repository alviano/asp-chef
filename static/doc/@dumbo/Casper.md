The **@dumbo/Casper** operation finds the answer sets of a program with quantifiers, using the [Casper](https://github.com/ndria00/Casper) solver.

The program is divided in parts by the comments `%@exists`, `%@forall` and `%@constraint`. The program is the Base64-encoded text in `__program__` (use **Encode**). Each answer set is a model in output, with also the atoms in input. By default there is only one: turn on **Enumerate** to have all of them.

It needs the server of [ASP Chef CLI](https://github.com/alviano/asp-chef-cli) (`python -m asp_chef_cli server`), at the address in **Server** of the options of ASP Chef. The command `casper` must be installed there.

§§§§

#### Example

A web server can be attacked in three ways: `brute_force`, `sqli` and `phishing`. Three defenses are available: `rate_limit` stops the first attack, `waf` the second, `zero_trust` the first and the third.
The attackers never use all the three attacks at once, because they would be discovered.
Which sets of defenses make the server secure, whatever the attackers do?

Write this program in an **Encode** ingredient with `__program__` as **Predicate**:
```asp
%@exists
defense(Defense) :- mitigates(Defense, Attack), not nDefense(Defense).
nDefense(Defense) :- mitigates(Defense, Attack), not defense(Defense).

mitigates(rate_limit, brute_force).
mitigates(waf, sqli).
mitigates(zero_trust, brute_force).
mitigates(zero_trust, phishing).

mitigated(Attack) :- defense(Defense), mitigates(Defense, Attack).

%@forall
attack(Attack) :- mitigates(Defense, Attack), not nAttack(Attack).
nAttack(Attack) :- mitigates(Defense, Attack), not attack(Attack).

% not all of them
:- attack(brute_force), attack(sqli), attack(phishing).

%@constraint
:- attack(X), not mitigated(X).
```

The program says: *there is* a set of defenses such that, *for all* sets of attacks, the constraint holds.
Add **@dumbo/Casper** with **Enumerate** on, and **Select Predicates** for `defense`. The output is
```asp
defense(rate_limit).
defense(waf).
defense(zero_trust).
§
defense(waf).
defense(zero_trust).
```

#### Data from the input

The atoms in input are not part of the program: write them in the text with Mustache queries, and add **Expand Mustache Queries** (**Predicate** `__program__`, **Expand queries again** on) between **Encode** and **@dumbo/Casper**.

With the four facts `mitigates/2` in the input, and also
```asp
soc_trigger(1, brute_force). soc_trigger(1, sqli). soc_trigger(1, phishing).
```
these lines of the program take the place of the facts and of the constraint on the attacks:
```asp
{{= @string_concat(mitigates(Defense, Attack), ".") : mitigates(Defense, Attack) }}

{{= {{f":- {{
    #show (Attack,) : soc_trigger(${ID}, Attack).
    #show prefix("attack(").
    #show suffix(")").
    #show separator(", ").
  }}."}} : soc_trigger(ID, _) }}
```

#### Options

- **Program** (default `__program__`): the predicate with the program. If there are several atoms, their texts are joined.
- **Echo** (default off): keeps the atoms of the program in the output.
- **Enumerate** (default off): all the answer sets, not only one.

#### If there is no model

There is no model if the program has no answer set, but also if none is found in time: the solver is stopped after 5 seconds, or the time given with **Set Timeout** above. If `casper` cannot start on the server, the error is `Casper cannot start on the server`: try the command in a terminal. (Up to version 0.5.6 of ASP Chef CLI, there is no model and no error.)

**@dumbo/PyQASP** solves the same problems, with another solver.
