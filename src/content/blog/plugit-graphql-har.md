---
title: "Turn Any API Into a Safe MCP Server for Claude, Cursor and VS Code"
description: "PlugIt now turns OpenAPI, Postman, GraphQL or a HAR browser capture into MCP tools, without handing the model your keys. A tour of the inputs and the safety model."
date: 2026-12-14
tags: ["go", "mcp", "security", "ai"]
---

MCP (the Model Context Protocol) lets AI clients like Claude Desktop, Claude Code, Cursor and VS Code call tools. If the tool you want is "call this API", you usually end up writing a small server by hand: one function per endpoint, an auth header, some JSON plumbing. Then you do it again for the next API.

Most APIs already describe themselves in an OpenAPI spec, a Postman collection or a GraphQL schema. **PlugIt** reads that description and serves it as MCP tools. It's a single Go binary, it runs only on your machine, and it has no accounts and no telemetry.

I wrote about why I built PlugIt, and its first version, in [an earlier post](/blog/plugit/). Since then it has learned GraphQL and HAR browser captures, and its engine became a separate Go library. This post is the full tour.

The conversion is the easy part. The hard part is that you're giving a language model a live API and your credentials. Most of this post is about how PlugIt keeps that safe.

![PlugIt in a terminal: adding an API, picking tools, a test call, installing into Claude Desktop](https://raw.githubusercontent.com/swayam5342/plugit/main/demo/demo.gif)

## Try it in 30 seconds

`plugit run` serves a spec without saving anything. Add it to your MCP client's config, for example Claude Desktop's `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "petstore": {
      "command": "/full/path/to/plugit",
      "args": ["run", "https://petstore.swagger.io/v2/swagger.json"]
    }
  }
}
```

Restart the client and ask it to "find available pets using petstore". `run` is read-only (GET, HEAD and OPTIONS only), and it refuses to start if the spec has more than 40 tools, because that many tools crowd the model's context.

## Pick the tools the model sees

Big APIs have hundreds of operations. Each tool's name, description and input schema costs tokens in every conversation, and a model choosing among 600 tools does worse than one choosing among 10. So the main path is `add`, which opens a picker in your terminal:

```sh
plugit add github --prefix gh https://raw.githubusercontent.com/github/rest-api-description/main/descriptions/api.github.com/api.github.com.json
#   confirm the base URL to pin, then pick tools:
#   space toggle · / filter · r rename · e describe · p tool policy · m API mode · s save
plugit auth github      # store the token in the OS keyring (hidden input)
plugit try github "GET /repos/{owner}/{repo}/issues" --arg owner=me --arg repo=x
plugit install github   # pick clients; shows a diff and backs up their config first
```

The picker shows a token estimate for the selection, and `plugit lint` flags tools that will confuse a model, such as a missing description or a parameter that looks like a password.

## Not just OpenAPI

**Swagger 2.0 and Postman collections** work the same way as OpenAPI 3.

**GraphQL** works from an SDL file, an introspection result, or a live endpoint:

```sh
plugit add countries https://countries.trevorblades.com/graphql --introspect
plugit try countries country --arg code=IN
```

Every query and mutation becomes one tool with a document that is fixed when you add the API. The model only fills in variables. This is what `try` sends:

```
→ POST https://countries.trevorblades.com/graphql
{"query":"query PlugIt_country($code: ID!) { country(code: $code) { capital code name ... } }",
 "variables":{"code":"IN"},"operationName":"PlugIt_country"}
```

There is no "run any query" tool, so the model can't write its own query against your API.

**HAR captures** are for APIs with no spec at all. Open your browser's dev tools, use the web app for a minute, then save the Network tab as a HAR file:

```
$ plugit add app capture.har
The capture has requests to:
  https://api.example.test  (9 requests)
  https://collect.analytics.example.test  (2 requests)
  https://app.example.test  (1 request)
API endpoint to pin (an origin above, plus the API's base path if it has one, e.g. https://api.example.test/v1):
```

You pick the API, and only its requests become tools. IDs and tokens in paths become parameters, so `GET /users/101` becomes `GET /users/{users_id}`.

A HAR file is full of secrets: session cookies, bearer tokens, response bodies. PlugIt keeps only the *shape* of each request: method, path and parameter names and types. No captured header, cookie, query value, body, response or token is saved, and the raw capture is never written to disk. The test suite checks this with a capture full of planted secrets.

## The safety model

Three things here are untrusted: the spec (anyone can publish one), the model's arguments (a prompt injection can steer them), and the API's responses. These are the checks between them and your credentials.

**1. Read-only by default.** A new API starts in `read-only` mode: write operations aren't even listed to the model. `confirm-writes` lists them but asks you before each call, through your MCP client. `full` allows them. Per-tool policy can tighten this (`deny` one tool) but never loosen it.

**2. Secrets never live in config.** Credentials come only from the OS keyring (`keyring:service/key`) or an environment variable (`env:VAR`). A literal secret in the config or on the command line is refused, because other users on the machine can read process arguments. The MCP client config PlugIt writes holds only `plugit serve <name>`.

**3. Credentials are bound to one origin.** When you add an API you pin its endpoint, and the credential is attached per request only when the request's scheme, host and port match it exactly. The host never comes from the model. There is no raw-URL tool, and redirects are followed only to the same origin. A spec whose `servers` entry points somewhere else can't get your key sent there.

**4. SSRF is checked where it matters.** Every request goes through one hardened HTTP client that checks the *resolved* IP address when it connects. Checking the hostname alone can be fooled by DNS rebinding, where a domain resolves to a public address at check time and to `127.0.0.1` a moment later. Private ranges are refused by default. Cloud metadata addresses are always refused.

**5. Arguments are validated, not trusted.** Arguments are checked against the tool's schema, and unknown ones are rejected. Path segments are percent-encoded, and `.` and `..` are refused. Header values can't contain line breaks. `Authorization`, `Cookie`, `Host` and the other hop-by-hop headers can never be tool parameters.

**6. Redaction by value, not just by name.** Masking a header called `Authorization` isn't enough when an API echoes your token back in an error message. PlugIt masks every resolved secret wherever it appears: raw, percent-encoded, base64 and JSON-escaped, in tool results, errors and logs. GraphQL introspection is stricter: a response that contains a secret is refused, because it would otherwise become part of a saved schema.

**7. Specs are parsed in a separate process.** Spec parsers are big, and a malformed spec can make one panic or hang. PlugIt parses every spec in a child process with an empty environment, a 30-second limit and an output cap. A bad spec fails that one command, and the code reading it never sees your environment variables.

**8. Limits everywhere.** Spec size, `$ref` depth, YAML aliases, response size (1 MiB by default) and timeouts (30 seconds) all have caps. External `$ref`s are never fetched.

In `plugit serve`, stdout carries only MCP JSON-RPC, and logs go to stderr. Each call is recorded, already redacted, so `plugit logs` and `plugit stats` can show what the model did.

## Embedding it: plugit-core

The engine is a separate Go library, [plugit-core](https://core.plugit.swayam.li/), for building your own MCP server or a multi-tenant gateway. A minimal server for one API looks like this:

```go
func main() {
	// First thing in main: core.Load re-runs this program to parse specs.
	if core.IsParseChild() {
		os.Exit(core.RunParseChild())
	}
	ctx := context.Background()
	data, _, err := core.FetchSpec(ctx, "petstore.json", core.NetworkOptions{})
	if err != nil {
		log.Fatal(err)
	}
	res, err := core.Load(ctx, data, core.LoadOptions{}) // parsed in the child
	if err != nil {
		log.Fatal(err)
	}
	sel, err := core.Select(res.Manifest, core.Selection{Safety: []string{"read-only"}}, "")
	if err != nil {
		log.Fatal(err)
	}
	srv, err := core.NewServer(ctx, core.ServerConfig{
		Name: "petstore", Version: "0.1.0",
		Manifest: res.Manifest, Selected: sel,
		Endpoint: "https://petstore3.swagger.io/api/v3",
	})
	if err != nil {
		log.Fatal(err)
	}
	defer srv.Close()
	if err := srv.ServeStdio(ctx, os.Stdin, os.Stdout); err != nil {
		log.Fatal(err)
	}
}
```

The zero value of every option is the safe one, so loosening anything means setting a field explicitly. The docs site has a tutorial and examples for GraphQL, Postman, HAR and an HTTP gateway.

## Install

```sh
go install github.com/swayam5342/plugit/cmd/plugit@latest   # any OS with Go
brew install --cask swayam5342/tap/plugit                    # macOS, Linux
scoop bucket add swayam5342 https://github.com/swayam5342/scoop-bucket
scoop install swayam5342/plugit                              # Windows
```

Release archives come with checksums, a cosign signature, SBOMs and build provenance. It works with Claude Desktop, Claude Code, OpenAI Codex, Cursor, VS Code (GitHub Copilot), Windsurf, Gemini CLI, LM Studio and any other MCP client.

## Feedback welcome

PlugIt is open source under Apache-2.0: [github.com/swayam5342/plugit](https://github.com/swayam5342/plugit). The website has a live demo: [plugit.swayam.li](https://plugit.swayam.li/).

I'd especially like to hear about specs that don't import cleanly, and any hole you find in the safety model. Open an issue, or for anything security-related, see `SECURITY.md` in the repo.
