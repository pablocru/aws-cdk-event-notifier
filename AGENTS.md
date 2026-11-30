# AGENTS.md

Permanent instructions for coding agents in this repository. Keep this file
accurate: when you change tooling, scripts, tasks or conventions, update it in
the same change. State the outcome a rule protects, not the technique that
achieves it, and never duplicate a fact that has a source of truth elsewhere.

## Project

`aws-cdk-event-notifier`: an AWS CDK app in TypeScript. The entry point is
`src/bin/event-notifier.ts` and the stack is `EventNotifierStack` in
`src/lib/event-notifier-stack.ts`; `cdk.json` tells the CDK Toolkit how to run
the app. The repository is public: code, comments, docs, commits and pull
requests are in English, and only the chat with the developer may be in Spanish.

## Where each rule lives

- `AGENTS.md`: invariants, policy and boundaries.
- `mise.toml`: toolchain versions and every command. Source of truth for the AWS
  and CDK tasks.
- `package.json`: scripts and pinned versions. Source of truth for the local
  checks.
- `lefthook.yml`: the checks that must pass before a commit or a push. Source of
  truth for what "done" means locally.
- `.github/workflows/quality-gate.yml`: the CI gate, which runs those scripts
  plus a synth.
- `.github/pull_request_template.md`: the required pull request sections.
- Code and tests: how the stack is built and the proof that it holds.

## Approval

- **Every action that changes local state beyond the files the task needs, or
  any remote or AWS state, needs explicit approval for that action.** A general
  "go ahead" approves only the step just described, never the rest of a plan.
- Show the exact command before asking and wait for the answer. Do not batch
  several remote actions behind one approval.
- Read-only inspection (`git status`, `git log`, `gh pr view`, `gh api` with
  GET, `pnpm exec cdk diff`) needs no approval.

## Commands

- Run the workflow through `mise`. `mise install` installs the tools, the
  Node.js dependencies and the Git hooks; the tasks in `mise.toml` cover login,
  bootstrap, deploy, destroy and the bucket.
- `mise.local.toml` is ignored and holds the profile and the bucket name; start
  from `mise.local.example.toml`. Never commit or overwrite it.
- Use the mise tasks for AWS operations instead of calling `aws` or `cdk`
  directly when a task exists.
- `pnpm quality:check` runs every local check and `mise fmt --check` checks the
  mise configuration. A CI step must call a script, never repeat its command.
- Order `mise.toml` by section, each with its comment header: settings, tools,
  hooks and task templates first, then the task sections in the order the
  developer runs them: session, stack and bucket. Within a task section, order
  the tasks by that same execution order: in the stack section `bootstrap`
  first, then `deploy` and `destroy`; in the bucket section `resolve` before
  `ls`, `put` and `rm`. Every task stays in the section it belongs to.

## Git

- **`main` is read-only. Never commit there; warn the developer.**
- **Never push and never open a pull request unless explicitly asked.**
- **Never merge, close or delete a pull request, branch, tag, release or
  repository. The developer performs those actions: prepare the change and hand
  it over.**
- No force push or rewriting history already pushed; ask before commands that
  discard local work (`git reset --hard`, `git clean`, `git restore` without
  `--staged`, `git checkout -- <path>`, `git branch -D`).
- If a check fails, fix it in a new commit once the branch is pushed, or amend
  only the commit you just made while it is still local.
- Every change goes on a new branch from an up-to-date `main`, named with a
  Conventional Commits type, for example `chore/…`.
- Conventional Commits in English: `type(scope): imperative summary`, lowercase
  after the colon, no trailing period, 72 characters max. A body only when the
  why is not obvious.
- Atomic commits: one logical change per commit, and every commit passes the
  checks in [lefthook.yml](lefthook.yml). Use the configured hooks and never
  bypass them with `--no-verify`.
- Stage explicit paths. Never `git add .` or `git add -A`.

## GitHub

- Prefer `gh`. Read-only commands are allowed.
- Anything that creates or edits a remote object (`create`, `edit`, `comment`,
  `merge`, `api` with POST, PUT, PATCH or DELETE) needs approval: show the exact
  command and wait. Never run `gh auth` or a token command.
- Open pull requests following the [template](.github/pull_request_template.md)
  with every section filled in. Never replace it with a free-form summary.
- Write the body to a file outside the repository and pass it with
  `--body-file`; write it unwrapped. That file may be linted with rumdl ignoring
  MD013 and MD041: GitHub reflows the text, and the body starts at `## Why`, not
  at a top-level heading.
- The PR title is the commit that lands on `main`: write it as a Conventional
  Commit and decide it before opening the PR.
- `main` uses squash merges. The subject is the PR title with the `(#<number>)`
  reference GitHub appends; the body is the PR's `## Why` section in prose,
  never a list of commits. Do not pass a subject that drops the reference.
- Commit messages and PR bodies are prose, unwrapped: the 80-column limit
  applies only to Markdown files stored in the repository.

## Security

- The repository and CI logs are public: never commit, print or log secrets,
  credentials or identifying data such as account ids, emails or public IPs.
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

## Check your work

- `pnpm quality:check` — formatting, lint, hooks configuration, types and unit
  tests.
- `mise fmt --check` — the mise configuration.
- `pnpm exec cdk synth` — synthesize the template; it writes `cdk.out`.
- `pnpm exec cdk diff` — compare against the deployed stack.
- `pnpm exec cdk deploy`, `cdk bootstrap` and `cdk destroy` change a real AWS
  account. Ask the developer first, stating the account, region and stack.
- CI runs the same scripts plus a synth behind the required `Quality Gate`
  check.

## Working method

- Work only with the files the task needs; do not read the whole repository.
- If the task conflicts with this file, the tooling or the repository, or is
  ambiguous, stop and ask instead of improvising.
- If a check cannot run, stop and report it; never skip it or make it
  conditional to turn the gate green. Never report a check as passed if it was
  not run.
- When you finish, state what changed, which checks ran and what could not be
  verified.
- When you add or change a rule, audit the repository for stale or duplicated
  references and update them in the same change.

## More resources

- [AWS CDK Reference](https://docs.aws.amazon.com/cdk/api/)
