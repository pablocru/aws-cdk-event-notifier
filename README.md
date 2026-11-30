# AWS CDK Event Notifier

AWS CDK construct in TypeScript that sends email notifications for events, like
S3 bucket object creation and deletion, using Amazon SES managed as IaC.

## Motivation

This project started as an exercise to practice Infrastructure as Code with AWS
CDK, with the goal of demonstrating best practices (restricted IAM, templates as
assets, unit and infrastructure tests) and serving as a starting point for
larger projects that need this kind of notifications.

## Prerequisites

1. [mise](https://mise.jdx.dev/getting-started.html), which pins Node.js, pnpm
   and the AWS CLI. Run `mise install` once.
1. An AWS SSO profile named in `mise.local.toml` (copy
   `mise.local.example.toml`). mise exports it to every AWS task. If the profile
   does not exist yet, run `aws configure sso`; when the session expires,
   `mise run aws:login` refreshes the token.

## Usage

```sh
mise install
mise run aws:login
mise run cdk:deploy
mise run aws:bucket:resolve
mise run aws:bucket:ls
```

`mise install` installs the tools, the Node.js dependencies and the Git hooks.
`cdk:deploy` creates the stack. `aws:bucket:resolve` reads the bucket name from
CloudFormation and stores it in `mise.local.toml`, so the bucket tasks can use
it. `aws:bucket:put`, `aws:bucket:ls` and `aws:bucket:rm` exercise the bucket,
and `cdk:destroy` removes the stack and the objects in it.

## Contribute

If you notice any mistakes or have suggestions, I’m all ears! I appreciate any
feedback, so don't hesitate to
[open an Issue on GitHub](https://github.com/pablocru/aws-cdk-event-notifier/issues)
or submit a `Pull Request`.

### Contribution guidelines

1. `Fork` the repository and make your changes in a `new branch`.
1. Document your additions.
1. Use [Conventional Commits](https://www.conventionalcommits.org).
1. Submit a `Pull Request` following
   [the pull request template](.github/pull_request_template.md).

Thank you for helping improve this project!
