/*
 * Helpers without UI (moved from utils.ts, where Utils keeps the old names).
 */
import { consts } from '$lib/consts';
import { Base64 } from 'js-base64';
import { parse_atom } from '$lib/core/atoms';
import { relaxed_json_failure } from '$lib/core/json_errors';

export function split_with_limit(str: string, sep: string, limit: number) {
    const array = str.split(sep);
    if (array.length > limit) {
        const tail = array.slice(limit - 1).join(sep);
        array.splice(limit - 1);
        array.push(tail);
    }
    return array;
}

// really-relaxed-json is large (about 200 KB): loaded on first use
let relaxed_json: Promise<(str: string) => string> | null = null;

/** Parse a relaxed JSON string (unquoted keys, single quotes, comments, trailing commas...). */
export async function parse_relaxed_json(str: string): Promise<any> {
    relaxed_json ??= import('really-relaxed-json').then(module => (module.default ?? module).toJson);
    const to_json = await relaxed_json;
    try {
        return JSON.parse(to_json(str));
    } catch (error) {
        throw relaxed_json_failure(error, str);
    }
}

export function public_url_hack_md(url) {
    return consts.HACK_MD_DOMAIN + new URL(url).pathname + '/download';
}

export function public_url_github(url, use_jsDelivr = false) {
    const the_url = new URL(url);
    const [_, user, repo, blob, version, file] = split_with_limit(
        the_url.pathname,
        '/',
        6
    );
    if (!use_jsDelivr) {
        return `${consts.GITHUB_API_DOMAIN}/repos/${user}/${repo}/contents/${file || ''}` +
            (version && version !== 'HEAD' ? `?ref=${encodeURIComponent(decodeURIComponent(version))}` : '');
    } else if (blob === undefined) {
        return `${consts.CDN_JSDELIVER_DOMAIN}/gh/${user}/${repo}/`;
    } else {
        return `${consts.CDN_JSDELIVER_DOMAIN}/gh/${user}/${repo}@${version}/${file}`;
    }
}

export function public_url_github_from_jsDelivr(url) {
    const the_url = new URL(url);
    const [_, __, user, repo_version, file] = split_with_limit(the_url.pathname, '/', 5);
    const [repo, version] = repo_version.split('@');
    return `${consts.GITHUB_DOMAIN}/${user}/${repo}/blob/${version ?? 'HEAD'}/${file}`;
}

export function lua_lib() {
    return [lua_lib_string(), lua_lib_expression()].join('\n\n');
}

/**
 * The program with the library of the functions that it calls: @string_...(...), @expr(...) and the like are always
 * there. The library goes first: a function of the program with the same name takes its place.
 */
export function with_lua_library(program: string): string {
    // in a script they are called without @
    const call = /#\s*script\b/.test(program) ? '\\b' : '@';
    return [
        ...new RegExp(`${call}string_\\w+\\s*\\(`).test(program) ? [lua_lib_string()] : [],
        ...new RegExp(`${call}exprf?(?:_string)?\\s*\\(`).test(program) ? [lua_lib_expression()] : [],
        // a program can have them already, e.g. from the ingredients that added them
    ].filter(library => !program.includes(library)).concat(program).join('\n\n');
}

// used by both the libraries, that can be used alone
const LUA_FORMAT = `
-- numbers for %s and for concatenations are written as clingo does, with all their digits: Lua would write 14 of them
local function __text(arg)
  return arg.type == clingo.SymbolType.Number and tostring(arg) or (__unpack(arg))
end

local function __format(format, ...)
  local args, i = {...}, 0
  for conversion in string.gmatch(format, "%%[-+ #0-9.]*([%a%%])") do
    if conversion ~= "%" then
      i = i + 1
      if args[i] ~= nil then
        args[i] = conversion == "s" and __text(args[i]) or (__unpack(args[i]))
      end
    end
  end
  return string.format(format, table.unpack(args))
end
`.trim();

export function lua_lib_string(prefix = 'string_') {
        return `
#script (lua)

local function __unpack(...)
  local args = {...}
  for i = 1, select("#", ...) do
    if args[i].type == clingo.SymbolType.Number then
      args[i] = args[i].number
    elseif args[i].type == clingo.SymbolType.String then
      args[i] = args[i].string
    elseif args[i].type == clingo.SymbolType.Function and args[i].name == "real" and #args[i].arguments == 1 and args[i].arguments[1].type == clingo.SymbolType.String then
      args[i] = tonumber(args[i].arguments[1].string)
    else
      args[i] = tostring(args[i])
    end
  end
  return table.unpack(args)
end

${LUA_FORMAT}

function ${prefix}join(sep, ...)
  local args = {...}
  local res = ""
  for i = 1, select("#", ...) do
    if i == 1 then
      res = res .. __text(args[i])
    else
      res = res .. sep.string .. __text(args[i])
    end
  end
  return res
end

function ${prefix}concat(...)
  return ${prefix}join(clingo.String(""), ...)
end

function ${prefix}byte(s, i)
  return string.byte(s.string, i and i.number)
end

function ${prefix}char(...)
  return string.char(__unpack(...))
end

function ${prefix}find(s, p, i)
  return string.find(s.string, p.string, i and i.number)
end

function ${prefix}format(fs, ...)
  return __format(fs.string, ...)
end

function ${prefix}gmatch(s, p)
  -- a list of terms, one for each match (a tuple, if the pattern has more captures)
  local res = {}
  for a, b, c, d, e in string.gmatch(s.string, p.string) do
    local captures = {}
    for i, capture in ipairs({a, b, c, d, e}) do
      captures[i] = type(capture) == "number" and clingo.Number(capture) or clingo.String(capture)
    end
    res[#res + 1] = #captures == 1 and captures[1] or clingo.Function("", captures)
  end
  return res
end

function ${prefix}gsub(s, p, r)
  return string.gsub(s.string, p.string, r.string)
end

function ${prefix}len(s)
  return string.len(s.string)
end

function ${prefix}lower(s)
  return string.lower(s.string)
end

function ${prefix}match(s, p, i)
  return string.match(s.string, p.string, i and i.number)
end

function ${prefix}rep(s, n)
  return string.rep(s.string, n.number)
end

function ${prefix}reverse(s)
  return string.reverse(s.string)
end

function ${prefix}sub(s, i, j)
  return string.sub(s.string, i.number, j and j.number)
end

function ${prefix}upper(s)
  return string.upper(s.string)
end

function ${prefix}double_quote(s)
  return string.format("\\"%s\\"", string.gsub(s.string,"\\"","\\\\\\""))
end

function ${prefix}tostring(value)
  return tostring(value)
end

function ${prefix}tonumber(s, base)
  base = base or clingo.Number(10)
  return tonumber(s.string, base.number)
end

#end.
        `.trim();
}

export function lua_lib_expression(prefix = 'expr') {
        return `
#script (lua)

local function __unpack(...)
  local args = {...}
  for i = 1, select("#", ...) do
    if args[i].type == clingo.SymbolType.Number then
      args[i] = args[i].number
    elseif args[i].type == clingo.SymbolType.String then
      args[i] = args[i].string
    elseif args[i].type == clingo.SymbolType.Function and args[i].name == "real" and #args[i].arguments == 1 and args[i].arguments[1].type == clingo.SymbolType.String then
      args[i] = tonumber(args[i].arguments[1].string)
    else
      args[i] = tostring(args[i])
    end
  end
  return table.unpack(args)
end

${LUA_FORMAT}

-- the kinds of numbers among the arguments: decimals (1.5), and those of version 1 (real("1.5"))
local function __kinds(...)
  local has_decimal, has_real = false, false
  for i = 1, select("#", ...) do
    local arg = select(i, ...)
    if arg.type == clingo.SymbolType.Number then
      has_decimal = has_decimal or string.find(tostring(arg), ".", 1, true) ~= nil
    elseif arg.type == clingo.SymbolType.Function and arg.name == "real" and #arg.arguments == 1 then
      has_real = true
    end
  end
  return has_decimal, has_real
end

-- a number of Lua as a term: with real("1.5") among the arguments the result is as in version 1, otherwise it is a decimal
-- (not in a remote clingo 5: it has no decimals)
local function __number(res, has_decimal, has_real)
  local infinite = res ~= res or res == math.huge or res == -math.huge
  if has_real or infinite or string.sub(clingo.__version__, 1, 2) == "5." then
    local integer = not infinite and math.tointeger(res)
    if integer then
      return integer
    end
    return clingo.Function("real", {tostring(res)})
  end
  if math.type(res) == "integer" then
    return res
  end
  local text
  if res % 1 == 0 then
    text = string.format("%.0f", res)
    if text == "-0" then
      text = "0"
    end
    if has_decimal then
      text = text .. ".0"
    end
  else
    -- 15 digits are those that a number of Lua always keeps: 0.1+0.2 is 0.3
    local sign, first, others, exponent = string.match(string.format("%.14e", res), "^(-?)(%d)%.(%d+)e([-+]%d+)$")
    local digits, point = first .. others, tonumber(exponent) + 1
    if point <= 0 then
      digits, point = string.rep("0", 1 - point) .. digits, 1
    end
    digits = digits .. string.rep("0", point - #digits)
    -- at most 30 digits after the point, as in clingo
    local after = string.gsub(string.sub(digits, point + 1, point + 30), "0+$", "")
    text = sign .. string.sub(digits, 1, point) .. "." .. (after == "" and "0" or after)
  end
  return clingo.parse_term(text)
end

local function __expr(expression, ...)
  local sandbox_env = {
    tonumber = tonumber,
    tostring = tostring,
    math = math,
    string = string,
  }

  -- Load the code with the restricted environment
  local code = "return " .. expression
  local func, err = load(code, "sandbox_code", "t", sandbox_env)
  if not func then
    error(err)
  end

  local res = func()
  if type(res) == "number" then
    return __number(res, __kinds(...))
  elseif type(res) == "boolean" then
    return clingo.Function(tostring(res))
  end
  return tostring(res)
end


function ${prefix}(...)
  return __expr(${prefix}_string(...), ...)
end

function ${prefix}_string(...)
  local expression = ""
  for i = 1, select("#", ...) do
    local arg = select(i, ...)
    local text = tostring((__unpack(arg)))      -- an error for integers with more than 64 bits: Lua would round them
    if arg.type == clingo.SymbolType.Number then
      text = tostring(arg)      -- decimals with all their digits
    end
    if arg.type ~= clingo.SymbolType.String and string.sub(text, 1, 1) == "-" and string.sub(expression, -1) == "-" then
      text = " " .. text    -- otherwise 2--1 is 2 and a comment
    end
    expression = expression .. text
  end
  return expression
end

function ${prefix}f(format, ...)
  return __expr(${prefix}f_string(format, ...), ...)
end

function ${prefix}f_string(format, ...)
  return __format(format.string, ...)
end

#end.
        `.trim();
}

/** The HTTP cache policies (values of `RequestInit.cache`), with a description. */
export const BROWSER_CACHE_POLICY_VALUES: Record<string, string> = {
    default: 'Use cache if fresh, otherwise ask for changes',
    'no-store': "Don't use or update cache",
    reload: "Don't use cache, but update it",
    'no-cache': 'Ask for changes',
    'force-cache': 'Use cache if available',
    'only-if-cached': 'Use cache if available, otherwise error'
};

/** What `fetch_github_content` needs. */
export interface GitHubEnvironment {
    fetch: (url: string, init?: RequestInit) => Promise<Response>;
    /** Sent with every request to the API of GitHub. */
    github_api_token?: string | null;
    /** In the browser, instead: the token, if the user allows it for this address (asked only if GitHub refuses without it). */
    ask_github_token?: (url: string, limit_reached: boolean) => Promise<string | null>;
}

/** GitHub refuses because of too many requests, and not because of the file. */
function is_limit_reached(response: Response) {
    return response.status === 429 || response.status === 403 &&
        (response.headers.get('x-ratelimit-remaining') === '0' || response.headers.has('retry-after'));
}

/**
 * A request to the API of GitHub. The token of the user reads also private files, and a recipe (which comes from anyone)
 * could send them elsewhere: that is why the user is asked. The token is not sent to other sites.
 * With too many requests, also public files are refused: `public_copy` is tried before asking the user.
 */
export async function fetch_github_api(env: GitHubEnvironment, url: string, init: RequestInit = {},
                                       public_copy?: () => Promise<Response | null>): Promise<Response> {
    const with_token = (token: string) => env.fetch(url, {
        ...init, headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` },
    });
    if (new URL(url).origin !== consts.GITHUB_API_DOMAIN) {
        return env.fetch(url, init);
    }
    const response = await (env.github_api_token ? with_token(env.github_api_token) : env.fetch(url, init));
    if (public_copy && [403, 429].includes(response.status)) {
        const copy = await public_copy();
        if (copy) {
            return copy;
        }
    }
    if (!env.github_api_token && env.ask_github_token && [401, 403, 404, 429].includes(response.status)) {
        const token = await env.ask_github_token(url, is_limit_reached(response));
        if (token) {
            return with_token(token);
        }
    }
    return response;
}

/**
 * Fetch from the API of GitHub. Without a token, it accepts 60 requests per hour from an IP address (e.g., of a whole
 * classroom): when it refuses, a file is taken from the addresses that serve public files. They can be a few minutes
 * (raw) or hours (jsDelivr) behind, so they are not the first choice; the headers, with the token, are not sent to them.
 */
export async function fetch_github(env: GitHubEnvironment, url: string, init: RequestInit = {}): Promise<Response> {
    const { origin, pathname, searchParams } = new URL(url);
    const [, user, repo, file] = pathname.match(/^\/repos\/([^/]+)\/([^/]+)\/contents\/(.+)$/) ?? [];
    if (origin !== consts.GITHUB_API_DOMAIN || !file) {
        return fetch_github_api(env, url, init);
    }
    const ref = searchParams.get('ref');
    const version = ref === null ? null : encodeURIComponent(ref);
    return fetch_github_api(env, url, init, async () => {
        for (const address of [
            `${consts.GITHUB_RAW_DOMAIN}/${user}/${repo}/${version ?? 'HEAD'}/${file}`,
            `${consts.CDN_JSDELIVER_DOMAIN}/gh/${user}/${repo}${version === null ? '' : `@${version}`}/${file}`,
        ]) {
            try {
                const copy = await env.fetch(address);
                if (copy.status === 200) {
                    return copy;
                }
            } catch { /* not reachable: try the next one */ }
        }
        return null;
    });
}

async function fetch_github_content_internal(env: GitHubEnvironment, url, predicate, errors) {
    const headers: Record<string, string> = {
        Accept: 'application/vnd.github.raw+json'
    };
    // public URLs can be on any site (e.g., the code given to @config/Register Javascript)
    const response = await fetch_github(env, url, {headers});
    if (response.status !== 200) {
        const json = await response.json();
        errors.push(json.message || json);
        return;
    }
    const contentType = response.headers.get('content-type') || '';
    let content;
    if (contentType.startsWith('application/json')) {
        const json = await response.json();
        content = json.content.replace(/[\n\r]/g, '');
    } else {
        const text = await response.text();
        content = Base64.encode(text);
    }
    if (predicate) {
        return parse_atom(`${predicate}("${content}")`);
    } else {
        return content;
    }
}

/**
 * The content of a file on GitHub, Base64-encoded (as the term of an atom of `predicate`, if given).
 * Tries twice (as before: the second attempt often succeeds).
 */
export async function fetch_github_content(env: GitHubEnvironment, url: string, predicate: string | null = null,
                                           url_is_public = false) {
    const the_url = url_is_public ? url : public_url_github(url);
    const errors = [];
    let res = await fetch_github_content_internal(env, the_url, predicate, errors);
    if (res !== undefined) {
        return res;
    }
    res = await fetch_github_content_internal(env, the_url, predicate, errors);
    if (res !== undefined) {
        return res;
    }
    throw new Error(errors.join('\n'));
}
