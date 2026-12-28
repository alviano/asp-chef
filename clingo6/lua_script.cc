// Lua in clingo 6, that has no Lua of its own: the part of the `clingo` module of clingo 5 used by functions called from
// programs (@name(...)). Not here: `main(prg)` and what works on a control (e.g., propagators).
//
// Lua is compiled as C++, so that its errors are exceptions: destructors run, and errors do not break the instance.
#include "lua_script.hh"

#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <clingo/script.h>
#include <clingo/symbol.h>

#include "lauxlib.h"
#include "lua.h"
#include "lualib.h"

#include <charconv>
#include <string>
#include <string_view>
#include <vector>

namespace {

constexpr char const *SYMBOL = "clingo.Symbol";
constexpr char const *TYPE = "clingo.SymbolType";

//! The library of the interpreter: symbols are created in it.
auto lib_of(lua_State *L) -> clingo_lib_t * { return *static_cast<clingo_lib_t **>(lua_getextraspace(L)); }

auto last_error() -> std::string {
    clingo_result_t code = 0;
    clingo_string_t message{nullptr, 0};
    clingo_get_error(&code, &message);
    return message.size > 0 ? std::string{message.data, message.size} : "error in clingo";
}

void check(lua_State *L, bool success) {
    if (!success) {
        auto message = last_error();
        clingo_clear_error();
        lua_pushlstring(L, message.data(), message.size());
        lua_error(L);
    }
}

//! A list of symbols that are released with it.
class Symbols {
  public:
    Symbols() = default;
    Symbols(Symbols const &) = delete;
    auto operator=(Symbols const &) -> Symbols & = delete;
    ~Symbols() {
        for (auto symbol : symbols_) {
            clingo_symbol_release(symbol);
        }
    }
    void add(clingo_symbol_t symbol) { symbols_.push_back(symbol); }
    auto data() const { return symbols_.data(); }
    auto size() const { return symbols_.size(); }

  private:
    std::vector<clingo_symbol_t> symbols_;
};

auto text_of(lua_State *L, clingo_symbol_t symbol) -> std::string {
    struct Builder {
        clingo_string_builder_t *ptr{nullptr};
        ~Builder() { clingo_string_builder_free(ptr); }
    } builder;
    check(L, clingo_string_builder_new(&builder.ptr));
    check(L, clingo_symbol_to_string(symbol, builder.ptr));
    clingo_string_t text{nullptr, 0};
    check(L, clingo_string_builder_string(builder.ptr, &text));
    return {text.data, text.size};
}

//! Push a symbol; takes ownership of it.
void push_symbol(lua_State *L, clingo_symbol_t symbol) {
    *static_cast<clingo_symbol_t *>(lua_newuserdatauv(L, sizeof(clingo_symbol_t), 0)) = symbol;
    luaL_setmetatable(L, SYMBOL);
}

auto symbol_at(lua_State *L, int index) -> clingo_symbol_t {
    return *static_cast<clingo_symbol_t *>(luaL_checkudata(L, index, SYMBOL));
}

//! Whether the function being called has a decimal among its arguments, also inside of terms.
bool decimal_arguments = false;

auto has_decimal(lua_State *L, clingo_symbol_t symbol) -> bool {
    auto type = clingo_symbol_type(symbol);
    if (type == clingo_symbol_type_number) {
        if (int32_t number = 0; clingo_symbol_number(symbol, &number)) {
            return false;
        }
        clingo_clear_error();
        return text_of(L, symbol).find('.') != std::string::npos;
    }
    if (type == clingo_symbol_type_function || type == clingo_symbol_type_tuple) {
        clingo_symbol_t const *arguments = nullptr;
        size_t size = 0;
        check(L, clingo_symbol_arguments(symbol, &arguments, &size));
        for (size_t i = 0; i < size; ++i) {
            if (has_decimal(L, arguments[i])) {
                return true;
            }
        }
    }
    return false;
}

//! The symbol for a value of Lua (a string, an integer, or a symbol), owned by the caller.
auto to_symbol(lua_State *L, int index) -> clingo_symbol_t {
    clingo_symbol_t symbol = 0;
    switch (lua_type(L, index)) {
        case LUA_TSTRING: {
            size_t size = 0;
            auto const *text = lua_tolstring(L, index, &size);
            check(L, clingo_symbol_create_string(lib_of(L), text, size, &symbol));
            return symbol;
        }
        case LUA_TNUMBER: {
            // a number that is not an integer is a decimal, as Lua prints it; 2.0 is a decimal only if the function has
            // decimal arguments: programs for clingo 5 use X.number/2 as an integer
            auto text = std::to_string(static_cast<long long>(lua_tointeger(L, index)));
            if (auto number = lua_tonumber(L, index); std::isnan(number)) {
                luaL_error(L, "cannot convert to value (got nan)");
            } else if (lua_isinteger(L, index) == 0 && number != std::floor(number)) {
                char buffer[64];
                std::snprintf(buffer, sizeof(buffer), "%.*f", std::abs(number) < 1 ? 15 : 14 - static_cast<int>(std::log10(std::abs(number))), number);
                text = buffer;
            } else if (lua_isinteger(L, index) == 0) {
                if (!(number >= -0x1p63 && number < 0x1p63)) {
                    luaL_error(L, "the number %f is too large for a term", number);
                }
                text += decimal_arguments ? ".0" : "";
            }
            check(L, clingo_symbol_create_number_str(lib_of(L), text.data(), text.size(), &symbol));
            return symbol;
        }
        case LUA_TUSERDATA: {
            if (auto *ptr = static_cast<clingo_symbol_t *>(luaL_testudata(L, index, SYMBOL)); ptr != nullptr) {
                clingo_symbol_acquire(*ptr);
                return *ptr;
            }
            [[fallthrough]];
        }
        default: {
            luaL_error(L, "cannot convert to value (got %s)", luaL_typename(L, index));
        }
    }
    return symbol;
}

void to_symbols(lua_State *L, int index, Symbols &symbols) {
    index = lua_absindex(L, index);
    luaL_checktype(L, index, LUA_TTABLE);
    lua_pushnil(L);
    while (lua_next(L, index) != 0) {
        symbols.add(to_symbol(L, -1));
        lua_pop(L, 1);
    }
}

// {{{ fields of symbols

void push_arguments(lua_State *L, clingo_symbol_t symbol) {
    clingo_symbol_t const *arguments = nullptr;
    size_t size = 0;
    check(L, clingo_symbol_arguments(symbol, &arguments, &size));
    lua_createtable(L, static_cast<int>(size), 0);
    for (size_t i = 0; i < size; ++i) {
        clingo_symbol_acquire(arguments[i]);
        push_symbol(L, arguments[i]);
        lua_rawseti(L, -2, static_cast<lua_Integer>(i + 1));
    }
}

//! In clingo 5 a tuple is a function without a name.
auto is_function(clingo_symbol_type_t type) -> bool {
    return type == clingo_symbol_type_function || type == clingo_symbol_type_tuple;
}

auto symbol_index(lua_State *L) -> int {
    auto symbol = symbol_at(L, 1);
    std::string_view field = luaL_checkstring(L, 2);
    auto type = clingo_symbol_type(symbol);
    if (field == "type") {
        lua_getfield(L, LUA_REGISTRYINDEX, TYPE);
        lua_rawgeti(L, -1, is_function(type) ? clingo_symbol_type_function : type);
    } else if (field == "number") {
        if (type != clingo_symbol_type_number) {
            lua_pushnil(L);
            return 1;
        }
        auto text = text_of(L, symbol);     // integers of clingo 6 have no limit, those of Lua have 64 bits
        if (text.find('.') != std::string::npos) {
            lua_pushnumber(L, std::strtod(text.c_str(), nullptr));
            return 1;
        }
        lua_Integer number = 0;
        if (std::from_chars(text.data(), text.data() + text.size(), number).ec != std::errc{}) {
            return luaL_error(L, "the integer %s is too large for Lua", text.c_str());
        }
        lua_pushinteger(L, number);
    } else if (field == "string") {
        clingo_string_t text{nullptr, 0};
        if (type == clingo_symbol_type_string) {
            check(L, clingo_symbol_string(symbol, &text));
            lua_pushlstring(L, text.data, text.size);
        } else {
            lua_pushnil(L);
        }
    } else if (field == "name") {
        clingo_string_t text{nullptr, 0};
        if (type == clingo_symbol_type_function) {
            check(L, clingo_symbol_name(symbol, &text));
            lua_pushlstring(L, text.data, text.size);
        } else if (type == clingo_symbol_type_tuple) {
            lua_pushliteral(L, "");
        } else {
            lua_pushnil(L);
        }
    } else if (field == "arguments") {
        if (is_function(type)) {
            push_arguments(L, symbol);
        } else {
            lua_pushnil(L);
        }
    } else if (field == "positive" || field == "negative") {
        if (is_function(type)) {
            bool positive = true;
            if (type == clingo_symbol_type_function) {
                check(L, clingo_symbol_is_positive(symbol, &positive));
            }
            lua_pushboolean(L, static_cast<int>(positive == (field == "positive")));
        } else {
            lua_pushnil(L);
        }
    } else {
        return luaL_error(L, "unknown field: %s", field.data());
    }
    return 1;
}

auto symbol_tostring(lua_State *L) -> int {
    auto text = text_of(L, symbol_at(L, 1));
    lua_pushlstring(L, text.data(), text.size());
    return 1;
}

auto symbol_eq(lua_State *L) -> int {
    lua_pushboolean(L, static_cast<int>(clingo_symbol_equal(symbol_at(L, 1), symbol_at(L, 2))));
    return 1;
}

auto symbol_lt(lua_State *L) -> int {
    lua_pushboolean(L, static_cast<int>(clingo_symbol_compare(symbol_at(L, 1), symbol_at(L, 2)) < 0));
    return 1;
}

auto symbol_le(lua_State *L) -> int {
    lua_pushboolean(L, static_cast<int>(clingo_symbol_compare(symbol_at(L, 1), symbol_at(L, 2)) <= 0));
    return 1;
}

auto symbol_gc(lua_State *L) -> int {
    clingo_symbol_release(symbol_at(L, 1));
    return 0;
}

// }}}
// {{{ functions of the module

auto new_function(lua_State *L) -> int {
    size_t size = 0;
    auto const *name = luaL_checklstring(L, 1, &size);
    auto positive = lua_isnoneornil(L, 3) || lua_toboolean(L, 3) != 0;
    Symbols arguments;
    if (!lua_isnoneornil(L, 2)) {
        to_symbols(L, 2, arguments);
    }
    clingo_symbol_t symbol = 0;
    if (size == 0) {
        luaL_argcheck(L, positive, 3, "tuples must not have signs");
        check(L, clingo_symbol_create_tuple(lib_of(L), arguments.data(), arguments.size(), &symbol));
    } else {
        check(L, clingo_symbol_create_function(lib_of(L), name, size, arguments.data(), arguments.size(), positive,
                                               &symbol));
    }
    push_symbol(L, symbol);
    return 1;
}

auto new_tuple(lua_State *L) -> int {
    lua_settop(L, 1);
    lua_pushliteral(L, "");
    lua_insert(L, 1);
    return new_function(L);
}

auto new_number(lua_State *L) -> int {
    luaL_checknumber(L, 1);
    push_symbol(L, to_symbol(L, 1));
    return 1;
}

auto new_string(lua_State *L) -> int {
    luaL_checkstring(L, 1);
    lua_tolstring(L, 1, nullptr);   // a number becomes its text
    push_symbol(L, to_symbol(L, 1));
    return 1;
}

auto parse_term(lua_State *L) -> int {
    size_t size = 0;
    auto const *text = luaL_checklstring(L, 1, &size);
    clingo_symbol_t symbol = 0;
    check(L, clingo_parse_term(lib_of(L), text, size, nullptr, &symbol));
    push_symbol(L, symbol);
    return 1;
}

auto type_tostring(lua_State *L) -> int {
    lua_getfield(L, 1, "name");
    return 1;
}

auto open_clingo(lua_State *L) -> int {
    luaL_Reg const meta[] = {{"__index", symbol_index}, {"__tostring", symbol_tostring}, {"__eq", symbol_eq},
                             {"__lt", symbol_lt},       {"__le", symbol_le},             {"__gc", symbol_gc},
                             {nullptr, nullptr}};
    luaL_newmetatable(L, SYMBOL);
    luaL_setfuncs(L, meta, 0);
    lua_pop(L, 1);

    luaL_Reg const functions[] = {{"Function", new_function}, {"Tuple", new_tuple},       {"Number", new_number},
                                  {"String", new_string},     {"parse_term", parse_term}, {nullptr, nullptr}};
    luaL_newlib(L, functions);
    lua_pushliteral(L, CLINGO_VERSION);
    lua_setfield(L, -2, "__version__");
    push_symbol(L, clingo_symbol_create_infimum());
    lua_setfield(L, -2, "Infimum");
    push_symbol(L, clingo_symbol_create_supremum());
    lua_setfield(L, -2, "Supremum");

    // clingo.SymbolType.Number, ...: one object for each type, also in the registry by its number
    lua_newtable(L);
    lua_newtable(L);
    luaL_newmetatable(L, TYPE);
    lua_pushcfunction(L, type_tostring);
    lua_setfield(L, -2, "__tostring");
    std::pair<int, char const *> const types[] = {{clingo_symbol_type_number, "Number"},
                                                  {clingo_symbol_type_supremum, "Supremum"},
                                                  {clingo_symbol_type_infimum, "Infimum"},
                                                  {clingo_symbol_type_string, "String"},
                                                  {clingo_symbol_type_function, "Function"}};
    for (auto const &[number, name] : types) {
        lua_newtable(L);
        lua_pushstring(L, name);
        lua_setfield(L, -2, "name");
        lua_pushvalue(L, -2);
        lua_setmetatable(L, -2);
        lua_pushvalue(L, -1);
        lua_setfield(L, -4, name);
        lua_rawseti(L, -4, number);
    }
    lua_pop(L, 1);
    lua_insert(L, -2);
    lua_setfield(L, LUA_REGISTRYINDEX, TYPE);
    lua_setfield(L, -2, "SymbolType");
    return 1;
}

// }}}
// {{{ the script

struct Call {
    std::string_view name;
    clingo_symbol_t const *arguments;
    size_t size;
    clingo_symbol_callback_t callback;
    void *callback_data;
};

//! Call the function; a table is a pool of values, as in clingo 5.
auto call_function(lua_State *L) -> int {
    auto &call = *static_cast<Call *>(lua_touserdata(L, 1));
    lua_pushglobaltable(L);
    lua_pushlstring(L, call.name.data(), call.name.size());
    lua_gettable(L, -2);
    luaL_checkstack(L, static_cast<int>(call.size) + 1, "too many arguments");
    decimal_arguments = false;
    for (size_t i = 0; i < call.size; ++i) {
        decimal_arguments = decimal_arguments || has_decimal(L, call.arguments[i]);
        clingo_symbol_acquire(call.arguments[i]);
        push_symbol(L, call.arguments[i]);
    }
    lua_call(L, static_cast<int>(call.size), 1);
    Symbols values;
    if (lua_type(L, -1) == LUA_TTABLE) {
        to_symbols(L, -1, values);
    } else {
        values.add(to_symbol(L, -1));
    }
    check(L, call.callback(values.data(), values.size(), call.callback_data));
    return 0;
}

auto add_traceback(lua_State *L) -> int {
    luaL_traceback(L, L, luaL_tolstring(L, 1, nullptr), 1);
    return 1;
}

struct LuaScript {
    lua_State *L;
    std::string version{LUA_VERSION_MAJOR "." LUA_VERSION_MINOR "." LUA_VERSION_RELEASE};
};

auto script(void *data) -> LuaScript & { return *static_cast<LuaScript *>(data); }

//! The outcome of a protected call; removes the error message from the stack.
auto succeeded(lua_State *L, int status, std::string_view what) -> bool {
    if (status == LUA_OK) {
        return true;
    }
    size_t size = 0;
    auto const *text = lua_tolstring(L, -1, &size);
    auto message = std::string{what} + ": " + (text != nullptr ? std::string{text, size} : "unknown error");
    lua_settop(L, 0);
    clingo_set_error(clingo_result_runtime, message.data(), message.size());
    return false;
}

auto execute(char const *code, size_t size, void *data) -> bool {
    auto *L = script(data).L;
    decimal_arguments = false;
    lua_settop(L, 0);
    lua_pushcfunction(L, add_traceback);
    if (!succeeded(L, luaL_loadbuffer(L, code, size, "=<lua>"), "parsing lua script failed") ||
        !succeeded(L, lua_pcall(L, 0, 0, 1), "running lua script failed")) {
        return false;
    }
    lua_settop(L, 0);
    return true;
}

auto call([[maybe_unused]] clingo_lib_t *lib, [[maybe_unused]] clingo_location_t const *loc, char const *name,
          size_t name_size, clingo_symbol_t const *arguments, size_t size, clingo_symbol_callback_t callback,
          void *callback_data, void *data) -> bool {
    auto *L = script(data).L;
    lua_settop(L, 0);
    auto args = Call{{name, name_size}, arguments, size, callback, callback_data};
    lua_pushcfunction(L, add_traceback);
    lua_pushcfunction(L, call_function);
    lua_pushlightuserdata(L, &args);
    auto success = succeeded(L, lua_pcall(L, 1, 0, 1), "error calling " + std::string{args.name});
    lua_settop(L, 0);
    return success;
}

auto callable(char const *name, size_t size, [[maybe_unused]] size_t arguments, bool *result, void *data) -> bool {
    auto *L = script(data).L;
    lua_getglobal(L, std::string{name, size}.c_str());
    *result = lua_type(L, -1) == LUA_TFUNCTION;
    lua_pop(L, 1);
    return true;
}

auto main_function([[maybe_unused]] clingo_lib_t *lib, [[maybe_unused]] clingo_control_t *control,
                   [[maybe_unused]] void *data) -> bool {
    std::string_view message = "the function main of Lua is not supported";
    clingo_set_error(clingo_result_runtime, message.data(), message.size());
    return false;
}

void name(void * /*data*/, clingo_string_t *result) { *result = {"lua", 3}; }

void version(void *data, clingo_string_t *result) {
    auto &text = script(data).version;
    *result = {text.data(), text.size()};
}

void release(void *data) {
    lua_close(script(data).L);
    delete &script(data);
}

// }}}

} // namespace

bool register_lua(clingo_lib_t *lib) {
    auto *L = luaL_newstate();
    if (L == nullptr) {
        return false;
    }
    *static_cast<clingo_lib_t **>(lua_getextraspace(L)) = lib;
    lua_pushcfunction(L, [](lua_State *L) -> int {
        luaL_openlibs(L);
        luaL_requiref(L, "clingo", open_clingo, 1);
        return 0;
    });
    if (!succeeded(L, lua_pcall(L, 0, 0, 0), "could not load the clingo module of lua")) {
        lua_close(L);
        return false;
    }
    static clingo_script_t const functions = {execute, call, callable, main_function, name, version, release};
    return clingo_script_register(lib, &functions, new LuaScript{L});
}
