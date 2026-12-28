The **@dumbo/SDL** operation translates a program written in SDL (Structured Declarative Language) into ASP, or into MiniZinc.

SDL has records with named fields, and statements as `guess`, `deny` and `define`. The program is the Base64-encoded text in `__program__` (use **Encode**); the translation takes its place. It is not solved here: add **Search Models** with `__program__` as **Decode predicate** or, with the option **MiniZinc** on, a **MiniZinc** ingredient.

It needs the server of [ASP Chef CLI](https://github.com/alviano/asp-chef-cli) (`python -m asp_chef_cli server`), at the address in **Server** of the options of ASP Chef. The [SDL compiler](https://github.com/dodaro/SDL) must be installed there.

§§§§

#### Example: cabs and customers

Each customer has one cab, and a cab has at most one customer:
```text
record Cab: id: int, driver: str;
record Customer: id: int, name: str;
record Assign: customer: Customer, cab: Cab;

guess from Customer exactly 1
  Assign from Cab
  where Assign.customer == Customer and Assign.cab == Cab;

deny from Cab having
  count { Assign.customer from Assign where Assign.cab == Cab } > 1;
```

The translation is
```asp
{assign(customer(X1, X2), cab(X3, X4)) : cab(X5, X6), customer(X1, X2)==customer(X7, X8), cab(X3, X4)==cab(X5, X6)} = 1 :- customer(X7, X8).
 :- cab(X1, X2); #count{customer(X3, X4) : assign(customer(X3, X4), cab(X5, X6)), cab(X5, X6)==cab(X1, X2)} > 1.
```
This is how **Output Encoded Content** shows it, with **Readable names** on: the real names of the variables are very long.

A record is a predicate with the first letter in lowercase, and its fields in order. So the data are
```asp
cab(1,"Ada"). cab(2,"Bob"). customer(1,"Carl"). customer(2,"Dora").
```
and **Search Models** gives two models with all of them (0 as **Models to find**, **Error if the number differs** off). This is one of them:
```asp
assign(customer(1,"Carl"),cab(2,"Bob")).
assign(customer(2,"Dora"),cab(1,"Ada")).
```

#### Example: Hamiltonian cycle

`define` gives rules, also recursive ones, and `not` is the negation of ASP. `as` gives a name to a record that is used twice:
```text
record Node: id: int;
record Arc: first: Node, second: Node;
record InCycle: first: Node, second: Node;
record Reached: node: Node;
record Start: node: Node;

guess from Node exactly 1
  InCycle from Arc
  where InCycle.first == Node and InCycle.second == Arc.second and Arc.first == Node;

deny from Node
  having count { InCycle.first from InCycle where Node == InCycle.second } != 1;

define Reached from Start where Start.node == Reached.node;
define Reached as r1 from Reached as r2, InCycle
  where r2.node == InCycle.first and r1.node == InCycle.second;

deny from Node, not Reached where Node == Reached.node;
```

The two `define` become
```asp
reached(node(X1)) :- start(node(X2)); node(X2)==node(X1).
reached(node(X1)) :- reached(node(X2)); inCycle(node(X3), node(X4)); node(X2)==node(X3); node(X1)==node(X4).
```
The fields that are records are nested: `arc(node(1),node(2)).`, `start(node(1)).`
In the `guess`, `Arc.first == Node` is needed: without it, each node could take the end of any arc.

#### MiniZinc

With **MiniZinc** on (default off), the data must be in the SDL program, because the size of the arrays must be known:
```text
record Node: id: int;
record Color: value: str;
record Assign: node: Node, color: Color;

define Node where Node.id == 1;
define Node where Node.id == 2;
define Color where Color.value == "red";
define Color where Color.value == "blue";

guess from Node exactly 1
  Assign from Color
  where Assign.node == Node and Assign.color == Color;
```
Without the facts, as in the examples above, the translation fails with a `Domain error`.

#### Errors

A mistake in the SDL program does not stop this ingredient: its message (`Parsing error: ...`) takes the place of the translation, and the error comes from the ingredient below, as a strange syntax error. Use **Output Encoded Content** to read the message.
