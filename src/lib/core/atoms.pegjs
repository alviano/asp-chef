// Atoms and terms, as printed by clingo (§ separates models). Compiled at build time by the pegjs plugin (pegjs.vite.js).

$
= atom
/ '-' the_atom:atom { const res = { strongly_negated: true, ...the_atom }; res.str = '-' + res.str; return res; }
/ term

atom
= pred:string_id args:(space? "(" space? t:terms space? ")" space? { return t; })? { return { predicate : pred, terms : args !== null ? args : [], str : args !== null ? pred + '(' + args.map(term => term.str).join(',') + ')' : pred }; }

terms
= start_terms:(the_term:term space? "," space? { return the_term; })* last_term:term { start_terms.push(last_term); return start_terms; }

term
= functor:string_id args:(space? "(" space? t:terms space? ")" space? { return t; })? { return { functor : functor, terms : args !== null ? args : [], str : args !== null ? functor + '(' + args.map(term => term.str).join(',') + ')' : functor }; }
/ '-' functor:string_id args:(space? "(" space? t:terms space? ")" space? { return t; })? { return { functor : functor, strongly_negated : true, terms : args !== null ? args : [], str : '-' + functor + (args !== null ? '(' + args.map(term => term.str).join(',') + ')' : '') }; }
/ functor:string_id { return { functor : functor, str : functor }; }
/ the_string:quoted_string { return { string : the_string, str : '"' + the_string + '"' }; }
/ the_number:number { return the_number; }
/ "(" space? args:terms space? ")" { return { functor : '', terms : args, str : '(' + args.map(term => term.str).join(',') + ')' }; }
/ "(" space? the_term:term space? "," space? ")" { return { functor : '', terms : [the_term], str : '(' + the_term.str + ',)' }; }
/ "(" space? "," space? ")" { return { functor : '', terms : [], str : '()' }; }
/ "(" space? ")" { return { functor : '', terms : [], str : '()' }; }

string_id
= prefix:[_']* head:[a-z] tail:[A-Za-z0-9'_]* { return prefix.join("") + head + tail.join(""); }

quoted_string
= '"' str:$('\\' [^§] / [^"\\§])* '"' { return str; }

number
// decimals of clingo 6 (1.0 is not 1) and big integers keep their text; `number` is the nearest number of JavaScript
= '-'? [0-9]+ ("." [0-9]+)? {
    const str = text();
    const number = parseFloat(str);
    return { number, str : str.includes('.') || !Number.isSafeInteger(number) ? str : '' + number };
}

space
= [ \t\n]+
