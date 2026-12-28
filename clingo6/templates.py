"""Writes the templates of dumbo-asp for ASP Chef, and what its expansion must give (for src/lib/clingo.templates.test.ts).

    PYTHONPATH=<folder of dumbo-asp> python clingo6/templates.py

It needs also clingo-dl, clingcon and clingo-lpx, for the answer sets of the templates on them.
Run it when dumbo-asp changes its templates. The rules of a template are already expanded: each one is enough by itself.
"""
import gzip
import json
import tomllib
from pathlib import Path

import clingo
import dumbo_asp
from dumbo_asp.primitives import theories
from dumbo_asp.primitives.programs import SymbolicProgram
from dumbo_asp.primitives.templates import Template

LIB = Path(__file__).parent.parent / "src" / "lib"


def string(text: str) -> str:
    return str(clingo.String(text))


def block(template: Template) -> str:
    """The template as clingo6/templates.cc reads it: with the id of its static predicates, and its interface."""
    lines = [f"__template__({string(str(template.name))}).", f"__static_id__({string(template.static_id)})."]
    lines += ["__shared_costs__."] if template.shared_costs else []
    lines += [f"__theory__({', '.join([theory, *map(string, template.theory_options)])})." for theory in template.theories]
    lines += [f"__{x.role}__({x.name},{x.arity},{string(x.description)}{',optional' if x.optional else ''})."
              for x in template.metadata.interface]
    return "\n".join([*lines, *(str(rule) for rule in template.program), "__end__."])


def expansion(program: str) -> list[str]:
    rules, _, _ = Template.expand_program_with_theories(SymbolicProgram.parse(program), prefix="t")
    return [str(rule) for rule in rules]


templates = {name: Template.core_template(name) for name in Template.core_template_names()}
version = tomllib.loads((Path(dumbo_asp.__file__).parent.parent / "pyproject.toml").read_text())
version = version.get("project", version.get("tool", {}).get("poetry", {}))["version"]
library = {"dumbo_asp": version, "templates": {
    name: {"topic": x.metadata.topic, "documentation": x.documentation, "example": x.metadata.example,
           "predicates": sorted(f"{p.name}/{p.arity}" for p in x.predicates()), "text": block(x)}
    for name, x in templates.items()}}
(LIB / "clingo6" / "templates.json").write_text(json.dumps(library, indent=1, ensure_ascii=False) + "\n")

MAX_MODELS = 2000


def answers(program: str, rules: list[str]) -> dict | None:
    """The answer sets (the optimal ones, if there are costs) on the predicates that are not local, and their cost. The
    values of the variables of a theory are the atoms __value__(Variable,Value)."""
    text = "\n".join(rules)
    if "#external __query" in text or "__max_steps__" in text or "#program" in text:
        return None     # grounded step by step
    _, names, options = Template.expand_program_with_theories(SymbolicProgram.parse(program), prefix="t")
    if names not in [(), ("dl",), ("clingcon",), ("lpx",)] or ("&" in text and not names):
        return None     # for a solver that is not in ASP Chef
    control = clingo.Control([f"--models={MAX_MODELS + 1}", "--opt-mode=optN", "--warn=none"])
    theory = theories.load_theory(names[0]) if names else None
    if theory:
        theories.configure(theory, names[0], options)
        theory.register(control)
    theories.add_program(control, theory, text)
    control.ground([("base", [])])
    if theory:
        theory.prepare(control)
    found = []
    with control.solve(yield_=True) as handle:
        for model in handle:
            if model.cost and not model.optimality_proven:
                continue
            values = theories.value_atoms(theory, model) if theory else ()
            atoms = [x for x in map(str, model.symbols(shown=True)) if not x.lstrip("-").startswith("__")]
            found.append((sorted([*atoms, *map(str, values)]), list(model.cost)))
    if len(found) > MAX_MODELS:
        return None
    return {"models": sorted({tuple(atoms) for atoms, _ in found}), "cost": found[0][1] if found else []}


PENALIZE = '__template__("penalize"). :~ bad(X). [1@1,X] __end__.\n'
REACH = '__apply_template__("@dumbo/reachable nodes", (start, hub), (link, road), (reach, ok)).'
TWICE = '__template__("penalize twice"). :~ bad(X). [1@1,X] __apply_template__("penalize"). __apply_template__("penalize"). __end__.\n'
# from the tests of dumbo-asp on the expansion: name, program, and what our error says (dumbo-asp must refuse the same programs)
EXPANSIONS: list[tuple[str, str, str | None]] = [
    ("a weak constraint over a local predicate", """__template__("penalize"). __bad(X) :- selected(X), not good(X). :~ __bad(X). [1@1,X] __end__.
pick(1..3). fine(2). __apply_template__("penalize", (selected, pick), (good, fine)).""", None),
    ("#minimize over local and mapped predicates", """__template__("cheap"). __cost(X,C) :- selected(X), price(X,C).
#minimize{ C,X : __cost(X,C); 1,X : selected(X), not price(X,_) }. __end__.
pick(1..3). price(1,5). __apply_template__("cheap", (selected, pick)).""", None),
    ("directives inside of a template", """__template__("show local"). __x(X) :- input(X). #show output(X) : __x(X). #show input/1. #defined input/1. __end__.
item(1). __apply_template__("show local", (input, item)).""", None),
    ("pools and aggregates", """__template__("pick one"). __option(a;b;c). { selected(X) : __option(X) } = 1.
count(N) :- N = #count{ X : selected(X), __option(X) }. __end__. __apply_template__("pick one", (selected, chosen)).""", None),
    ("two applications add their costs", PENALIZE + 'a(1). b(1). __apply_template__("penalize", (bad, a)). __apply_template__("penalize", (bad, b)).', None),
    ("the same application twice adds its costs", PENALIZE + 'a(1). __apply_template__("penalize", (bad, a)). __apply_template__("penalize", (bad, a)).', None),
    ("two templates with the same cost", PENALIZE + """__template__("penalize too"). #minimize{ 1@1,X : bad(X) }. __end__.
a(1). __apply_template__("penalize", (bad, a)). __apply_template__("penalize too", (bad, a)).""", None),
    ("nested applications add their costs", PENALIZE + TWICE + 'a(1). __apply_template__("penalize twice", (bad, a)). __apply_template__("penalize twice", (bad, a)).', None),
    ("costs of the program are not changed", PENALIZE + 'a(1). :~ a(X). [1@1,X] :~ a(X). [1@1,X] __apply_template__("penalize", (bad, a)).', None),
    ("shared costs", """__template__("once"). __shared_costs__. :~ bad(X). [1@1,X] __end__.
a(1). __apply_template__("once", (bad, a)). __apply_template__("once", (bad, a)).""", None),
    ("#maximize in a template", """__template__("reward"). #maximize{ 1,X : good(X) }. __end__.
a(1). __apply_template__("reward", (good, a)). __apply_template__("reward", (good, a)).""", None),
    ("local predicates of two applications", '__template__("t"). __x(X) :- a(X). b(X) :- __x(X). __end__. a(1). c(2). __apply_template__("t"). __apply_template__("t", (a, c), (b, d)).', None),
    ("a static predicate is the same in all applications", '__template__("t"). __static_x(X) :- a(X). b(X) :- __static_x(X). __end__. a(1). c(2). __apply_template__("t"). __apply_template__("t", (a, c), (b, d)).', None),
    ("templates inside of templates", """__template__("tc"). tc(X,Y) :- r(X,Y). tc(X,Z) :- tc(X,Y), r(Y,Z). __end__.
__template__("acyclic"). __apply_template__("tc", (tc, __tc)). :- __tc(X,X). __end__.
link(a,b). link(b,a). __apply_template__("acyclic", (r, link)).""", None),
    ("a predicate with two arities", '__template__("ok"). ok :- ok(X). __end__. buzz(1). __apply_template__("ok", (ok(0), bar), (ok, buzz)).', None),
    ("a mapping does not rename terms", """__template__("t"). ok :- tag(X), X = node(1), node(2). __end__.
tag(node(1)). vertex(2). __apply_template__("t", (node, vertex)).""", None),
    ("the same constant from two applications", '__template__("t"). #const n = 2. p(n). __end__. __apply_template__("t"). __apply_template__("t").', None),
    ("a predicate can become local", '__template__("t"). foo(1). __end__. __apply_template__("t", (foo, __foo)). bar(X) :- __foo(X).', None),
    ("inputs with the right arity", f"hub(a). road(a,b). {REACH}", None),
    ("an input with two arities", f"hub(a). road(a,b,3). road(X,Y) :- road(X,Y,_). {REACH}", None),
    ("an input that is defined elsewhere", f"hub(a). {REACH}", None),
    ("an input that is declared", f"hub(a). road(a,b,3). #defined road/2. {REACH}", None),
    ("an input that is the output of another application", f'hub(a). road(a,b,3). way(a,b). __apply_template__("@dumbo/symmetric closure", (relation, way), (closure, road)). {REACH}', None),
    ("an optional input that is not mapped", 'level(a,1). p(a). __apply_template__("@dumbo/minimize selected", (selected, p)).', None),
    ("a template without interface", '__template__("t"). q(X) :- p(X). __end__. p(1,2). __apply_template__("t").', None),
    ("an input with another arity", f"hub(a). road(a,b,3). {REACH}", "is read from road/2, but the program has road/3"),
    ("an input with another arity, below", f"hub(a). {REACH} road(a,b,3).", "is read from road/2, but the program has road/3"),
    ("an input with another arity, in a choice", f"hub(a). way(a,b,1). {{ road(X,Y,W) : way(X,Y,W) }}. {REACH}", "is read from road/2, but the program has road/3"),
    ("an input that is not mapped, with another arity", 'start(a). link(a,b,3). __apply_template__("@dumbo/reachable nodes").', "is read from link/2, but the program has link/3"),
    ("two applications do not excuse each other", f"hub(a). road(a,b,3). {REACH} {REACH}", "is read from road/2"),
    ("an input with another arity, in a template", """__template__("t"). __l(X,Y,1) :- e(X,Y). __apply_template__("@dumbo/reachable nodes", (link, __l)). __end__.""", "__l/3"),
    ("a mapping with another arity", '__apply_template__("@dumbo/reachable nodes", (link(3), road)).', "renames link/3"),
    ("a local predicate cannot be renamed", '__template__("t"). __x(1). __end__. __apply_template__("t", (__x, y)).', "the local predicate __x cannot be renamed"),
    ("a template applied before its definition", '__apply_template__("t"). __template__("t"). a. __end__.', "unknown template: t"),
    ("a template inside of itself", '__template__("t"). __apply_template__("t"). __end__.', "unknown template: t"),
    ("a template defined twice", '__template__("t"). a. __end__. __template__("t"). b. __end__.', "the template t is already defined"),
    ("a template defined inside of another", '__template__("t"). a. __template__("u"). b. __end__. __end__.', "a template cannot be inside of another"),
    ("__end__ without a template", '__template__("t"). a. __end__. __end__.', "__template__ is missing"),
    ("a theory, and its variables renamed", """__theory__(dl). __template__("after"). __theory__(dl, "--propagate=full"). &diff{ x(B) - x(A) } >= 2 :- r(A,B).
&diff{ 0 - x(A) } <= 0 :- r(A,_). &diff{ x(A) - __last } <= 0 :- r(_,A). __end__.
{r(1,2); r(2,1); r(2,3)}. __apply_template__("after", (x, time)). ok :- &diff{ time(3) - time(1) } >= 3.""", None),
    ("options of a theory that are not strings", "__theory__(dl, full).", "options of a theory are given as strings"),
    ("a malformed option of a theory", '__theory__(dl, "full").', "malformed theory option full"),
    ("two values of an option of a theory", '__theory__(dl, "--propagate=full"). __theory__(dl, "--propagate=no").', "conflicting theory options"),
    ("an unknown theory", "__theory__(smt).", "unknown theory smt"),
    ("shared costs outside of a template", '__template__("t"). a. __end__. __shared_costs__.', "__template__ is missing"),
]


def expansion_case(name: str, program: str, error: str | None) -> dict:
    case = {"name": f"expansion: {name}", "program": program}
    try:
        rules = expansion(program)
    except ValueError as exception:
        assert error is not None, f"{name}: dumbo-asp refuses it: {exception}"
        return {**case, "error": error}
    assert error is None, f"{name}: dumbo-asp accepts it"
    return {**case, "expansion": rules, "answers": answers(program, rules)}


cases = [{"name": f"{name}: {kind}", "program": program, "expansion": rules, "answers": answers(program, rules)}
         for name, x in templates.items()
         for kind, program in [("example", x.metadata.example), *((test.name or "test", test.program) for test in x.metadata.tests)]
         if program for rules in [expansion(program)]]
cases += [expansion_case(*case) for case in EXPANSIONS]
(Path(__file__).parent / "templates.expected.json.gz").write_bytes(
    gzip.compress(json.dumps(cases, indent=1, ensure_ascii=False).encode(), mtime=0))
print(f"{len(templates)} templates, {len(cases)} programs, {sum(1 for x in cases if x.get('answers'))} with their answer sets")
