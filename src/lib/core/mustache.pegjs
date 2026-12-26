// The Mustache queries of ASP Chef ({{ ... }}). Compiled at build time by the pegjs plugin (pegjs.vite.js); the types
// of the nodes are in mustache_syntax.ts.
//
// A query is closed by the first `}}` out of its strings, comments and sets. Queries are nested in two ways only:
//   - in {{f"..."}} and {{"..."}} they are text, for the next stage (${...} is replaced also there, but not in an inner
//     {{f"..."}}, whose variables are of the next stage);
//   - in a string of {{= ... }} they are text, too.
{
    // pegjs counts the braces of this code, also in strings: they must be balanced
    const OPEN = '\x7b\x7b', CLOSE = '\x7d\x7d';
    const NESTED = `a query cannot be directly inside another query: close the first one with ${CLOSE}, or put the inner ` +
        'one in {{f"..."}} and enable "Expand queries again"';

    /** Join the texts next to each other. */
    function join(parts) {
        const res = [];
        for (const part of parts.flat(Infinity)) {
            const value = typeof part === 'string' ? part : part.type === 'Text' ? part.value : null;
            const last = res[res.length - 1];
            if (value === null) {
                res.push(part);
            } else if (last && last.type === 'Text') {
                last.value += value;
            } else {
                res.push({ type: 'Text', value });
            }
        }
        return res;
    }

    /** The parts of some code, checking what its strings contain. */
    function code_of(parts, queries_in_strings) {
        const flat = parts.flat(Infinity);
        flat.forEach((part, index) => {
            if (part.type !== 'String' || !part.value.includes(OPEN)) return;
            const next = flat[index + 1];
            // as in "{{= "a" }}", the string is over at the second quote
            const cut = typeof next === 'string' && /^\w/.test(next) && !part.value.includes(CLOSE);
            if (cut || !queries_in_strings) error(NESTED, part.location);
        });
        return join(flat.map(part => part.type === 'String' ? part.value : part));
    }
}

Start
  = (node:Content { return { ...node, offset: location().start.offset } })*

Content
  = "{{-}}" { return { type: "Reset" } }
  / FString
  / MultilineString
  / UnclosedString
  / "{{+" code:Code "}}" { return { type: "PersistentTerms", code: code_of(code, false) } }
  / "{{*" code:Code "}}" { return { type: "PersistentProgram", code: code_of(code, false) } }
  / "{{=" terms:Terms body:(":" code:Code { return code })? "}}" {
      return { type: "Expression", terms: code_of(terms, true), body: code_of(body || [], true) }
  }
  / "{{" code:Code "}}" { return { type: "Query", code: code_of(code, false) } }
  / "{{" { error(`this query is not closed: ${CLOSE} is missing`) }
  / value:$(!"{{" .)+ { return { type: "Text", value } }


// ---- the code of queries

Code
  = (CodeItem / $(!"}}" .))*

Terms
  = (CodeItem / $(!"}}" !":" .))*

CodeItem
  = FString
  / MultilineString
  / UnclosedString
  / "{{" { error(NESTED) }
  / String
  / Script
  / Comment
  / Set

// strings of clingo are on one line; quotes that are not closed are left to clingo, that reports them
String
  = value:$('"' ('\\' [^\n] / [^"\\\n])* '"') { return { type: "String", value, location: location() } }

Script
  = $("#script" (!"#end" .)* "#end")

Comment
  = $("%*" (!"*%" .)* "*%")
  / $("%" (!"}}" [^\n])*)

Set
  = "{" (CodeItem / $[^}])* "}"


// ---- strings of more lines

MultilineString
  = '{{"' value:$(InnerFString / Nested / !'"}}' .)* '"}}' { return { type: "MultilineString", value } }

FString
  = '{{f"' parts:(Interpolation / InnerFString / Nested / $(!'"}}' !"${" .))* '"}}' {
      return { type: "FString", parts: join(parts) }
  }
  / '{{f"' (Interpolation / InnerFString / Nested / !'"}}' !"${" .)* "${" {
      error('in {{f"..."}}, a variable must be ${TERM} or ${TERM:FORMAT}')
  }

UnclosedString
  = "{{" "f"? '"' { error(`this string is not closed: "${CLOSE} is missing`) }

// its variables are of the next stage
InnerFString
  = $FString

Interpolation
  = "${" term:$(TermItem / [^:}"])+ format:(":" format:$[-+# %a-zA-Z0-9.]+ { return format })? "}" {
      return { type: "Variable", term: term.trim(), format: format || "%s" }
  }

TermItem
  = '"' ('\\' . / [^"\\])* '"'
  / "(" (TermItem / [^)])* ")"


// ---- queries in strings of more lines: they are text, read only to know where they end

Nested
  = '{{"' parts:(NestedPart / $(!'"}}' !"${" .))* '"}}' { return [OPEN, '"', parts, '"', CLOSE] }
  / '{{' !'f"' parts:(NestedCode / $(!"}}" !"${" .))* '}}' { return [OPEN, parts, CLOSE] }

NestedPart
  = Interpolation
  / InnerFString
  / Nested

NestedCode
  = NestedPart
  / '"' parts:(Interpolation / $('\\' [^\n]) / $(!"${" [^"\\\n]))* '"' { return ['"', parts, '"'] }
  / $Comment
  / "{" parts:(NestedCode / $(!"${" [^}]))* "}" { return ["{", parts, "}"] }
