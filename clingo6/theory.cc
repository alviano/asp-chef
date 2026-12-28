#include "theory.hh"

#if !defined(THEORY_DL) && !defined(THEORY_CLINGCON) && !defined(THEORY_LPX)

auto Theory::name() -> char const * { return ""; }
auto Theory::create(clingo_lib_t *) -> bool { return true; }
void Theory::destroy() {}
auto Theory::start(clingo_control_t *) -> bool { return true; }
auto Theory::configure(clingo_control_t *, std::set<std::string> const &) -> bool { return true; }
auto Theory::add(clingo_program_t *program, clingo_ast_t *statement) -> bool { return clingo_program_add(program, statement); }
auto Theory::register_options(clingo_options_t *) -> bool { return true; }
auto Theory::get() const -> clingo_theory_t const * { return nullptr; }

#else

#if defined(THEORY_DL)
#include <clingo-dl.h>
#elif defined(THEORY_LPX)
#include <clingo-lpx.h>
#else
#include <clingcon.h>
#endif
#include <clingo/ast.hh>
#include <clingo/config.h>
#include <clingo/model.h>
#include <clingo/symbol.hh>

#include <algorithm>
#include <charconv>
#include <memory>
#include <string_view>
#include <utility>
#include <vector>

namespace {

#if defined(THEORY_DL)
constexpr auto NAME = "dl";
constexpr auto SOLVER = "clingo-dl";
constexpr std::string_view GROUP = "clingo_dl";     // of its options in the configuration of clingo
constexpr auto create_theory = clingodl_create;
// in clingo-dl.patch
extern "C" auto clingodl_objective(clingo_theory_t const *theory, clingo_symbol_t symbol) -> bool;  // is it the variable of &minimize?
extern "C" auto clingodl_shown(clingo_theory_t const *theory, clingo_symbol_t symbol) -> bool;      // as &show says
#elif defined(THEORY_LPX)
constexpr auto NAME = "lpx";
constexpr auto SOLVER = "clingo-lpx";
constexpr std::string_view GROUP = "lpx";
// in clingo-lpx.patch
extern "C" void clingolpx_automatic(clingo_theory_t const *theory);     // --strict and --rewrite-constraints only if they are needed
extern "C" auto clingolpx_add_values(clingo_theory_t const *theory, clingo_model_t *model) -> bool;
auto create_theory(clingo_lib_t *lib, clingo_theory_t *theory) -> bool {
    if (!clingolpx_create(lib, theory)) { return false; }
    clingolpx_automatic(theory);
    return true;
}
#else
constexpr auto NAME = "clingcon";
constexpr auto SOLVER = "clingcon";
constexpr std::string_view GROUP = "clingcon";
constexpr auto create_theory = clingcon_create;
#endif

//! What `on_model` of the theory below needs; a program is run at a time.
clingo_theory_t const *running = nullptr;
clingo_lib_t *running_lib = nullptr;

auto failed(std::string const &message) -> bool {
    clingo_set_error(clingo_result_runtime, message.data(), message.size());
    return false;
}

#ifdef THEORY_DL
auto to_symbol(Clingo::Library const &lib, clingo_theory_value_t const &value) -> Clingo::Symbol {
    switch (value.type) {
        case clingo_theory_value_type_int: return Clingo::Number(value.int_number);
        case clingo_theory_value_type_symbol: return Clingo::Symbol{value.symbol, false};     // to be released: a decimal, or a large integer
        default: break;
    }
    // --rdl: floating point numbers, that are strings as in dumbo-asp
    char text[64];
    auto const end = std::to_chars(text, text + sizeof(text), value.double_number).ptr;
    std::string res{text, end};
    return Clingo::String(lib, res.find_first_of(".en") == std::string::npos ? res + ".0" : res);
}
#endif

auto add_values(clingo_model_t *model) -> bool {
    CLINGO_TRY {
        using Clingo::Detail::handle_error;
        clingo_model_type_t type = 0;
        handle_error(clingo_model_type(model, &type));
        if (type != clingo_model_type_stable_model) { return true; }
#if defined(THEORY_LPX)
        handle_error(clingolpx_add_values(running, model));
#elif defined(THEORY_CLINGCON)
        // it adds the values by itself (clingcon.patch), and has to know the models: the next ones must have a lower cost
        handle_error(running->on_model(running->self, model));
#else
        clingo_id_t thread = 0;
        handle_error(clingo_model_thread_id(model, &thread));
        Clingo::Library const lib{running_lib, true};
        std::vector<Clingo::Symbol> atoms;
        bool init = true;
        bool has_value = false;
        for (size_t index = 0;;) {
            handle_error(running->assignment_next(running->self, thread, &init, &index, &has_value));
            if (!has_value) { break; }
            clingo_symbol_t variable{};
            clingo_theory_value_t value{};
            handle_error(running->assignment_get_value(running->self, thread, index, &variable, &value, &has_value));
            Clingo::Symbol const name{variable, false};
            auto const number = to_symbol(lib, value);
            if (clingodl_objective(running, variable)) { atoms.push_back(Clingo::Function(lib, "__csp_cost", {Clingo::String(lib, number.to_string())})); }
            if (clingodl_shown(running, variable)) { atoms.push_back(Clingo::Function(lib, "__value__", {name, number})); }
        }
        std::vector<clingo_symbol_t> symbols;
        for (auto const &x : atoms) { symbols.push_back(c_cast(x)); }
        handle_error(clingo_model_extend(model, symbols.data(), symbols.size()));
#endif
    }
    CLINGO_CATCH;
}

#ifdef THEORY_CLINGCON
using Node = std::unique_ptr<clingo_ast_t, decltype(&clingo_ast_free)>;

auto child(clingo_ast_t *node, clingo_ast_attribute_t attribute) -> Node {     // null if it is optional and missing
    clingo_ast_t *value = nullptr;
    Clingo::Detail::handle_error(clingo_ast_attribute_get_ast(node, attribute, &value));
    return {value, clingo_ast_free};
}

auto children(clingo_ast_t *node, clingo_ast_attribute_t attribute) -> std::vector<Node> {
    clingo_ast_t **value = nullptr;
    size_t size = 0;
    Clingo::Detail::handle_error(clingo_ast_attribute_get_ast_array(node, attribute, &value, &size));
    std::vector<Node> res;
    for (size_t i = 0; i < size; ++i) { res.emplace_back(std::exchange(value[i], nullptr), clingo_ast_free); }
    clingo_ast_array_free(value, size);
    return res;
}

auto text_of(clingo_ast_t *node) -> std::string {
    clingo_string_builder_t *builder = nullptr;
    Clingo::Detail::handle_error(clingo_string_builder_new(&builder));
    std::unique_ptr<clingo_string_builder_t, decltype(&clingo_string_builder_free)> const guard{builder, clingo_string_builder_free};
    clingo_string_t text{};
    Clingo::Detail::handle_error(clingo_ast_to_string(node, builder) && clingo_string_builder_string(builder, &text));
    return {text.data, text.size};
}

auto joined(std::vector<Node> const &nodes, char const *separator) -> std::string {
    std::string res;
    for (auto const &x : nodes) { res += (res.empty() ? "" : separator) + text_of(x.get()); }
    return res;
}

//! The rules for the atoms __csp_weak(weight,priority,t(terms)) of a weak constraint, or of the elements of #minimize and #maximize.
auto weak_as_atoms(clingo_ast_t *statement, clingo_ast_type_t type) -> std::string {
    std::string rules;
    auto const add = [&rules](clingo_ast_t *tuple, std::vector<Node> const &body, bool maximize) {
        auto const priority = child(tuple, clingo_ast_attribute_priority);
        auto const terms = joined(children(tuple, clingo_ast_attribute_terms), ",");
        auto const weight = "(" + text_of(child(tuple, clingo_ast_attribute_weight).get()) + ")";
        rules += std::string{"__csp_weak("} + (maximize ? "-" : "") + weight + "," + (priority ? text_of(priority.get()) : "0") + ",t" + (terms.empty() ? "" : "(" + terms + ")") + ")" +
            (body.empty() ? "" : " :- ") + joined(body, "; ") + ".\n";
    };
    if (type == clingo_ast_type_statement_weak_constraint) {
        add(child(statement, clingo_ast_attribute_tuple).get(), children(statement, clingo_ast_attribute_body), false);
        return rules;
    }
    int maximize = 0;
    Clingo::Detail::handle_error(clingo_ast_attribute_get_number(statement, clingo_ast_attribute_optimize_type, &maximize));
    for (auto const &element : children(statement, clingo_ast_attribute_elements)) {
        add(child(element.get(), clingo_ast_attribute_tuple).get(), children(element.get(), clingo_ast_attribute_condition), maximize == Clingo::AST::OptimizeType::maximize);
    }
    return rules;
}
#endif

} // namespace

auto Theory::name() -> char const * { return NAME; }

auto Theory::create(clingo_lib_t *lib) -> bool {
    lib_ = lib;
    if (!create_theory(lib, &theory_)) { return false; }
    with_values_ = theory_;
    with_values_.on_model = [](void *, clingo_model_t *model) { return add_values(model); };
    running = &theory_;
    running_lib = lib;
    return true;
}

void Theory::destroy() {
    if (theory_.destroy != nullptr) { theory_.destroy(theory_.self); }
    theory_ = {};
}

auto Theory::start(clingo_control_t *control) -> bool { return theory_.register_theory(theory_.self, control); }

auto Theory::register_options(clingo_options_t *options) -> bool {
    std::string_view const group = "ASP Chef";
    std::string_view const name = "@2,weak-in-objective";
    std::string_view const description = "Weak constraints are a part of the objective of the theory";
    return theory_.register_options(theory_.self, options) &&     // as its command does: for clingcon, it changes how clingo searches
        clingo_options_add_flag(options, group.data(), group.size(), name.data(), name.size(), description.data(), description.size(), &weak_in_objective_);
}

auto Theory::configure(clingo_control_t *control, std::set<std::string> const &options) -> bool {
    clingo_config_t *config = nullptr;
    clingo_id_t root = 0;
    clingo_id_t group = 0;
    bool found = false;
    if (!clingo_control_config(control, &config) || !clingo_config_root(config, &root) ||
        !clingo_config_map_at(config, root, GROUP.data(), GROUP.size(), &group, &found)) {
        return false;
    }
    for (auto const &option : options) {
        auto const end = option.find('=');
        auto key = option.substr(2, end == std::string::npos ? end : end - 2);
        std::ranges::replace(key, '-', '_');
        auto const value = end == std::string::npos ? "1" : option.substr(end + 1);
        clingo_id_t id = 0;
#ifdef THEORY_DL
        // its answers are not those of clingo: the last one would say that there is no better model, i.e., "unsatisfiable"
        if (key == "minimize_variable") { return failed("the option " + option + " of clingo-dl is not supported in ASP Chef: write &minimize{ x }, in Optimize"); }
#endif
        if (!clingo_config_map_at(config, group, key.data(), key.size(), &id, &found)) { return false; }
        if (!found || !clingo_config_value_set(config, id, value.data(), value.size())) {
            return failed(std::string{SOLVER} + " does not accept the option " + option);
        }
    }
    return true;
}

auto Theory::add(clingo_program_t *program, clingo_ast_t *statement) -> bool {
#ifdef THEORY_CLINGCON
    clingo_ast_type_t type = 0;
    if (weak_in_objective_ && clingo_ast_get_type(statement, &type) &&
        (type == clingo_ast_type_statement_weak_constraint || type == clingo_ast_type_statement_optimize)) {
        // what is paid is in atoms, once for each different tuple, and the objective has their weights
        std::string rules;
        auto const read = [&]() -> bool {
            CLINGO_TRY { rules = weak_as_atoms(statement, type); }
            CLINGO_CATCH;
        };
        if (!read()) { return false; }
        // what is not a number is ignored with a warning, as clingo does: here it would be the name of a variable
        if (!std::exchange(has_weak_, true)) { rules += "&minimize{ W@P : __csp_weak(W,P,T), X = W+0, Y = P+0 }."; }
        struct Data { Theory *theory; clingo_program_t *program; } data{this, program};
        return clingo_ast_parse_string(lib_, rules.data(), rules.size(), nullptr, nullptr, [](clingo_ast_t *x, void *data) {
            auto const &[theory, program] = *static_cast<Data *>(data);
            return theory->add(program, x);
        }, &data);
    }
#endif
    return theory_.rewrite_ast(theory_.self, statement, [](clingo_ast_t *x, void *data) {
        return clingo_program_add(static_cast<clingo_program_t *>(data), x);
    }, program);
}

auto Theory::get() const -> clingo_theory_t const * { return &with_values_; }

#endif
