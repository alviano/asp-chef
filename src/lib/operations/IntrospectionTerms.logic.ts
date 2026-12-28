import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atoms, error_of} from "$lib/core/atoms";
import {Base64} from "js-base64";

export const operation = "Introspection Terms";
export const default_extra_options = {
    encode_predicate: Option('__at_term__', "Predicate to wrap the generated introspection atoms in", "predicate_name"),
    at_terms: {
        argument: Option("argument", "Functor for the argument property", "function_name"),
        arity: Option("arity", "Functor for the arity property", "function_name"),
        error: Option("error", "Functor for the error property", "function_name"),
        error_message: Option("error_message", "Functor for the error message property", "function_name"),
        functor: Option("functor", "Functor for the functor property", "function_name"),
    }
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {

    const content = Base64.encode(`
#script (lua)

function ${options.at_terms.error}(details, ...)
  -- called from a rule, the details are symbols, and not a table
  if type(details) ~= "table" or details.type ~= nil then
details = {details, ...}
  end
  return clingo.Function("${options.at_terms.error}", details)
end

function ${options.at_terms.error_message}(error)
  if error.name ~= "${options.at_terms.error}" then
return "Cannot process error!"
  end

  args = {}
  for k,v in pairs(error.arguments) do
if v.number ~= nil then
  args[k] = v.number
else
  args[k] = v.string
end
  end
  return string.format(table.unpack(args))
end

function ${options.at_terms.functor}(term)
  if term.name == nil then
return ${options.at_terms.error}({"%s has no name", tostring(term)})
  end
  return term.name
end

function ${options.at_terms.arity}(term)
  return #term.arguments
end

function ${options.at_terms.argument}(term, index)
  index = index.number
  if index == 0 then
return ${options.at_terms.functor}(term)
  elseif #term.arguments < index then
return ${options.at_terms.error}({"%s has no argument at index %d", tostring(term), index})
  else
return term.arguments[index]
  end
end

#end.
    `.trim());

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
