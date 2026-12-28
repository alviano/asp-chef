#include "theory.hh"

#ifndef THEORY_DL

auto Theory::name() -> char const * { return ""; }
auto Theory::create(clingo_lib_t *) -> bool { return true; }
void Theory::destroy() {}
auto Theory::start(clingo_control_t *) -> bool { return true; }
auto Theory::configure(clingo_control_t *, std::set<std::string> const &) -> bool { return true; }
auto Theory::add(clingo_program_t *program, clingo_ast_t *statement) -> bool { return clingo_program_add(program, statement); }
auto Theory::get() const -> clingo_theory_t const * { return nullptr; }

#else

#include <clingo-dl.h>
#include <clingo/config.h>
#include <clingo/model.h>
#include <clingo/symbol.hh>

#include <algorithm>
#include <charconv>
#include <string_view>
#include <vector>

namespace {

//! What `on_model` of the theory below needs; a program is run at a time.
clingo_theory_t const *running = nullptr;
clingo_lib_t *running_lib = nullptr;

auto failed(std::string const &message) -> bool {
    clingo_set_error(clingo_result_runtime, message.data(), message.size());
    return false;
}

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

auto add_values(clingo_model_t *model) -> bool {
    CLINGO_TRY {
        using Clingo::Detail::handle_error;
        clingo_model_type_t type = 0;
        handle_error(clingo_model_type(model, &type));
        if (type != clingo_model_type_stable_model) { return true; }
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
            atoms.push_back(Clingo::Function(lib, "__value__", {name, to_symbol(lib, value)}));
        }
        std::vector<clingo_symbol_t> symbols;
        for (auto const &x : atoms) { symbols.push_back(c_cast(x)); }
        handle_error(clingo_model_extend(model, symbols.data(), symbols.size()));
    }
    CLINGO_CATCH;
}

} // namespace

auto Theory::name() -> char const * { return "dl"; }

auto Theory::create(clingo_lib_t *lib) -> bool {
    lib_ = lib;
    if (!clingodl_create(lib, &theory_)) { return false; }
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

auto Theory::configure(clingo_control_t *control, std::set<std::string> const &options) -> bool {
    clingo_config_t *config = nullptr;
    clingo_id_t root = 0;
    clingo_id_t group = 0;
    bool found = false;
    std::string_view const name = "clingo_dl";
    if (!clingo_control_config(control, &config) || !clingo_config_root(config, &root) ||
        !clingo_config_map_at(config, root, name.data(), name.size(), &group, &found)) {
        return false;
    }
    for (auto const &option : options) {
        auto const end = option.find('=');
        auto key = option.substr(2, end == std::string::npos ? end : end - 2);
        std::ranges::replace(key, '-', '_');
        auto const value = end == std::string::npos ? "1" : option.substr(end + 1);
        clingo_id_t id = 0;
        // its answers are not those of clingo: the last one would say that there is no better model, i.e., "unsatisfiable"
        if (key.starts_with("minimize")) { return failed("the option " + option + " of clingo-dl is not supported in ASP Chef: use a bound, &diff{ x - 0 } <= B, and minimize B"); }
        if (!clingo_config_map_at(config, group, key.data(), key.size(), &id, &found)) { return false; }
        if (!found || !clingo_config_value_set(config, id, value.data(), value.size())) {
            return failed("clingo-dl does not accept the option " + option);
        }
    }
    return true;
}

auto Theory::add(clingo_program_t *program, clingo_ast_t *statement) -> bool {
    return theory_.rewrite_ast(theory_.self, statement, [](clingo_ast_t *x, void *data) {
        return clingo_program_add(static_cast<clingo_program_t *>(data), x);
    }, program);
}

auto Theory::get() const -> clingo_theory_t const * { return &with_values_; }

#endif
