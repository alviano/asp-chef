// The solver of a theory, only in the engines that have one: clingo-dl (THEORY_DL), clingcon (THEORY_CLINGCON) or clingo-lpx
// (THEORY_LPX). In the others it does nothing.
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
    //! Before the options of clingo are read.
    auto register_options(clingo_options_t *options) -> bool;
    //! Adds the definitions of the theory: before the program.
    auto start(clingo_control_t *control) -> bool;
    //! Sets options written as on the command line of the solver: --key=value, or --flag.
    auto configure(clingo_control_t *control, std::set<std::string> const &options) -> bool;
    //! Adds a statement, as the theory rewrites it.
    auto add(clingo_program_t *program, clingo_ast_t *statement) -> bool;
    //! For clingo_control_main. The values of the variables are the atoms __value__(Variable,Value) of a model (three arguments for clingo-lpx), but not of
    //! consequences: there they would be those of the last model that was found.
    [[nodiscard]] auto get() const -> clingo_theory_t const *;

  private:
    clingo_lib_t *lib_ = nullptr;
    clingo_theory_t theory_{};
    clingo_theory_t with_values_{};
    bool weak_in_objective_ = false;    //!< --weak-in-objective, for clingcon: weak constraints are changed to its &minimize
    bool has_weak_ = false;
};
