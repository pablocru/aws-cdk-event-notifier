# AGENTS.md

Permanent instructions for coding agents in this repository. Keep this file
accurate: when you change tooling, scripts, tasks or conventions, update it and
audit the repository for stale references in the same change. State the outcome
a rule protects, not the technique that achieves it, and keep the why only when
the decision is not obvious.

## Philosophy

KISS && KISS-leaning DRY && YAGNI (the double `&` is intentional): choose the
simplest thing that works, keep each fact in one place, and build only for the
case the task describes.

## Project

`aws-cdk-event-notifier`: an AWS CDK app in TypeScript. The entry point is
`src/bin/app.ts` and `cdk.json` tells the CDK Toolkit how to run the app. The
repository is public: code, comments, docs, commits and pull requests are in
English, and only the chat with the developer may be in Spanish.

## Layers

- `src/bin/` is the composition root. `app.ts` is the single entry point: it
  creates the app, takes each stack's group and the tag configuration from the
  config by destructuring, applies the tags and instantiates every stack with
  the props it needs.
- `src/lib/` holds the synth-time code. `config.ts` is the only place allowed to
  read the CDK context, or the environment if that becomes necessary; it
  validates and parses those values into one typed object per stack and the tag
  configuration. `tagging.ts` builds the tag map and applies it to the `App`.
  The directory names the layer, so its files do not repeat the project name.
- `src/lib/stacks/` holds one stack per `<kebab-case-name>.stack.ts`. A stack
  declares its own props interface extending `StackProps`, takes from props
  everything it needs, and decides where each construct prop comes from.
- `src/lib/constructs/` holds one L3 construct per
  `<kebab-case-name>.construct.ts`. A construct groups resources that stand on
  their own and can be reused in this stack or in another one; its props
  interface extends nothing and receives what exists on its own, such as a
  bucket.
- `src/lib/templates/` holds the files a construct reads at synth time, named
  `<kebab-case-name>.template.<extension>`.
- `src/shared/` holds a helper only when both the CDK app and the lambda use it.
- `src/lambda/` holds the handler and the helpers only it uses.

## Where each rule lives

- `AGENTS.md`: invariants, policy and boundaries.
- `mise.toml`: toolchain versions and every command. Source of truth for the AWS
  and CDK tasks.
- `package.json`: scripts and pinned versions. Source of truth for the local
  checks.
- `commit-sentinel.config.ts`: the shape of a commit message and a pull request
  title.
- `lefthook.yml`: the checks that must pass before a commit or a push. Source of
  truth for what "done" means locally.
- `.github/workflows/quality-gate.yml`: the CI gate, which runs those scripts
  plus a synth.
- `.github/pull_request_template.md`: the required pull request sections and the
  rules the author follows when opening the pull request.
- Code and tests: how the stack is built and the proof that it holds.

## Approval

- **Any command that writes is forbidden without the developer's explicit
  approval for that exact action: one approval covers one action, and the
  developer can withdraw it before it runs.** A write is a change to the AWS
  account, to a GitHub object (including a push or a pull request), or to local
  state beyond the files the task needs. A general "go ahead" approves only the
  step just described, never the rest of a plan.
- Show the exact command before asking and wait for the answer.
- **Do not batch several writes behind one approval.**
- For a command that changes the AWS account, state the account, region and
  stack before asking.
- Any command that only inspects is allowed, whatever its name (`git status`,
  `gh pr view`, a `GET`, `mise run cdk:diff`).

## Commands

Two command surfaces, split by what they touch:

- The `package.json` scripts run the Node toolchain. They are invariant: the
  same script does the same thing locally and in CI, and none of them talks to
  AWS, `pnpm synth` included.
- The `mise.toml` tasks run the developer's AWS account: `mise run <task>`
  injects the SSO profile from `mise.local.toml`; do not call `aws` or `cdk`
  against the account directly. CI never runs a task: when it needs the account
  it authenticates with its own identity (OIDC), not the developer's profile.
- `mise install` is the bootstrap: it installs the tools, the dependencies and
  the Git hooks.
- `mise.local.toml` holds the local values that `mise.local.example.toml`
  documents; start it from that file and never overwrite it.
- `pnpm quality:check` runs the local quality scripts; a CI step calls a script,
  never a copy of its command.
- Keep each task in `mise.toml` in the section of the resource it acts on, in
  the order the developer runs it.
- Write a task in [mise's task vocabulary](https://mise.jdx.dev/tasks/) before
  writing shell: run steps with `args`, `usage`, `depends` and templates already
  cover most of what a task needs, so an inline script keeps only the logic mise
  cannot express and the task stays short and declarative.
- Read a task value through Tera, `{{ usage.address }}`,
  `{{ vars.test_object_key }}` or `{{ env.NOTIFICATION_SENDER }}`, and pipe
  strings through `quote`: the template marks what mise supplies, and mise does
  not quote the value for the shell. A `vars` entry is a constant mise renders
  into the command and does not export; an `env` entry is a value the command
  needs as an environment variable. A run-step `args` entry is an argument, not
  shell, so it takes the template without `quote`. The deprecated `arg()` and
  `flag()` functions, and a `$usage_*` variable, still work but read as bash and
  hide that boundary.

## Naming

- Name a value the same way along its whole flow, changing only the case each
  surface requires: an environment variable is `UPPER_SNAKE_CASE`
  (`NOTIFICATION_SENDER`), and the same value as a TypeScript property, a
  parameter or a CDK context key is camelCase (`notificationSender`). A
  case-insensitive search then reveals every use.
- A property inside an interface that already says what the value belongs to
  drops the redundant qualifier: `NotificationConfig.sender`, not
  `NotificationConfig.notificationSender`. The distinctive word stays, so a
  case-insensitive search still finds every use.

## Code

- A comment (JSDoc included) explains why the code is what it is or cites the
  source of a rule the reader cannot infer; anything that restates the code or a
  rule that already lives in its container is deleted.
- A function separates its steps so they read at a glance.
- A construct owns what exists only for it, such as a template or a policy: no
  caller creates or assembles the ARNs of its internals. Extract a resource when
  a second consumer appears, not in anticipation of one.
- A construct validates in a private `parseProps`, called right after `super()`,
  the props whose type does not guarantee their content, such as an address or a
  name, and destructures the result; a prop the stack builds, such as a bucket,
  needs no validation.

## Validation

A value that enters from outside the type system, such as the CDK context, an
environment variable or a construct prop, passes through one of three levels,
named after what the function does:

- A type guard, `is<Type>(value: unknown): value is <Type>`, answers a question,
  returns a boolean and never throws.
- An assertion function,
  `assert<Type>(value: unknown): asserts value is <Type>`, throws and narrows
  the caller's variable in place; it returns nothing.
- A parser, `parse<Type>(value: unknown): <Type>`, throws and returns the
  validated value, so the caller consumes it in an expression.

Prefer the parser when the caller needs the value, the guard when it branches on
the answer, and the assertion only when narrowing in place is the whole job.

## Testing

Tests catch regressions and document behavior. A test that breaks on an internal
refactor with unchanged output guards the implementation, not the behavior.

- Test each rule once, in the unit that owns it. The owner holds the input
  table: one row per accepted or rejected value that proves a distinct rule or
  boundary. A caller test proves only its own wiring with one representative
  value per outcome, such as one valid and one invalid value for a validator; it
  does not repeat the owner's table.
- Test through the public surface. Do not export a symbol only for a test; a
  private helper is reached through its caller.
- Each test asserts the contract of the unit it covers, not the code it
  delegates to: what it reads, what it returns, the errors it names and the
  effects it produces, such as the resources a construct defines or the request
  a client receives.
- A composition layer owns its own resources and the fact that it composes the
  layers below it; it does not repeat their properties.
- Every test names the behavior and its outcome, not the function call. If two
  tests at different layers fail for the same bug, keep the one at the owner.
- Expected values are literal, never computed with the code under test.
- Prefer fine-grained assertions to snapshots: they state the behavior that
  changed.
- Keep tests offline and deterministic: synth tests assert the in-memory
  template, tests of AWS clients inject a fake, and only the documented E2E
  touches an account. The E2E does not replace the owner's test.
- A fixture used by a single test lives in that test file; extract it only when
  a second test needs it. Add a regression input to the owner's table, not to
  every caller.
- Do not assert validation order or call order unless the order is the contract.
  Remove a test when its behavior is covered at its owner.
- A test file mirrors the source file it covers, including its folder:
  `src/<path>/<name>.<ext>` is covered by `test/<path>/<name>.test.<ext>`.

## Tagging

Every taggable resource carries the organization's tags, because the app applies
them once and no stack or construct declares its own:

- `CostCenter`, `cc-<package-name>-<environment>`: filters the cost by product
  and environment.
- `Environment`, `dev` or `prod`: identifies a test resource from a production
  one.
- `Repository`, the canonical `host/owner/name` slug of the package metadata:
  points from the resource to its source code.

Keys are PascalCase and values lower-kebab-case, except `Repository`, whose
value keeps the canonical slug.

## Git

- **`main` is read-only. Never commit there; warn the developer.**
- **Never push and never open a pull request unless explicitly asked.**
- **Never merge, close or delete a pull request, branch, tag, release or
  repository, even with approval. The developer performs those actions: prepare
  the change and hand it over.**
- No force push or rewriting history already pushed; ask before commands that
  discard local work (`git reset --hard`, `git clean`, `git restore` without
  `--staged`, `git checkout -- <path>`, `git branch -D`).
- If a check fails, fix it in a new commit once the branch is pushed, or amend
  only the commit you just made while it is still local.
- Every change goes on a new branch from an up-to-date `main`, named after a
  Conventional Commit type (`feat/…`, `fix/…`, `chore/…`). commit-sentinel does
  not check branch names.
- Commit messages are Conventional Commits in English, with an imperative
  summary and a body only when the why is not obvious; the mechanical shape
  lives in `commit-sentinel.config.ts` and the `commit-msg` hook enforces it.
- Atomic commits: one logical change per commit, and every commit passes the
  checks in [lefthook.yml](lefthook.yml). Never bypass a hook with
  `--no-verify`.
- **Always commit a file move, with the references the new path requires, before
  updating that file, to preserve its history.**
- Stage explicit paths. Never `git add .` or `git add -A`.

## GitHub

- Prefer `gh`; never run `gh auth` or a token command.
- Open pull requests following the [template](.github/pull_request_template.md)
  with every section filled in. Never replace it with a free-form summary.
- In the body, describe the change, not its author: no first person and no
  reference to the developer or an agent.
- State in the body only what the diff, the checks and the developer state.
  Never invent a motivation, a verification or an impact; if the reason for the
  change is not explicit, ask before writing it.
- The agent cannot observe the E2E outcome; it asks the developer and records
  the report.
- Write the body to a file outside the repository and pass it with
  `--body-file`. That file may be linted with rumdl ignoring MD013 and MD041:
  GitHub reflows the text, and the body starts at `## Why`, not at a top-level
  heading.
- CI validates the PR title with `commit-sentinel`; decide it before opening the
  PR.
- A commit message and a PR body are prose, unwrapped: the line-length rule
  covers only Markdown files stored in the repository.

## Security

- The repository and CI logs are public: never commit, print or log secrets,
  credentials or identifying data such as account ids, emails or public IPs.
- Treat every value as untrusted unless it is hardcoded or configured in the
  repository, and secure it following the
  [GitHub Actions secure use reference](https://docs.github.com/en/actions/reference/security/secure-use):
  an untrusted value reaches `run` through an environment variable, never
  interpolated into the script.
- `mise.local.toml` and `cdk.out` are local artifacts; keep them out of Git.

## Read the construct library docs before writing code

Each AWS service's README ships inside `node_modules/aws-cdk-lib`. After
`pnpm install`, find them once with
`find node_modules/aws-cdk-lib -name README.md`. Before writing the constructs
for a service, list the headings of its module README
(`grep -n '^#' node_modules/aws-cdk-lib/<module>/README.md`) and read only the
sections for the constructs you use with `sed -n '<start>,<end>p' <file>`,
following its documented usage and patterns. A module without a README is not an
error; never read a whole README into context or re-read a section.

## Working method

- Work only with the files the task needs; do not read the whole repository.
- If the task conflicts with this file, the tooling or the repository, or is
  ambiguous, stop and ask instead of improvising.
- If a check cannot run, stop and report it; never skip it or make it
  conditional to turn the gate green. Never report a check as passed if it was
  not run.
- Show the final files before committing when the change spans several atomic
  commits, or when one file feeds more than one: a correction then costs an
  edit, not an amend or a revert.
- When you finish, state what changed, which checks ran and what could not be
  verified.

## More resources

- [AWS CDK Reference](https://docs.aws.amazon.com/cdk/api/)
