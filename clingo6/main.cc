// clingo 6 for ASP Chef: the function of clingo-wasm (clingo 5), run(program, options), and Lua.
#include "lua_script.hh"
#include "templates.hh"
#include "theory.hh"

#include <clingo/app.h>
#include <clingo/control.h>

#include <emscripten.h>

#include <algorithm>
#include <cstdio>
#include <cstdlib>
#include <sstream>
#include <string>
#include <utility>
#include <vector>

extern "C" void clingo_reset_decimals();     // in decimals.patch

//! What clingo runs.
struct Input {
    clingo_lib_t *lib;
    std::string program;
    std::string templates;
    Theory theory{};
};

auto taken(char *text) -> std::string {
    std::string res = text != nullptr ? text : "";
    std::free(text);
    return res;
}

auto parse(clingo_control_t *control, Input &input) -> bool {
    if (!input.theory && !may_have_templates(input.program)) {
        return clingo_control_parse_string(control, input.program.data(), input.program.size());
    }
    auto *logger = clingo_control_logger(control);
    clingo_program_t *program = nullptr;
    if (!may_have_templates(input.program)) {   // each statement goes to the theory as soon as it is read
        struct Data { Theory &theory; clingo_program_t *program; } data{input.theory, nullptr};
        bool const res = clingo_program_new(input.lib, logger, &data.program) && input.theory.start(control) &&
            clingo_ast_parse_string(input.lib, input.program.data(), input.program.size(), control, logger, [](clingo_ast_t *statement, void *data) {
                auto &[theory, program] = *static_cast<Data *>(data);
                return theory.add(program, statement);
            }, &data) &&
            clingo_control_join(control, data.program);
        clingo_program_free(data.program);
        return res;
    }
    std::set<std::string> theory_options;
    TemplateOptions const options{.library = input.templates, .prefix = "", .solver = input.theory.name(), .solver_options = &theory_options};
    bool first = true;      // the options are known after the expansion
    bool const res = clingo_program_new(input.lib, logger, &program) && input.theory.start(control) &&
        expand_templates(input.lib, control, logger, input.program, options, [&](clingo_ast_t *statement) {
            return (!std::exchange(first, false) || input.theory.configure(control, theory_options)) && input.theory.add(program, statement);
        }) &&
        (!first || input.theory.configure(control, theory_options)) &&
        clingo_control_join(control, program);
    clingo_program_free(program);
    return res;
}

//! Runs a program, that is released: it comes from stringToNewUTF8. As a string of ccall it would be in the stack, which a
//! program of 1 MB (e.g., the facts of a table) fills: clingo crashed, or never ended. Also the text of the templates that
//! the program can apply, besides its own, is released.
extern "C" EMSCRIPTEN_KEEPALIVE auto run(char *program, char const *options, char *templates) -> int {
    Input input{nullptr, taken(program), taken(templates), {}};
    std::vector<std::string> args;
    std::istringstream stream{options};
    for (std::string option; stream >> option;) {
        args.push_back(option);
    }
    std::vector<clingo_string_t> c_args(args.size());
    std::ranges::transform(args, c_args.begin(), [](auto const &arg) { return clingo_string_t{arg.data(), arg.size()}; });

    static clingo_application_t app = {
        nullptr, nullptr, nullptr,
        [](clingo_control_t *control, clingo_string_t const *, size_t, void *data) -> bool {
            return parse(control, *static_cast<Input *>(data)) && clingo_control_main(control, static_cast<Input *>(data)->theory.get());
        },
        nullptr,
        [](clingo_options_t *options, void *data) -> bool { return static_cast<Input *>(data)->theory.register_options(options); },
        nullptr,
    };
    clingo_reset_decimals();    // of the previous program
    int code = 1;
    if (clingo_lib_new(clingo_lib_flags_slotted | clingo_lib_flags_fast_release, &input.lib) && register_lua(input.lib) && input.theory.create(input.lib)) {
        clingo_main(input.lib, c_args.data(), c_args.size(), &app, &input, nullptr, &code);
    }
    input.theory.destroy();
    clingo_lib_release(input.lib);
    std::fflush(stdout);
    std::fflush(stderr);
    return code;
}

//! Calls clingo without solving.
template <class Call>
auto without_solving(Call const &call) -> int {
    clingo_reset_decimals();
    clingo_lib_t *lib = nullptr;
    clingo_logger_t *logger = nullptr;
    bool const success = clingo_lib_new(clingo_lib_flags_slotted | clingo_lib_flags_fast_release, &lib) &&
        clingo_logger_new(nullptr, nullptr, nullptr, 20, &logger) && call(lib, logger);
    clingo_logger_release(logger);
    clingo_lib_release(lib);
    std::fflush(stdout);
    std::fflush(stderr);
    return success ? 0 : 1;
}

//! Writes the program with the rules of the templates that it applies, one for each line.
extern "C" EMSCRIPTEN_KEEPALIVE auto expand(char *program, char *templates, char const *prefix) -> int {
    std::string const text = taken(program);
    TemplateOptions const options{.library = taken(templates), .prefix = prefix, .solve = false};
    return without_solving([&](clingo_lib_t *lib, clingo_logger_t *logger) {
        clingo_string_builder_t *builder = nullptr;
        bool const success = clingo_string_builder_new(&builder) &&
            expand_templates(lib, nullptr, logger, text, options, [builder](clingo_ast_t *statement) {
                clingo_string_t line{};
                clingo_string_builder_clear(builder);
                if (!clingo_ast_to_string(statement, builder) || !clingo_string_builder_string(builder, &line)) { return false; }
                std::printf("%.*s\n", static_cast<int>(line.size), line.data);
                return true;
            });
        clingo_string_builder_free(builder);
        return success;
    });
}

//! Writes the templates that the program defines, as JSON, one for each line.
extern "C" EMSCRIPTEN_KEEPALIVE auto describe(char *program, char *templates) -> int {
    std::string const text = taken(program);
    TemplateOptions const options{.library = taken(templates), .prefix = "", .solve = false};
    return without_solving([&](clingo_lib_t *lib, clingo_logger_t *logger) {
        return describe_templates(lib, logger, text, options, [](std::string const &x) { std::printf("%s\n", x.c_str()); });
    });
}
