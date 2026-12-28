The **@dumbo/Pasta** operation computes the probability of a query in a program with probabilistic facts, using the [PASTA](https://github.com/damianoazzolini/pasta) solver.

The program is the Base64-encoded text in `__program__` (use **Encode**), with facts as `0.2::fail(s1).` and one `query(...)`. The result is an atom `__bounds__(LOWER, UPPER)`, with the smallest and the largest probability, added to the atoms in input.
Set **Multiplier** to 100 to have integer percentages, which are easier to use in ASP. With 0, the default, they are `real("0.28")`.

It needs the server of [ASP Chef CLI](https://github.com/alviano/asp-chef-cli) (`python -m asp_chef_cli server`), at the address in **Server** of the options of ASP Chef. The command `pastasolver` must be installed there.

§§§§

#### Example

A sensor breaks with probability 20%. Its channel loses a packet with probability 10%. A reading is missed in both cases. What is the probability to miss a reading?

Write this program in an **Encode** ingredient with `__program__` as **Predicate**:
```asp
0.2::hw_fail(s1).
0.1::drop(c1).

connected(s1, c1).

missed_reading(Sensor) :- hw_fail(Sensor).
missed_reading(Sensor) :- drop(Channel), connected(Sensor, Channel).

query(missed_reading(s1)).
```

With **@dumbo/Pasta** below, and 100 as **Multiplier**, the output is
```asp
__bounds__(28,28).
```
that is 28%: 1 - 0.8 × 0.9. With 0 as **Multiplier**, it is
```asp
__bounds__(real("0.28"),real("0.28")).
```
The two numbers are different when the probabilistic facts can lead to several answer sets, and the query is true only in some of them.

#### Data from the input

The atoms in input are not part of the program: write them in the text with Mustache queries, and add **Expand Mustache Queries** (**Predicate** `__program__`, **Expand queries again** on) between **Encode** and **@dumbo/Pasta**.

For the input
```asp
sensor(s1). channel(c1). connected(s1, c1). query(missed_reading(s1)).
```
the program becomes
```asp
{{= {{f"0.2::hw_fail(${Sensor})."}} : sensor(Sensor) }}
{{= {{f"0.1::drop(${Channel})."}} : channel(Channel) }}
{{= {{f"connected(${Sensor}, ${Channel})."}} : connected(Sensor, Channel) }}

missed_reading(Sensor) :- hw_fail(Sensor).
missed_reading(Sensor) :- drop(Channel), connected(Sensor, Channel).

{{= {{f"query(${X})."}} : query(X) }}
```

#### Options

- **Program** (default `__program__`): the predicate with the program. If there are several atoms, their texts are joined.
- **Echo** (default off): keeps the atoms of the program in the output.
- **Output** (default `__bounds__`): the predicate of the result.
- **Multiplier** (default 0): the bounds are multiplied by this number, at most 1000000, and rounded to integers. 0 leaves them as they are.

#### Errors

`Could not parse output from PASTA solver` means that the solver gave no result: a mistake in the program, more than 5 seconds (use **Set Timeout** above for more), or a solver that cannot start on the server.
