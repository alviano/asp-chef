// clingo 6 for ASP Chef: the function of clingo-wasm (clingo 5), run(program, options), and Lua.
#include "lua_script.hh"

#include <clingo/app.h>
#include <clingo/control.h>

#include <emscripten.h>

#include <algorithm>
#include <cstdio>
#include <cstdlib>
#include <sstream>
#include <string>
#include <vector>

extern "C" void clingo_reset_decimals();     // in decimals.patch

//! Runs a program, that is released: it comes from stringToNewUTF8. As a string of ccall it would be in the stack, which a
//! program of 1 MB (e.g., the facts of a table) fills: clingo crashed, or never ended.
extern "C" EMSCRIPTEN_KEEPALIVE auto run(char *program, char const *options) -> int {
    std::string input = program;
    std::free(program);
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
            auto &text = *static_cast<std::string *>(data);
            return clingo_control_parse_string(control, text.data(), text.size()) && clingo_control_main(control, nullptr);
        },
        nullptr, nullptr, nullptr,
    };
    clingo_reset_decimals();    // of the previous program
    int code = 1;
    clingo_lib_t *lib = nullptr;
    if (clingo_lib_new(clingo_lib_flags_slotted | clingo_lib_flags_fast_release, &lib) && register_lua(lib)) {
        clingo_main(lib, c_args.data(), c_args.size(), &app, &input, nullptr, &code);
    }
    clingo_lib_release(lib);
    std::fflush(stdout);
    std::fflush(stderr);
    return code;
}
