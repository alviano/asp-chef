// Templates of dumbo-asp in a program: __apply_template__("name", (predicate of the template, predicate of the program), ...).
#pragma once

#include <clingo/ast.h>
#include <clingo/control.h>

#include <functional>
#include <set>
#include <string>

struct TemplateOptions {
    std::string library;   //!< more templates (__template__("name"). ... __end__.), as those of @dumbo
    std::string prefix;    //!< of the names of local predicates (empty: a digest of the program)
    bool solve = true;     //!< the program is going to be solved: a theory without its solver is an error
    std::string solver;    //!< the theory that this engine can solve, as in __theory__(name); empty: none
    std::set<std::string> *solver_options = nullptr;   //!< where to write its options: __theory__(name, "--option=value")
};

//! Can the program have templates, or ask for a theory? The text is enough to say no.
auto may_have_templates(std::string const &program) -> bool;

//! Gives the statements of the program, with the rules of the templates that it applies. Errors go to the logger.
//! Returns false for an error, which is set as in the functions of clingo.
auto expand_templates(clingo_lib_t *lib, clingo_control_t *control, clingo_logger_t *logger, std::string const &program,
                      TemplateOptions const &options, std::function<bool(clingo_ast_t *)> const &add) -> bool;

//! Gives the templates that the program defines, each one as JSON: name, documentation, predicates that an application can
//! rename (name/arity), and rules. Errors as above.
auto describe_templates(clingo_lib_t *lib, clingo_logger_t *logger, std::string const &program, TemplateOptions const &options,
                        std::function<void(std::string const &)> const &add) -> bool;
