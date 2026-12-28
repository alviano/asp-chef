#pragma once
#include <clingo/core.h>

//! Register Lua as the script language `lua` of a library: `#script (lua) ... #end.` and `@name(...)`.
bool register_lua(clingo_lib_t *lib);
