# AWS CDK Event Notifier

AWS CDK construct in TypeScript that sends email notifications for events, like
S3 bucket object creation and deletion, using Amazon SES managed as IaC.

## Motivation

This project started as an exercise to practice Infrastructure as Code with AWS
CDK. It shows best practices such as restricted IAM, unit tests and
infrastructure tests, and serves as a starting point for larger projects that
need this kind of notifications.

## Prerequisites

1. [mise](https://mise.jdx.dev/getting-started.html), which pins Node.js, pnpm
   and the AWS CLI. Run `mise install` once.
1. An AWS SSO profile named in `mise.local.toml` (copy
   `mise.local.example.toml`). mise exports it to every AWS task. If the profile
   does not exist yet, run `aws configure sso`; when the session expires,
   `mise run aws:login` refreshes the token.
1. `NOTIFICATION_SENDER` and `NOTIFICATION_RECIPIENT_CSV` in `mise.local.toml`;
   the list is comma-separated.

## Usage

```sh
mise run pipeline:deploy
mise run pipeline:bucket
mise run cdk:destroy
```

`pipeline:deploy` deploys the stack and asks SES to verify every address, so
open all the verification emails before the test. `pipeline:bucket` is the
manual end-to-end test of the notification: it uploads and removes an object,
and the emails it produces are the verdict. It accepts an optional object key,
so a key that looks like HTML checks that the email shows it as text and never
renders it as HTML; a mail client may autolink a URL it finds in that text,
which is the client reading plain text, not the template. `cdk:destroy` removes
the stack and its objects. `mise tasks` lists every task and its purpose: the
pipelines compose them, so a single task assumes the preconditions of its
pipeline.

## Notifications

The stack sends one email for each object created in or removed from the bucket,
from the configured sender to the configured recipients, with an HTML part and a
text part. The function cannot send any other email.

SES verifies every address, and a new AWS account only delivers to verified
addresses until it leaves the sandbox.

## Tags

The app tags every taggable resource with the cost center, the environment and
the repository it comes from. The standard and the format of each value live in
[AGENTS.md](AGENTS.md#tagging).

To use them in Cost Explorer, activate them as user-defined cost allocation tags
in the Billing and Cost Management console. AWS can take up to 24 hours to show
them.

The `environment` CDK context key defaults to `dev` in `cdk.json`; override it
per deployment with `-c environment=prod`.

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
