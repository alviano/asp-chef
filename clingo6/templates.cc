// The expansion of dumbo-asp (dumbo_asp/primitives/templates.py), on the syntax tree of clingo: what is an atom and what is a
// term is decided by the parser. The two must give the same rules: src/lib/clingo.templates.test.ts compares them.
#include "templates.hh"

#include <algorithm>
#include <cstdint>
#include <cstdio>
#include <iterator>
#include <map>
#include <memory>
#include <optional>
#include <set>
#include <string_view>
#include <utility>
#include <vector>

namespace {

constexpr size_t MAX_RULES = 100'000;   // of all the applications: templates that apply others can grow exponentially

//! A function of clingo failed: it has set the error.
struct ClingoError {};
//! An error in the use of templates.
struct TemplateError {
    std::string message;
};

void check(bool success) {
    if (!success) { throw ClingoError{}; }
}
void require(bool condition, std::string message) {
    if (!condition) { throw TemplateError{std::move(message)}; }
}

// ---- nodes of the syntax tree

using Node = std::shared_ptr<clingo_ast_t>;
using Nodes = std::vector<Node>;

auto own(clingo_ast_t *ast) -> Node { return {ast, clingo_ast_free}; }
auto type_of(Node const &node) -> clingo_ast_type_t {
    clingo_ast_type_t type = 0;
    check(clingo_ast_get_type(node.get(), &type));
    return type;
}
auto number_of(Node const &node, clingo_ast_attribute_t attribute) -> int {
    int value = 0;
    check(clingo_ast_attribute_get_number(node.get(), attribute, &value));
    return value;
}
auto string_of(Node const &node, clingo_ast_attribute_t attribute) -> std::string {
    clingo_string_t value{};
    check(clingo_ast_attribute_get_string(node.get(), attribute, &value));
    return {value.data, value.size};
}
auto symbol_of(Node const &node) -> clingo_symbol_t {
    clingo_symbol_t value{};
    check(clingo_ast_attribute_get_symbol(node.get(), clingo_ast_attribute_symbol, &value));
    return value;
}
auto location_of(Node const &node) -> clingo_location_t const * {
    clingo_location_t const *value = nullptr;
    check(clingo_ast_attribute_get_location(node.get(), clingo_ast_attribute_location, &value));
    return value;
}
auto child(Node const &node, clingo_ast_attribute_t attribute) -> Node {    // null if it is optional and missing
    clingo_ast_t *value = nullptr;
    check(clingo_ast_attribute_get_ast(node.get(), attribute, &value));
    return own(value);
}
auto children(Node const &node, clingo_ast_attribute_t attribute) -> Nodes {
    clingo_ast_t **value = nullptr;
    size_t size = 0;
    check(clingo_ast_attribute_get_ast_array(node.get(), attribute, &value, &size));
    Nodes res;
    res.reserve(size);
    for (size_t i = 0; i < size; ++i) { res.push_back(own(std::exchange(value[i], nullptr))); }
    clingo_ast_array_free(value, size);
    return res;
}
auto text_of(Node const &node) -> std::string {
    clingo_string_builder_t *builder = nullptr;
    check(clingo_string_builder_new(&builder));
    auto const guard = std::unique_ptr<clingo_string_builder_t, decltype(&clingo_string_builder_free)>{builder, clingo_string_builder_free};
    clingo_string_t text{};
    check(clingo_ast_to_string(node.get(), builder) && clingo_string_builder_string(builder, &text));
    return {text.data, text.size};
}

// ---- terms of the facts on templates

//! A term as it is written: a function (also a constant, or a tuple, with no name), a string, a number, or something else.
struct Term {
    enum Type { function, string, number, other } type = other;
    std::string text;
    std::vector<Term> arguments;

    [[nodiscard]] auto is_constant() const -> bool { return type == function && !text.empty() && arguments.empty(); }
};

auto term_of(clingo_symbol_t symbol) -> Term {
    clingo_symbol_type_t type = clingo_symbol_type(symbol);
    clingo_string_t text{};
    if (type == clingo_symbol_type_string) {
        check(clingo_symbol_string(symbol, &text));
        return {Term::string, {text.data, text.size}, {}};
    }
    if (type == clingo_symbol_type_number) {
        int32_t number = 0;
        return clingo_symbol_number(symbol, &number) ? Term{Term::number, std::to_string(number), {}} : Term{};
    }
    Term res;
    if (type == clingo_symbol_type_function) {
        bool positive = false;
        check(clingo_symbol_is_positive(symbol, &positive) && clingo_symbol_name(symbol, &text));
        if (!positive) { return res; }
        res = {Term::function, {text.data, text.size}, {}};
    } else if (type == clingo_symbol_type_tuple) {
        res = {Term::function, "", {}};
    } else {
        return res;
    }
    clingo_symbol_t const *arguments = nullptr;
    size_t size = 0;
    check(clingo_symbol_arguments(symbol, &arguments, &size));
    for (size_t i = 0; i < size; ++i) { res.arguments.push_back(term_of(arguments[i])); }
    return res;
}

auto term_of(Node const &node) -> Term {
    auto const type = type_of(node);
    if (type == clingo_ast_type_term_symbolic) { return term_of(symbol_of(node)); }
    if (type != clingo_ast_type_term_tuple && type != clingo_ast_type_term_function) { return {}; }
    Term res{Term::function, "", {}};
    if (type == clingo_ast_type_term_function) {
        if (number_of(node, clingo_ast_attribute_external) != 0) { return {}; }
        res.text = string_of(node, clingo_ast_attribute_name);
    }
    auto const pool = children(node, clingo_ast_attribute_pool);
    if (pool.size() > 1) { return {}; }
    for (auto const &tuple : pool) {
        if (type_of(tuple) != clingo_ast_type_argument_tuple) { return term_of(tuple); }     // (a) is a
        for (auto const &argument : children(tuple, clingo_ast_attribute_arguments)) {
            res.arguments.push_back(type_of(argument) == clingo_ast_type_projection ? Term{} : term_of(argument));
        }
    }
    return res;
}

// ---- predicates

using Predicate = std::pair<std::string, size_t>;
auto text_of(Predicate const &predicate) -> std::string { return predicate.first + "/" + std::to_string(predicate.second); }
auto is_local(std::string_view name) -> bool { return name.starts_with("__") && !name.ends_with("__"); }

//! The new names of predicates, by name or by name/arity (that comes first).
using Names = std::map<std::string, std::string, std::less<>>;
auto renamed(Names const &names, std::string const &name, size_t arity) -> std::string {
    if (auto it = names.find(text_of(Predicate{name, arity})); it != names.end()) { return it->second; }
    if (auto it = names.find(name); it != names.end()) { return it->second; }
    return name;
}
auto arities_of(Node const &function) -> std::vector<size_t> {     // more than one for a pool, as p(1;2,3)
    std::vector<size_t> res;
    for (auto const &tuple : children(function, clingo_ast_attribute_pool)) {
        res.push_back(children(tuple, clingo_ast_attribute_arguments).size());
    }
    return res.empty() ? std::vector<size_t>{0} : res;
}
//! Is it the attribute of an atom, that is written as a term?
auto is_atom(clingo_ast_type_t type, clingo_ast_attribute_t attribute) -> bool {
    switch (type) {
        case clingo_ast_type_literal_symbolic:
        case clingo_ast_type_statement_project:
        case clingo_ast_type_statement_external:
        case clingo_ast_type_statement_heuristic: return attribute == clingo_ast_attribute_atom;
        case clingo_ast_type_statement_show: return attribute == clingo_ast_attribute_term;     // #show p(X) : p(X).
        default: return false;
    }
}
auto is_signature(clingo_ast_type_t type) -> bool {
    return type == clingo_ast_type_statement_show_signature || type == clingo_ast_type_statement_project_signature ||
           type == clingo_ast_type_statement_defined;
}
auto arguments_of(clingo_ast_type_t type) -> std::pair<clingo_ast_argument_info_t const *, size_t> {
    auto const &record = clingo_ast_info()->records[type];
    return {record.arguments, record.size};
}

//! An atom that the parser gives as a symbol.
struct ConstantAtom {
    std::string name;
    size_t size = 0;
};
auto constant_atom(Node const &term) -> std::optional<ConstantAtom> {
    auto const symbol = symbol_of(term);
    if (clingo_symbol_type(symbol) != clingo_symbol_type_function) { return std::nullopt; }
    ConstantAtom res;
    clingo_string_t name{};
    clingo_symbol_t const *arguments = nullptr;
    check(clingo_symbol_name(symbol, &name) && clingo_symbol_arguments(symbol, &arguments, &res.size));
    res.name.assign(name.data, name.size);
    return res;
}

using Found = std::function<void(std::string const &, size_t)>;
void predicates_of_atom(Node const &term, Found const &found) {
    auto const type = type_of(term);
    if (type == clingo_ast_type_term_unary_operation) {
        predicates_of_atom(child(term, clingo_ast_attribute_right), found);
    } else if (type == clingo_ast_type_term_function) {
        for (auto arity : arities_of(term)) { found(string_of(term, clingo_ast_attribute_name), arity); }
    } else if (type == clingo_ast_type_term_symbolic) {
        if (auto const atom = constant_atom(term)) { found(atom->name, atom->size); }
    }
}
//! The predicates of the atoms, and of signatures. Not the term of #show: it is an atom only if the others have its predicate.
void predicates_of(Node const &node, Found const &found) {
    auto const type = type_of(node);
    if (is_signature(type)) {
        found(string_of(node, clingo_ast_attribute_name), static_cast<size_t>(number_of(node, clingo_ast_attribute_arity)));
        return;
    }
    auto const [arguments, size] = arguments_of(type);
    for (auto const &argument : std::vector(arguments, arguments + size)) {
        if (argument.type == clingo_ast_value_type_ast_array) {
            for (auto const &x : children(node, argument.attribute)) { predicates_of(x, found); }
        } else if (argument.type == clingo_ast_value_type_ast || argument.type == clingo_ast_value_type_optional_ast) {
            auto const x = child(node, argument.attribute);
            if (x == nullptr) { continue; }
            if (is_atom(type, argument.attribute)) {
                if (type != clingo_ast_type_statement_show) { predicates_of_atom(x, found); }
            } else {
                predicates_of(x, found);
            }
        }
    }
}

//! A theory term that can be a variable of the theory, as start(T) in &diff{ end(T) - start(T) } <= 0. Not its arguments.
auto theory_variable(Node const &term) -> std::optional<Predicate> {
    auto const type = type_of(term);
    if (type == clingo_ast_type_theory_term_function) {
        auto name = string_of(term, clingo_ast_attribute_name);
        auto const first = name.find_first_not_of('_');
        bool const is_name = first != std::string::npos && name[first] >= 'a' && name[first] <= 'z';     // or an operator
        return is_name ? std::make_optional<Predicate>(std::move(name), children(term, clingo_ast_attribute_arguments).size()) : std::nullopt;
    }
    if (type != clingo_ast_type_theory_term_symbolic) { return std::nullopt; }
    auto const atom = constant_atom(term);
    return atom ? std::make_optional<Predicate>(atom->name, atom->size) : std::nullopt;
}
//! Where the terms of theory atoms start, and where those between operators and parentheses are.
auto has_theory_terms(clingo_ast_type_t type, clingo_ast_attribute_t attribute) -> bool {
    return (type == clingo_ast_type_theory_atom_element && attribute == clingo_ast_attribute_tuple) ||
           (type == clingo_ast_type_theory_right_guard && attribute == clingo_ast_attribute_term) ||
           (type == clingo_ast_type_unparsed_element && attribute == clingo_ast_attribute_term) ||
           type == clingo_ast_type_theory_term_tuple || type == clingo_ast_type_theory_term_unparsed;
}
void theory_variables_of(Node const &node, std::set<Predicate> &found, bool is_term = false) {
    if (is_term) {
        if (auto variable = theory_variable(node)) { found.insert(*std::move(variable)); }
    }
    auto const type = type_of(node);
    if (type == clingo_ast_type_theory_term_function) { return; }
    auto const [arguments, size] = arguments_of(type);
    for (auto const &argument : std::vector(arguments, arguments + size)) {
        bool const inside = has_theory_terms(type, argument.attribute);
        if (argument.type == clingo_ast_value_type_ast_array) {
            for (auto const &x : children(node, argument.attribute)) { theory_variables_of(x, found, inside); }
        } else if (argument.type == clingo_ast_value_type_ast || argument.type == clingo_ast_value_type_optional_ast) {
            if (auto const x = child(node, argument.attribute)) { theory_variables_of(x, found, inside); }
        }
    }
}

//! Makes the rules of an application, from those of the template.
class Rewriter {
  public:
    clingo_lib_t *lib;
    Names names;
    Names theory_names;                             //!< of theory variables, by name/arity
    clingo_location_t const *location = nullptr;    //!< of all the nodes (null: as in the template)
    Node cost_term = nullptr;                       //!< at the end of the tuples of costs (null: nothing)

    [[nodiscard]] auto rewrite(Node const &node) const -> Node {
        auto const type = type_of(node);
        Changes changes;
        if (is_signature(type)) {
            changes.name = renamed(names, string_of(node, clingo_ast_attribute_name),
                                   static_cast<size_t>(number_of(node, clingo_ast_attribute_arity)));
        } else if (type == clingo_ast_type_optimize_tuple) {
            changes.last_term = cost_term;
        }
        return rebuild(node, type, changes, [this, type](Node const &x, clingo_ast_attribute_t attribute) {
            return is_atom(type, attribute) ? rewrite_atom(x) : has_theory_terms(type, attribute) ? rewrite_theory(x) : rewrite(x);
        });
    }

  private:
    struct Changes {
        std::optional<std::string> name = std::nullopt;
        std::optional<clingo_symbol_t> symbol = std::nullopt;
        Node last_term = nullptr;
    };

    //! A copy of the node, with the changes and with other children.
    template <class Change>
    [[nodiscard]] auto rebuild(Node const &node, clingo_ast_type_t type, Changes const &changes, Change const &change) const -> Node {
        auto const [arguments, size] = arguments_of(type);
        std::vector<clingo_ast_value_t> values(size);
        // what the values point to
        std::vector<Nodes> nodes(size);
        std::vector<std::vector<clingo_ast_t const *>> pointers(size);
        std::vector<std::string> strings(size);
        std::vector<std::vector<std::string>> string_arrays(size);
        std::vector<std::vector<clingo_string_t>> string_views(size);
        std::vector<std::vector<clingo_symbol_t>> symbols(size);
        for (size_t i = 0; i < size; ++i) {
            auto const attribute = arguments[i].attribute;
            auto &value = values[i];
            value.type = arguments[i].type;
            switch (value.type) {
                case clingo_ast_value_type_number:
                case clingo_ast_value_type_bool:
                case clingo_ast_value_type_enum: value.number = number_of(node, attribute); break;
                case clingo_ast_value_type_symbol: value.symbol = changes.symbol ? *changes.symbol : symbol_of(node); break;
                case clingo_ast_value_type_location: value.location = location != nullptr ? location : location_of(node); break;
                case clingo_ast_value_type_string:
                    strings[i] = attribute == clingo_ast_attribute_name && changes.name ? *changes.name : string_of(node, attribute);
                    value.string = {strings[i].data(), strings[i].size()};
                    break;
                case clingo_ast_value_type_string_array: {
                    clingo_string_t const *data = nullptr;
                    size_t n = 0;
                    check(clingo_ast_attribute_get_string_array(node.get(), attribute, &data, &n));
                    for (size_t j = 0; j < n; ++j) { string_arrays[i].emplace_back(data[j].data, data[j].size); }
                    for (auto const &x : string_arrays[i]) { string_views[i].push_back({x.data(), x.size()}); }
                    value.string_array = {string_views[i].data(), n};
                    break;
                }
                case clingo_ast_value_type_symbol_array: {
                    clingo_symbol_t const *data = nullptr;
                    size_t n = 0;
                    check(clingo_ast_attribute_get_symbol_array(node.get(), attribute, &data, &n));
                    symbols[i].assign(data, data + n);
                    value.symbol_array = {symbols[i].data(), n};
                    break;
                }
                case clingo_ast_value_type_ast:
                case clingo_ast_value_type_optional_ast: {
                    auto const x = child(node, attribute);
                    nodes[i].push_back(x != nullptr ? change(x, attribute) : nullptr);
                    value.ast = nodes[i][0].get();
                    break;
                }
                case clingo_ast_value_type_ast_array:
                    for (auto const &x : children(node, attribute)) { nodes[i].push_back(change(x, attribute)); }
                    if (attribute == clingo_ast_attribute_terms && changes.last_term != nullptr) { nodes[i].push_back(changes.last_term); }
                    for (auto const &x : nodes[i]) { pointers[i].push_back(x.get()); }
                    value.ast_array = {pointers[i].data(), pointers[i].size()};
                    break;
                default: throw TemplateError{"unknown element of the syntax of clingo"};
            }
        }
        clingo_ast_t *res = nullptr;
        check(clingo_ast_construct(lib, type, values.data(), values.size(), &res));
        return own(res);
    }

    [[nodiscard]] auto rewrite_theory(Node const &term) const -> Node {
        auto const variable = theory_variable(term);
        if (!variable || !theory_names.contains(text_of(*variable))) { return rewrite(term); }
        auto const &name = theory_names.at(text_of(*variable));
        auto const same = [this](Node const &x, clingo_ast_attribute_t) { return rewrite(x); };
        if (type_of(term) == clingo_ast_type_theory_term_function) { return rebuild(term, type_of(term), {.name = name}, same); }
        Rewriter constant{lib, {{variable->first, name}}};
        auto const other = constant.rewrite_symbol(symbol_of(term), false);
        auto res = rebuild(term, type_of(term), {.symbol = other}, same);
        clingo_symbol_release(other);
        return res;
    }

    //! A symbol with another name, if it is an atom that the parser gives as a symbol, that is, without variables.
    [[nodiscard]] auto rewrite_symbol(clingo_symbol_t symbol, bool inside) const -> clingo_symbol_t {
        auto const type = clingo_symbol_type(symbol);
        if (type != clingo_symbol_type_function && !(inside && type == clingo_symbol_type_tuple)) {
            clingo_symbol_acquire(symbol);
            return symbol;
        }
        clingo_symbol_t const *data = nullptr;
        size_t size = 0;
        check(clingo_symbol_arguments(symbol, &data, &size));
        std::vector<clingo_symbol_t> arguments(data, data + size);
        std::string name;
        bool positive = true;
        if (type == clingo_symbol_type_function) {
            clingo_string_t text{};
            check(clingo_symbol_name(symbol, &text) && clingo_symbol_is_positive(symbol, &positive));
            name.assign(text.data, text.size);
        }
        bool const deep = inside || name == "__debug__";
        if (deep) {
            for (auto &x : arguments) { x = rewrite_symbol(x, true); }
        }
        clingo_symbol_t res{};
        check(type == clingo_symbol_type_tuple ? clingo_symbol_create_tuple(lib, arguments.data(), size, &res) : [&] {
            auto const other = renamed(names, name, size);
            return clingo_symbol_create_function(lib, other.data(), other.size(), arguments.data(), size, positive, &res);
        }());
        if (deep) { std::ranges::for_each(arguments, clingo_symbol_release); }
        return res;
    }

    //! A term with another name; `inside` also in its arguments (for those of __debug__).
    [[nodiscard]] auto rewrite_atom(Node const &term, bool inside = false) const -> Node {
        auto const type = type_of(term);
        auto const deep = [this](Node const &x, clingo_ast_attribute_t) { return rewrite_atom(x, true); };
        auto const same = [this](Node const &x, clingo_ast_attribute_t) { return rewrite(x); };
        if (type == clingo_ast_type_term_unary_operation) {
            return rebuild(term, type, {}, [this, inside](Node const &x, clingo_ast_attribute_t) { return rewrite_atom(x, inside); });
        }
        if (type == clingo_ast_type_term_symbolic) {
            auto const other = rewrite_symbol(symbol_of(term), inside);
            auto res = rebuild(term, type, {.symbol = other}, same);
            clingo_symbol_release(other);
            return res;
        }
        if (type != clingo_ast_type_term_function || number_of(term, clingo_ast_attribute_external) != 0) {
            return inside ? rebuild(term, type, {}, deep) : rewrite(term);
        }
        auto const name = string_of(term, clingo_ast_attribute_name);
        if (name == "__debug__") { return rebuild(term, type, {}, deep); }
        std::set<std::string> found;
        for (auto arity : arities_of(term)) { found.insert(renamed(names, name, arity)); }
        require(found.size() == 1, "the predicates of " + text_of(term) + " get different names: write its atoms one by one");
        Changes changes{.name = *found.begin()};
        return inside ? rebuild(term, type, changes, deep) : rebuild(term, type, changes, same);
    }
};

// ---- templates

struct Declared {
    Predicate predicate;
    bool input = false, output = false, optional = false;
};

struct Template {
    std::string name;
    bool from_library = false;
    std::string static_id;
    std::string documentation;
    bool shared_costs = false;
    std::vector<Declared> interface;
    std::map<std::string, std::set<std::string>> theories;     //!< with their options
    Nodes rules;                    //!< null: #program with the part where the template is applied
    std::set<Predicate> predicates; //!< of the rules
    std::set<Predicate> theory_variables;
};

struct Application {
    Template const *applied;
    Names mapping;
    Node statement;
};

template <class Range, class Text>
auto join(Range const &range, Text const &text) -> std::string {
    std::string res;
    for (auto const &x : range) { res += (res.empty() ? "" : ", ") + text(x); }
    return res;
}

//! An application must rename predicates that the template has: otherwise the pair would be ignored.
void check_names(std::vector<Application> const &applications, std::string const &where, Node &current) {
    for (auto const &[applied, mapping, statement] : applications) {
        current = statement;
        std::set<std::string> names, visible;
        for (auto const &x : applied->interface) { names.insert(x.predicate.first); }
        for (auto const &x : applied->predicates) { names.insert(x.first); }
        for (auto const &x : applied->theory_variables) { names.insert(x.first); }
        for (auto const &x : names) {
            if (!x.starts_with("__")) { visible.insert(x); }
        }
        for (auto const &[key, other] : mapping) {
            auto const name = key.substr(0, key.find('/'));
            if (names.contains(name)) { continue; }
            auto const same = [](std::string const &x) { return x; };
            auto const has = !applied->interface.empty() ? join(applied->interface, [](auto const &x) { return text_of(x.predicate); })
                                                         : join(visible, same);
            throw TemplateError{applied->name + ": the mapping renames " + key + ", which the template does not have" + where + "." +
                (visible.contains(other) ? " In each pair the predicate of the template goes first: (" + other + ", " + name + ")." : "") +
                " It has: " + (has.empty() ? "no predicate to rename" : has) + "."};
        }
    }
}

//! An input must not be read from a predicate that the program has only with other arities.
void check_arities(Nodes const &rules, std::vector<Application> const &applications, std::vector<Declared> const &interface,
                   std::string const &where, Node &current) {
    if (std::ranges::all_of(applications, [](auto const &x) { return x.applied->interface.empty(); })) { return; }
    std::set<Predicate> known;
    for (auto const &rule : rules) {
        predicates_of(rule, [&known](auto const &name, size_t arity) { known.emplace(name, arity); });
    }
    for (auto const &x : interface) { known.insert(x.predicate); }
    for (auto const &[applied, mapping, statement] : applications) {
        auto const add = [&known, &mapping](Predicate const &x) { known.emplace(renamed(mapping, x.first, x.second), x.second); };
        for (auto const &x : applied->interface) {
            if (x.output) { add(x.predicate); }
        }
        if (applied->interface.empty()) { std::ranges::for_each(applied->predicates, add); }
    }
    for (auto const &[applied, mapping, statement] : applications) {
        current = statement;
        for (auto const &[key, other] : mapping) {
            auto const slash = key.find('/');
            if (slash == std::string::npos) { continue; }
            std::set<size_t> arities;
            for (auto const &x : applied->interface) {
                if (x.predicate.first == key.substr(0, slash)) { arities.insert(x.predicate.second); }
            }
            require(arities.empty() || std::ranges::any_of(arities, [&](size_t x) { return key.substr(slash + 1) == std::to_string(x); }),
                    applied->name + ": the mapping renames " + key + ", but the template has " +
                        join(arities, [&](size_t x) { return text_of(Predicate{key.substr(0, slash), x}); }) + where);
        }
        for (auto const &x : applied->interface) {
            if (!x.input) { continue; }
            auto const &[name, arity] = x.predicate;
            Predicate const read{renamed(mapping, name, arity), arity};
            bool const mapped = mapping.contains(name) || mapping.contains(text_of(x.predicate));
            if (known.contains(read) || (!mapped && x.optional)) { continue; }
            std::vector<Predicate> others;
            std::ranges::copy_if(known, std::back_inserter(others), [&read](auto const &y) { return y.first == read.first; });
            require(others.empty(), applied->name + ": the input " + text_of(x.predicate) + " is read from " + text_of(read) +
                ", but the program has " + join(others, [](auto const &y) { return text_of(y); }) + where +
                ". A tuple is one argument: p((R,C)) is p/1, p(R,C) is p/2. If " + text_of(read) + " is missing on purpose, declare it: #defined " +
                text_of(read) + ".");
        }
    }
}

class Expander {
  public:
    Expander(clingo_lib_t *lib, clingo_control_t *control, clingo_logger_t *logger, TemplateOptions const &options, std::string prefix)
        : lib_{lib}, control_{control}, logger_{logger}, solve_{options.solve}, solver_{options.solver}, solver_options_{options.solver_options}, prefix_{std::move(prefix)} {
        base_ = parse("#program base.");
        not_debug_off_ = children(parse(":- not __debug_off__."), clingo_ast_attribute_body)[0];
    }

    //! The statement that is being read: an error is there.
    [[nodiscard]] auto current() const -> Node const & { return current_; }

    void read_library(std::string const &text) {
        from_library_ = true;
        read(text);
        from_library_ = false;
        require(res_.empty(), "only templates are expected in a library of templates");
    }

    [[nodiscard]] auto expand(std::string const &program) -> Nodes {
        part_ = base_;
        read(program);
        check_names(applications_, "", current_);
        check_arities(res_written_, applications_, {}, "", current_);
        // the same constant from two applications; clingo reports different values
        std::set<std::string> constants;
        std::erase_if(res_, [&constants](Node const &x) {
            return type_of(x) == clingo_ast_type_statement_const && !constants.insert(text_of(x)).second;
        });
        return std::move(res_);
    }

    [[nodiscard]] auto templates() const -> std::map<std::string, Template, std::less<>> const & { return templates_; }

  private:
    //! The template that is being read.
    struct Reading {
        Template read;
        Node statement;
        std::optional<Node> part;   // of its last #program
        Nodes written;
        std::vector<Application> applications;
    };

    [[nodiscard]] auto parse(std::string const &text) const -> Node {
        clingo_ast_t *ast = nullptr;
        check(clingo_ast_parse_expression(lib_, clingo_ast_parse_type_statement, text.data(), text.size(), nullptr, &ast));
        return own(ast);
    }
    [[nodiscard]] auto next_id() -> std::string { return prefix_ + "_" + std::to_string(++ids_); }

    void read(std::string const &text) {
        Nodes statements;
        check(clingo_ast_parse_string(lib_, text.data(), text.size(), control_, logger_, [](clingo_ast_t *ast, void *data) {
            clingo_ast_t *copy = nullptr;
            if (!clingo_ast_copy(ast, &copy)) { return false; }
            static_cast<Nodes *>(data)->push_back(own(copy));
            return true;
        }, &statements));
        for (auto &x : statements) {
            // the parser starts with the default
            if (&x == statements.data() && type_of(x) == clingo_ast_type_statement_program && text_of(x) == text_of(base_)) { continue; }
            current_ = x;
            statement(std::exchange(x, nullptr));
        }
        if (reading_) { current_ = reading_->statement; }
        require(block_.empty(), "missing __end_" + block_ + "__");
        require(!reading_, "missing __end__ of the template " + (reading_ ? reading_->read.name : ""));
    }

    //! The head of a rule that can be about templates: an atom __name__, with its arguments.
    static auto special_atom(Node const &statement) -> std::optional<Term> {
        if (type_of(statement) != clingo_ast_type_statement_rule) { return std::nullopt; }
        auto const head = child(statement, clingo_ast_attribute_head);
        if (type_of(head) != clingo_ast_type_head_simple_literal) { return std::nullopt; }
        auto const literal = child(head, clingo_ast_attribute_literal);
        if (type_of(literal) != clingo_ast_type_literal_symbolic || number_of(literal, clingo_ast_attribute_sign) != 0) { return std::nullopt; }
        auto const atom = child(literal, clingo_ast_attribute_atom);
        if (type_of(atom) == clingo_ast_type_term_function && !string_of(atom, clingo_ast_attribute_name).starts_with("__")) { return std::nullopt; }
        auto term = term_of(atom);
        bool const special = term.type == Term::function && term.text.starts_with("__") && term.text.ends_with("__");
        return special ? std::make_optional(std::move(term)) : std::nullopt;
    }

    void add(Node const &node) {
        if (from_library_ && type_of(node) == clingo_ast_type_statement_program && string_of(node, clingo_ast_attribute_name) == "__application_part__") {
            reading_->read.rules.push_back(nullptr);    // as dumbo-asp writes it
            return;
        }
        if (type_of(node) == clingo_ast_type_statement_program) { (reading_ ? reading_->part.emplace() : part_) = node; }
        if (reading_) {
            reading_->read.rules.push_back(node);
            reading_->written.push_back(node);
        } else {
            res_.push_back(node);
            res_written_.push_back(node);
        }
    }

    //! In a choice, a disjunction or a pool they would be atoms: the next ingredient would read them as facts, and apply the template.
    void check_head(Node const &node) const {
        if (from_library_ || type_of(node) != clingo_ast_type_statement_rule) { return; }
        predicates_of(child(node, clingo_ast_attribute_head), [](std::string const &name, size_t) {
            require(name != "__apply_template__" && name != "__template__" && name != "__end__", name + " must be a fact, without alternatives");
        });
    }

    void statement(Node const &node) {
        auto const atom = special_atom(node);
        auto const name = atom ? atom->text : "";
        if (!block_.empty()) {      // examples and tests are for dumbo-asp
            if (name == "__end_" + block_ + "__") { block_.clear(); }
            return;
        }
        if (type_of(node) == clingo_ast_type_statement_comment && reading_) { return; }
        static std::set<std::string, std::less<>> const known{"__template__", "__end__", "__apply_template__", "__doc__", "__shared_costs__",
            "__test__", "__example__", "__end_test__", "__end_example__", "__topic__", "__input__", "__output__", "__variable__", "__theory__",
            "__clingo_option__", "__static_id__"};
        if (name == "__debug__") {
            add(from_library_ ? node : with_debug(node));     // there it is done
            return;
        }
        if (!known.contains(name)) {
            check_head(node);
            add(node);
            return;
        }
        auto const &arguments = atom->arguments;
        require(children(node, clingo_ast_attribute_body).empty(), name + " must be a fact");
        if (name == "__template__") {
            require(!reading_, "a template cannot be inside of another: __end__ is missing");
            require(arguments.size() == 1 && arguments[0].type == Term::string, "expected __template__(\"name\")");
            auto const &title = arguments[0].text;
            require(!templates_.contains(title), "the template " + title + " is already defined");
            reading_.emplace();
            reading_->read.name = title;
            reading_->read.from_library = from_library_;
            reading_->statement = node;
        } else if (name == "__apply_template__") {
            apply(node, arguments);
        } else if (name == "__theory__" && !reading_) {
            std::map<std::string, std::set<std::string>> theories;
            add_theory(theories, arguments);
            check_theories("the program", theories);
        } else if (name == "__test__" || name == "__example__") {
            require(name == "__test__" || reading_, "__example__ is only for templates");
            block_ = name == "__test__" ? "test" : "example";
        } else if (name == "__clingo_option__" && !reading_) {
            // a suggestion for who runs the program
        } else {
            require(reading_.has_value(), name + " is only for templates: __template__ is missing");
            metadata(name, arguments);
        }
    }

    static auto constants_of(Node const &rule) -> std::vector<std::string> {
        if (type_of(rule) == clingo_ast_type_statement_const) { return {string_of(rule, clingo_ast_attribute_name)}; }
        std::vector<std::string> res;
        if (type_of(rule) == clingo_ast_type_statement_program) {
            clingo_string_t const *data = nullptr;
            size_t size = 0;
            check(clingo_ast_attribute_get_string_array(rule.get(), clingo_ast_attribute_arguments, &data, &size));
            for (size_t i = 0; i < size; ++i) { res.emplace_back(data[i].data, data[i].size); }
        }
        return res;
    }

    void metadata(std::string const &name, std::vector<Term> const &arguments) {
        auto &read = reading_->read;
        if (name == "__end__") {
            auto const where = " (in the template " + read.name + ")";
            auto const end = current_;
            check_names(reading_->applications, where, current_);
            check_arities(reading_->written, reading_->applications, read.interface, where, current_);
            current_ = end;
            for (auto const &rule : read.rules) {
                if (rule != nullptr) {
                    predicates_of(rule, [&read](auto const &predicate, size_t arity) { read.predicates.emplace(predicate, arity); });
                    theory_variables_of(rule, read.theory_variables);
                }
            }
            for (auto const &rule : read.rules) {   // a constant is not a variable
                if (rule != nullptr) {
                    for (auto const &x : constants_of(rule)) { read.theory_variables.erase({x, 0}); }
                }
            }
            if (read.static_id.empty()) { read.static_id = next_id(); }
            auto const title = read.name;
            templates_.emplace(title, std::move(read));
            reading_.reset();
        } else if (name == "__shared_costs__") {
            read.shared_costs = true;
        } else if (name == "__doc__") {
            require(std::ranges::all_of(arguments, [](Term const &x) { return x.type == Term::string; }), "expected __doc__(\"text\")");
            for (auto const &x : arguments) { read.documentation += (read.documentation.empty() ? "" : "\n") + x.text; }
        } else if (name == "__static_id__") {
            require(from_library_ && arguments.size() == 1, "unexpected __static_id__");
            read.static_id = arguments[0].text;
        } else if (name == "__theory__") {
            add_theory(read.theories, arguments);
        } else if (name == "__input__" || name == "__output__" || name == "__variable__") {
            // __input__(link(From,To), "description", optional), or __input__(link, 2, "description", optional)
            bool const by_arity = arguments.size() > 1 && arguments[1].type == Term::number;
            require(!arguments.empty() && !arguments[0].text.empty() && (by_arity ? arguments[0].type != Term::other && arguments[0].arguments.empty()
                    : arguments[0].type == Term::function && !arguments[0].arguments.empty()),
                "expected " + name + "(name(Argument,...), \"description\") or " + name + "(name, arity, \"description\")");
            Declared declared{{arguments[0].text, by_arity ? std::stoul(arguments[1].text) : arguments[0].arguments.size()}};
            declared.input = name == "__input__";
            declared.output = name == "__output__";
            declared.optional = declared.input && ((arguments.back().is_constant() && arguments.size() > 1 && arguments.back().text == "optional") ||
                std::ranges::any_of(arguments, [](Term const &x) { return x.type == Term::string && x.text.starts_with("optional"); }));
            read.interface.push_back(std::move(declared));
        } else {
            require(name != "__end_test__" && name != "__end_example__", name + " without a block to close");
        }
    }

    //! __theory__(name, "--option=value", ...)
    static void add_theory(std::map<std::string, std::set<std::string>> &theories, std::vector<Term> const &arguments) {
        require(!arguments.empty() && arguments[0].is_constant(), "expected __theory__(name)");
        auto const &name = arguments[0].text;
        require(name == "dl" || name == "clingcon" || name == "lpx", "unknown theory " + name + ": expected one of dl, clingcon, lpx");
        auto &options = theories[name];
        for (size_t i = 1; i < arguments.size(); ++i) {
            require(arguments[i].type == Term::string, "options of a theory are given as strings: __theory__(" + name + ", \"--option=value\")");
            auto const &option = arguments[i].text;
            auto const key = option.substr(0, option.find('='));
            require(key.size() > 2 && key.starts_with("--") && key.find_first_not_of("abcdefghijklmnopqrstuvwxyz0123456789-") == std::string::npos,
                    "malformed theory option " + option + ": expected --flag or --key=value");
            options.insert(option);
        }
    }

    //! If the program is only expanded, who solves it still needs the options.
    void check_theories(std::string const &who, std::map<std::string, std::set<std::string>> const &theories) {
        if (!solve_) {
            for (auto const &[name, options] : theories) {
                for (auto const &option : options) {
                    std::string text;
                    for (char const c : option) { text += c == '"' || c == '\\' ? std::string{'\\', c} : c == '\n' ? "\\n" : std::string{c}; }
                    if (theory_options_.emplace(name, option).second) { add(parse("__theory__(" + name + ",\"" + text + "\").")); }
                }
            }
            return;
        }
        for (auto const &[name, options] : theories) {
            require(name == solver_, who + " needs the solver of a theory (" + name + (name == "lpx" ? "), which is not in ASP Chef: it has clingo-dl (dl) and clingcon"
                : solver_.empty() ? "), which has not been loaded" : "), and the program has already another one (" + solver_ + "): use only one of them"));
            for (auto const &option : options) {
                auto const key = option.substr(0, option.find('='));
                for (auto const &other : *solver_options_) {
                    require(other == option || other.substr(0, other.find('=')) != key, "conflicting theory options " + other + " and " + option);
                }
                solver_options_->insert(option);
            }
        }
    }

    static auto mapping_of(std::vector<Term> const &arguments) -> Names {
        Names mapping;
        for (size_t i = 1; i < arguments.size(); ++i) {
            auto const &pair = arguments[i];
            char const *expected = "expected pairs as (predicate of the template, predicate of the program); the first can have its arity: (link(2), edge)";
            require(pair.type == Term::function && pair.text.empty() && pair.arguments.size() == 2 && pair.arguments[1].is_constant(), expected);
            auto const &from = pair.arguments[0];
            bool const has_arity = from.arguments.size() == 1 && from.arguments[0].type == Term::number;
            require(from.type == Term::function && !from.text.empty() && (from.arguments.empty() || has_arity), expected);
            require(!from.text.starts_with("__"), "the local predicate " + from.text + " cannot be renamed");
            mapping[from.text + (has_arity ? "/" + from.arguments[0].text : "")] = pair.arguments[1].text;
        }
        return mapping;
    }

    void apply(Node const &node, std::vector<Term> const &arguments) {
        require(!arguments.empty() && arguments[0].type == Term::string,
                "expected __apply_template__(\"name\", (predicate of the template, predicate of the program), ...)");
        auto const it = templates_.find(arguments[0].text);
        require(it != templates_.end(), "unknown template: " + arguments[0].text +
            (reading_ && reading_->read.name == arguments[0].text ? " (a template cannot apply itself)" : ""));
        auto const &applied = it->second;
        auto const mapping = mapping_of(arguments);
        (reading_ ? reading_->applications : applications_).push_back({&applied, mapping, node});
        if (reading_) {
            for (auto const &[name, options] : applied.theories) { reading_->read.theories[name].insert(options.begin(), options.end()); }
        } else {
            check_theories("the template " + applied.name, applied.theories);
        }
        restore_part(instantiate(applied, mapping, node));
    }

    [[nodiscard]] auto instantiate(Template const &applied, Names const &mapping, Node const &application) -> Nodes {
        auto const id = next_id();
        Rewriter rewriter{lib_, mapping};
        auto const local = [&](std::string const &name) {
            return name.starts_with("__static_") ? name.substr(1) + "_" + applied.static_id : name + "_" + id;
        };
        for (auto const &[name, arity] : applied.predicates) {
            if (is_local(name)) { rewriter.names[name] = local(name); }
        }
        for (auto const &x : applied.theory_variables) {
            auto name = is_local(x.first) ? local(x.first) : renamed(mapping, x.first, x.second);
            if (name != x.first) { rewriter.theory_names[text_of(x)] = std::move(name); }
        }
        // the line in a library says nothing to who reads the error
        if (applied.from_library) { rewriter.location = location_of(application); }
        if (!applied.shared_costs) {
            rewriter.cost_term = children(child(parse(":~ . [0,\"__application_" + id + "\"]"), clingo_ast_attribute_tuple), clingo_ast_attribute_terms)[0];
        }
        instantiated_ += applied.rules.size();
        require(instantiated_ <= MAX_RULES, "the templates give more than " + std::to_string(MAX_RULES) + " rules");
        Nodes res;
        res.reserve(applied.rules.size());
        for (auto const &rule : applied.rules) { res.push_back(rule != nullptr ? rewriter.rewrite(rule) : nullptr); }
        return res;
    }

    //! Adds the rules of an application: after its #program statements, back to the part where it is applied.
    void restore_part(Nodes rules) {
        auto &res = reading_ ? reading_->read.rules : res_;
        Node const restore = reading_ ? reading_->part.value_or(nullptr) : part_;   // null: not known yet
        auto const is_part = [](Node const &x) { return x == nullptr || type_of(x) == clingo_ast_type_statement_program; };
        std::ranges::replace(rules, nullptr, restore);
        auto const last = std::find_if(rules.rbegin(), rules.rend(), is_part);
        bool const add_restore = last != rules.rend() && (*last == nullptr ? restore != nullptr : restore == nullptr || text_of(*last) != text_of(restore));
        std::ranges::move(rules, std::back_inserter(res));
        if (add_restore) { res.push_back(restore); }
    }

    //! __debug__(...) :- body. holds only without __debug_off__.
    [[nodiscard]] auto with_debug(Node const &rule) const -> Node {
        auto body = children(rule, clingo_ast_attribute_body);
        body.push_back(not_debug_off_);
        std::vector<clingo_ast_t const *> pointers;
        for (auto const &x : body) { pointers.push_back(x.get()); }
        auto const head = child(rule, clingo_ast_attribute_head);
        std::vector<clingo_ast_value_t> values(3);
        values[0].type = clingo_ast_value_type_location;
        values[0].location = location_of(rule);
        values[1].type = clingo_ast_value_type_ast;
        values[1].ast = head.get();
        values[2].type = clingo_ast_value_type_ast_array;
        values[2].ast_array = {pointers.data(), pointers.size()};
        clingo_ast_t *res = nullptr;
        check(clingo_ast_construct(lib_, clingo_ast_type_statement_rule, values.data(), values.size(), &res));
        return own(res);
    }

    clingo_lib_t *lib_;
    clingo_control_t *control_;
    clingo_logger_t *logger_;
    bool solve_;
    std::string solver_;
    std::set<std::string> *solver_options_;
    std::set<std::pair<std::string, std::string>> theory_options_;     // already in the expanded program
    std::string prefix_;
    size_t ids_ = 0;
    size_t instantiated_ = 0;
    bool from_library_ = false;
    Node base_, not_debug_off_, current_;
    std::map<std::string, Template, std::less<>> templates_;
    std::optional<Reading> reading_;
    std::string block_;     // the end of the block that is being skipped: test, example
    Node part_;             // the last #program
    Nodes res_;
    Nodes res_written_;     // without the rules of the templates
    std::vector<Application> applications_;
};

auto json(std::string const &text) -> std::string {
    std::string res = "\"";
    for (char const c : text) {
        if (c == '"' || c == '\\') {
            res += {'\\', c};
        } else if (static_cast<unsigned char>(c) < ' ') {
            char code[8];
            std::snprintf(code, sizeof(code), "\\u%04x", static_cast<unsigned>(c));
            res += code;
        } else {
            res += c;
        }
    }
    return res + '"';
}

auto json(Template const &x) -> std::string {
    std::string rules;
    // null: the part of who applies it
    for (auto const &rule : x.rules) { rules += (rules.empty() ? "" : "\n") + (rule != nullptr ? text_of(rule) : "#program base."); }
    std::set<std::string> predicates;
    for (auto const &predicate : x.predicates) {
        if (!predicate.first.starts_with("__")) { predicates.insert(json(text_of(predicate))); }
    }
    return "{\"name\":" + json(x.name) + ",\"documentation\":" + json(x.documentation) + ",\"predicates\":[" +
        join(predicates, [](auto const &text) { return text; }) + "],\"program\":" + json(rules) + "}";
}

auto digest(std::string const &text) -> std::string {
    uint64_t hash = 14695981039346656037ULL;    // FNV-1a
    for (unsigned char c : text) { hash = (hash ^ c) * 1099511628211ULL; }
    char res[18];
    std::snprintf(res, sizeof(res), "h%08x", static_cast<unsigned>(hash ^ (hash >> 32U)));
    return res;
}

} // namespace

auto may_have_templates(std::string const &program) -> bool {
    auto const has = [&program](char const *name) { return program.find(name) != std::string::npos; };
    return has("__apply_template__") || has("__template__") || has("__theory__");
}

//! Reads the program, and gives the reader to `use`; the errors of templates go to the logger.
template <class Use>
auto read_templates(clingo_lib_t *lib, clingo_control_t *control, clingo_logger_t *logger, std::string const &program,
                    TemplateOptions const &options, Use const &use) -> bool {
    std::optional<Expander> expander;
    try {
        expander.emplace(lib, control, logger, options, options.prefix.empty() ? digest(program) : options.prefix);
        expander->read_library(options.library);
        auto const statements = expander->expand(program);
        return use(*expander, statements);
    } catch (TemplateError const &error) {
        clingo_message_t message{};
        message.code = clingo_message_code_error;
        message.text = error.message.data();
        message.size = error.message.size();
        message.location = expander && expander->current() != nullptr ? location_of(expander->current()) : nullptr;
        clingo_logger_log(logger, &message);
        std::string_view const summary = "expansion of the templates failed";
        return clingo_set_error(clingo_result_runtime, summary.data(), summary.size()), false;
    } catch (ClingoError const &) {
        return false;
    }
}

auto expand_templates(clingo_lib_t *lib, clingo_control_t *control, clingo_logger_t *logger, std::string const &program,
                      TemplateOptions const &options, std::function<bool(clingo_ast_t *)> const &add) -> bool {
    return read_templates(lib, control, logger, program, options, [&add](Expander const &, Nodes const &statements) {
        return std::ranges::all_of(statements, [&add](Node const &x) { return add(x.get()); });
    });
}

auto describe_templates(clingo_lib_t *lib, clingo_logger_t *logger, std::string const &program, TemplateOptions const &options,
                        std::function<void(std::string const &)> const &add) -> bool {
    return read_templates(lib, nullptr, logger, program, options, [&add](Expander const &expander, Nodes const &) {
        for (auto const &[name, x] : expander.templates()) {
            if (!x.from_library) { add(json(x)); }
        }
        return true;
    });
}
