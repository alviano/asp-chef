// The solver of a theory: clingo-dl, only in the engines that have it (THEORY_DL); in the others it does nothing.
#pragma once

#include <clingo/ast.h>
#include <clingo/control.h>
#include <clingo/theory.h>

#include <set>
#include <string>

//! All functions but `name` and `get` return false for an error, which is set as in the functions of clingo.
class Theory {
  public:
    //! As in __theory__(name); empty: there is none.
    [[nodiscard]] static auto name() -> char const *;
    explicit operator bool() const { return *name() != '\0'; }

    auto create(clingo_lib_t *lib) -> bool;
    void destroy();
    //! Adds the definitions of the theory: before the program.
    auto start(clingo_control_t *control) -> bool;
    //! Sets options written as on the command line of the solver: --key=value, or --flag.
    auto configure(clingo_control_t *control, std::set<std::string> const &options) -> bool;
    //! Adds a statement, as the theory rewrites it.
    auto add(clingo_program_t *program, clingo_ast_t *statement) -> bool;
    //! For clingo_control_main. The values of the variables are the atoms __value__(Variable,Value) of a model, but not of
    //! consequences: there they would be those of the last model that was found.
    [[nodiscard]] auto get() const -> clingo_theory_t const *;

  private:
    clingo_lib_t *lib_ = nullptr;
    clingo_theory_t theory_{};
    clingo_theory_t with_values_{};
};
