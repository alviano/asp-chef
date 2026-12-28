import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Atom, type Model} from "$lib/core/atoms";

export const operation = "Graph";
export const default_extra_options = {
    height: Option(500, "Height of the graph canvas", "number"),
    predicate: Option('__graph__', "Predicate containing the graph definition", "predicate_name"),
    echo: Option(false, "Include the graph definition in the output", "boolean"),
    search: Option('', "Search term to highlight nodes", "string"),
    search_color: Option('yellow', "Background color for highlighted nodes", "string"),
    search_text_color: Option('red', "Text color for highlighted nodes", "string"),
};

function process_node(context, nodes, links, atom) {
    const key = atom.terms[0].terms[0].str;
    if (!nodes.has(key)) {
        nodes.set(key, {
            id: key,
            label: '',
        });
    }
    const node = nodes.get(key);
    for (let term_index = 1; term_index < atom.terms.length; term_index++) {
        const term = atom.terms[term_index];
        const property = term.functor;
        const terms = term.terms;
        if (property === 'label' && terms.length === 1) {
            node.label = terms[0].str === 'none' ? '' : `${terms[0].string || terms[0].number || terms[0].str}`;
        } else if (property === 'image' && terms.length === 1) {
            node.image = terms[0].string || terms[0].str;
        } else if (property === 'color' && terms.length === 1) {
            node.color = terms[0].string || terms[0].str;
        } else if (property === 'text_color' && terms.length === 1) {
            node.text_color = terms[0].string || terms[0].str;
        } else if (property === 'font' && terms.length === 1) {
            node.font = terms[0].string;
        } else if (property === 'radius' && terms.length === 1) {
            node.radius = terms[0].number;
        } else if (property === 'shape' && terms.length > 0) {
            node.shape = terms.length > 1 ? terms.map(term => term.number) : terms[0].string || terms[0].str;
        } else if (property === 'opacity' && terms.length === 1) {
            node.opacity = terms[0].str === "none" ? null : terms[0].number / 100;
        } else if (property === 'fx' && terms.length === 1) {
            node.fx = terms[0].str === "none" ? null : terms[0].number;
        } else if (property === 'fy' && terms.length === 1) {
            node.fy = terms[0].str === "none" ? null : terms[0].number;
        } else if (property === 'draggable' && terms.length === 0) {
            node.undraggable = false;
        } else if (property === 'undraggable' && terms.length === 0) {
            node.undraggable = true;
        } else {
            context.notify(`Unknown node property: ${property}/${terms.length}`);
        }
    }
}

function process_link(context, nodes, links, atom) {
    const key = `${atom.terms[0].terms[0].str},${atom.terms[0].terms[1].str}`;
    if (!links.has(key)) {
        links.set(key, {
            source: atom.terms[0].terms[0].str,
            target: atom.terms[0].terms[1].str,
            label: '',
        });
    }
    const link = links.get(key);
    for (let term_index = 1; term_index < atom.terms.length; term_index++) {
        const term = atom.terms[term_index];
        const property = term.functor;
        const terms = term.terms;
        if (property === 'label' && terms.length === 1) {
            link.label = terms[0].str === 'none' ? '' : `${terms[0].string || terms[0].number || terms[0].str}`;
        } else if (property === 'color' && terms.length === 1) {
            link.color = terms[0].string || terms[0].str;
        } else if (property === 'undirected' && terms.length === 0) {
            link.undirected = true;
        } else if (property === 'directed' && terms.length === 0) {
            link.undirected = false;
        } else if (property === 'text_color' && terms.length === 1) {
            link.text_color = terms[0].string || terms[0].str;
        } else if (property === 'opacity' && terms.length === 1) {
            link.opacity = terms[0].number / 100;
        } else {
            context.notify(`Unknown link property: ${property}/${terms.length}`);
        }
    }
}

/** The nodes of the links that no atom describes, with their name: a link to nothing cannot be drawn, and stops the whole graph. */
function add_missing_nodes(nodes, model, predicate) {
    for (const {predicate: name, terms} of model) {
        if (name === predicate && terms[0].functor === 'link' && terms[0].terms.length === 2) {
            for (const {str, string} of terms[0].terms) {
                if (!nodes.has(str)) {
                    nodes.set(str, {id: str, label: string ?? str});
                }
            }
        }
    }
}

function process_defaults(context, defaults, term) {
    const property = term.functor;
    const terms = term.terms;
    if (property === 'node_radius') {
        defaults.node_radius = terms[0].number;
    } else if (property === 'node_color' && terms.length === 1) {
        defaults.node_color = terms[0].string || terms[0].str;
    } else if (property === 'node_image' && terms.length === 1) {
        defaults.node_image = terms[0].string || terms[0].str;
    } else if (property === 'node_text_color' && terms.length === 1) {
        defaults.node_text_color = terms[0].string || terms[0].str;
    } else if (property === 'node_font' && terms.length === 1) {
        defaults.node_font = terms[0].string;
    } else if (property === 'node_opacity' && terms.length === 1) {
        defaults.node_opacity = terms[0].number / 100;
    } else if (property === 'node_shape' && terms.length > 0) {
        defaults.node_shape = terms.length > 1 ? terms.map(term => term.number) : terms[0].string || terms[0].str;
    } else if (property === 'node_draggable' && terms.length === 0) {
        defaults.node_undraggable = undefined;
    } else if (property === 'node_undraggable' && terms.length === 0) {
        defaults.node_undraggable = true;
    } else if (property === 'link_color' && terms.length === 1) {
        defaults.link_color = terms[0].string || terms[0].str;
    } else if (property === 'link_text_color' && terms.length === 1) {
        defaults.link_text_color = terms[0].string || terms[0].str;
    } else if (property === 'link_opacity' && terms.length === 1) {
        defaults.link_opacity = terms[0].number / 100;
    } else if (property === 'undirected' && terms.length === 0) {
        defaults.undirected = true;
    } else if (property === 'directed' && terms.length === 0) {
        defaults.undirected = undefined;
    } else {
        context.notify(`Unknown default property: ${property}/${terms.length}`);
    }
}

/** Why nothing of the model is shown, if so. */
export function graph_problem(model: Model, predicate: string): string | undefined {
    const atoms = model.filter(atom => atom.predicate === predicate);
    if (atoms.length === 0) {
        return `has no atoms ${predicate}: there is nothing to show.`;
    }
    const is_shown = ({terms}: Atom) => ['node/1', 'link/2'].includes(`${terms?.[0]?.functor}/${terms?.[0]?.terms?.length}`);
    return atoms.some(is_shown) ? undefined :
        `has no atoms ${predicate}(node(X)) or ${predicate}(link(X,Y)): there is nothing to show. Write them with Search Models before this ingredient, from the atoms to show.`;
}

export function model2graph(context, model, options) {
    const nodes = new Map();
    const links = new Map();
    const defaults = {};
    model.forEach(atom => {
        if (atom.predicate === options.predicate) {
            if (atom.terms[0].functor === 'node' && atom.terms[0].terms.length === 1) {
                process_node(context, nodes, links, atom);
            } else if (atom.terms[0].functor === 'link' && atom.terms[0].terms.length === 2) {
                process_link(context, nodes, links, atom);
            } else if (atom.terms[0].functor === 'defaults' && atom.terms[0].terms.length === 0) {
                for (let term_index = 1; term_index < atom.terms.length; term_index++) {
                    process_defaults(context, defaults, atom.terms[term_index])
                }
            } else {
                context.notify(`Unknown graph directive: ${atom.terms[0].functor}/${atom.terms[0].terms.length}`);
            }
        }
    });
    add_missing_nodes(nodes, model, options.predicate);
    return {
        nodes: Array.from(nodes.values()),
        links: Array.from(links.values()),
        defaults,
    };
}

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    await context.show(input, options);
    return options.echo ? input : input.map(model => model.filter(atom => atom.predicate !== options.predicate));
}
