import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atoms, error_of} from "$lib/core/atoms";
import {Base64} from "js-base64";

export const operation = "Meta Classical Models";
export const default_extra_options = {
    encode_predicate: Option('__base64__', "Predicate to wrap the generated meta classical models in", "predicate_name"),
};

const content = Base64.encode(`
conjunction(B) :- literal_tuple(B),
    hold(L) : literal_tuple(B, L), L > 0;
not hold(L) : literal_tuple(B,-L), L > 0.

body(normal(B)) :- rule(_,normal(B)), conjunction(B).
body(sum(B,G))  :- rule(_,sum(B,G)),
#sum { W,L :     hold(L), weighted_literal_tuple(B, L,W), L > 0 ;
       W,L : not hold(L), weighted_literal_tuple(B,-L,W), L > 0 } >= G.

  hold(A) : atom_tuple(H,A)   :- rule(disjunction(H),B), body(B).
{ hold(A) : atom_tuple(H,A) } :- rule(     choice(H),B), body(B).

#show.
#show T : output(T,B), conjunction(B).

% #include "meta.lp".

atom( A ) :- atom_tuple(_,A).
atom(|L|) :-          literal_tuple(_,L).
atom(|L|) :- weighted_literal_tuple(_,L).

{ hold(A) : atom(A) }.
`.trim());

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const encoded_content = `${options.encode_predicate}("${content}").`;
    const mapper = atom => atom.str + '.';
    const res = [];
    for (const part of input) {
        const failure = error_of(part);
        if (failure) {
            res.push(failure);
            continue;
        }
        try {
            const program = part.map(mapper).join('\n') + encoded_content;
            const model = await context.clingo.search_model(program);
            res.push(parse_atoms(model));
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
