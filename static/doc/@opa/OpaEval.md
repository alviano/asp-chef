The **@opa/OPA Eval** operation calls the local [OPA](https://www.openpolicyagent.org/) server to evaluate a policy against either an array or a single JSON document.  
This operation requires [ASP Chef CLI](https://github.com/alviano/asp-chef-cli) and a running local server (for example: `python3 -m asp_chef_cli server`).
> For the ASP Chef CLI it is recommended to use a Python virtual environment (e.g., `poetry install && poetry run python3 -m asp_chef_cli server`).

Start the OPA evaluator server with `opa run -s`

The policy is read from atoms `__policy__(BASE64)` and the JSON input from atoms `__json__(BASE64)`; each model is replaced by a single atom `__opa_eval__(BASE64)` with the Base64-encoded result of the evaluation.

§§§§

Create your policy using the standard OPA format.
The easiest way to use it in ASP Chef is through an _Encode_ ingredient:

```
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

Add another _Encode_ ingredient for the test requests, for example:

```json
[
    {
        "user": {
            "name": "Pietro",
            "roles": ["developer", "dbadmin", "test"]
        },
        "request": {
            "method": "GET",
            "path": "/public/resource/image.png"
        }
    },
    {
        "user": {
            "name": "Maria",
            "roles": ["manager", "hr"]
        },
        "request": {
            "method": "POST",
            "path": "/api/resource/create"
        }
    },
    {
        "user": {
            "name": "Luca",
            "roles": ["analyst"]
        },
        "request": {
            "method": "DELETE",
            "path": "/api/resource/delete/123"
        }
    },
    {
        "user": {
            "name": "Giulia",
            "roles": ["developer", "tester"]
        },
        "request": {
            "method": "PUT",
            "path": "/api/resource/update/456"
        }
    },
    {
        "user": {
            "name": "Admin",
            "roles": ["admin"]
        },
        "request": {
            "method": "POST",
            "path": "/admin/resource"
        }
    },
    {
        "user": {
            "name": "Marco",
            "roles": ["user"]
        },
        "request": {
            "method": "GET",
            "path": "/login"
        }
    },
    {
        "user": {
            "name": "Elena",
            "roles": ["user"]
        },
        "request": {
            "method": "GET",
            "path": "/public/resource/document.pdf"
        }
    },
    {
        "user": {
            "name": "Sofia",
            "roles": ["guest"]
        },
        "request": {
            "method": "GET",
            "path": "/public/resource/info.txt"
        }
    },
    {
        "user": {
            "name": "Giorgio",
            "roles": ["admin"]
        },
        "request": {
            "method": "DELETE",
            "path": "/admin/resource/789"
        }
    },
    {
        "user": {
            "name": "Chiara",
            "roles": ["user"]
        },
        "request": {
            "method": "GET",
            "path": "/login"
        }
    }
]
```

Finally, add this ingredient, set the predicate names, and decide whether the server should return only allowed requests.

The options of the ingredient are the following:
- **Policy** (default `__policy__`): the predicate containing the Base64-encoded policy;
- **JSON** (default `__json__`): the predicate containing the Base64-encoded JSON input;
- **Index** (default `1`): the index of the term of the **JSON** atom containing the JSON input;
- **Key** (default `data`): the key under which the JSON input is passed to the OPA evaluation;
- **Policy Name** (default `policy`): the name of the policy to evaluate (the package of the example above);
- **Allow** (default off): return only the allowed requests;
- **Output** (default `__opa_eval__`): the predicate wrapping the Base64-encoded result.

Each model in input is replaced by a single atom of the **Output** predicate (all other atoms are dropped).

Example of the expected output for the JSON above:

```json
[
    {"action": "/public/resource/image.png", "allow": true, "method": "GET", "user": "Pietro"},
    {"action": "/admin/resource", "allow": true, "method": "POST", "user": "Admin"},
    {"action": "/login", "allow": true, "method": "GET", "user": "Marco"},
    {"action": "/public/resource/document.pdf","allow": true, "method": "GET", "user": "Elena"},
    {"action": "/public/resource/info.txt", "allow": true, "method": "GET", "user": "Sofia"},
    {"action": "/admin/resource/789", "allow": true, "method": "DELETE", "user": "Giorgio"},
    {"action": "/login", "allow": true, "method": "GET", "user": "Chiara"}
]
```
