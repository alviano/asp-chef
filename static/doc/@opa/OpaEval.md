The **@opa/Opa Eval** operation evaluates a policy of [OPA](https://www.openpolicyagent.org/) (Open Policy Agent) on data in JSON.

The policy, in Rego, is in `__policy__` and the data are in `__json__`, both Base64-encoded (use two **Encode** ingredients). Each model is **replaced** by one atom `__opa_eval__("...")`, with the result as a Base64-encoded text.

Set **Policy Name** to the name of the rule that gives the result. Clear **Key**, unless the requests are inside a field. Turn on **Allow** to have the result of the rule: if it is off, you have the requests that were *not* allowed.

It needs the server of [ASP Chef CLI](https://github.com/alviano/asp-chef-cli) (`python -m asp_chef_cli server`), and OPA on the same computer (`opa run -s`).

§§§§

#### Example

The policy, in an **Encode** ingredient with `__policy__` as **Predicate**. Its package must be `policy`; the rule is `decisions`:
```text
package policy

decisions := [res |
    some i
    req := input[i]
    res := {
        "user":   req.user.name,
        "action": req.request.path,
        "method": req.request.method,
        "allow":  allow_request(req)
    }
]

allow_request(req) if {
    req.user.roles[_] == "admin"
}

allow_request(req) if {
    startswith(req.request.path, "/public")
    req.request.method == "GET"
}

allow_request(req) if {
    req.user.roles[_] == "user"
    req.request.method == "GET"
    req.request.path == "/login"
}
```
A request that no rule allows is not in `decisions`.

The requests, in another **Encode** ingredient with `__json__` as **Predicate**:
```json
[
    {
        "user": {"name": "Pietro", "roles": ["developer", "test"]},
        "request": {"method": "GET", "path": "/public/resource/image.png"}
    },
    {
        "user": {"name": "Maria", "roles": ["manager", "hr"]},
        "request": {"method": "POST", "path": "/api/resource/create"}
    },
    {
        "user": {"name": "Admin", "roles": ["admin"]},
        "request": {"method": "POST", "path": "/admin/resource"}
    },
    {
        "user": {"name": "Marco", "roles": ["user"]},
        "request": {"method": "GET", "path": "/login"}
    }
]
```

Add **@opa/Opa Eval** with `decisions` as **Policy Name**, an empty **Key**, and **Allow** on. The text in `__opa_eval__` is
```json
[{"action": "/public/resource/image.png", "allow": true, "method": "GET", "user": "Pietro"}, {"action": "/admin/resource", "allow": true, "method": "POST", "user": "Admin"}, {"action": "/login", "allow": true, "method": "GET", "user": "Marco"}]
```
With **Allow** off, it is
```json
[{"user": "Maria", "method": "POST", "action": "/api/resource/create", "allow": false}]
```
It is JSON: **JSON Path Plus** on `__opa_eval__`, with the query `$[*]`, gives a fact for each request. (Up to version 0.5.6 of ASP Chef CLI, it is a list as Python writes it, with `'` and `True`, that JSON operations refuse.)

#### Options

- **Policy** (default `__policy__`): the predicate with the policy.
- **JSON** (default `__json__`): the predicate with the data.
- **Index** (default 1): which argument of the atom of **JSON** has the data, from 1.
- **Key** (default `data`): the field of each element of the data that has the request, for elements as `{"id": 1, "data": {"user": ..., "request": ...}}`. The result is then made of the original elements. If the elements have no such field, the error is `'data'`: leave **Key** empty.
- **Policy Name** (default `policy`): the name of the rule, inside the package `policy`.
- **Allow** (default off): on, the result of the rule; off, the requests that are not in it.
- **Output** (default `__opa_eval__`): the predicate of the result.

With **Allow** off, or with a **Key**, the requests and the results must have the same fields as in the example (`user.name`, `request.method` and `request.path`; `user`, `method` and `action`). With **Allow** on and no **Key**, the data and the result can be anything, also a single JSON object.
