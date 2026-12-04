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
1. Two email addresses in `mise.local.toml`, `NOTIFICATION_SENDER` and
   `NOTIFICATION_RECIPIENT`, as the CDK tasks pass them to the stack.

## Usage

```sh
mise install
mise run aws:login
mise run pipeline:deploy
mise run pipeline:bucket
```

`mise install` installs the tools, the Node.js dependencies and the Git hooks.
`pipeline:deploy` checks the session, deploys the stack and stores the bucket
name from CloudFormation in `mise.local.toml`. The stack asks SES to verify both
addresses, so open the two verification emails before running the next pipeline.
`pipeline:bucket` asserts that SES has verified them, then uploads an object and
deletes it, in that order; each write triggers a notification email.
`aws:bucket:ls` lists the objects, and `cdk:destroy` removes the stack and the
objects in it. The pipelines are the supported entry point: running a single
task, such as `aws:bucket:put`, assumes its preconditions.

## Notifications

The stack subscribes one Lambda function to the `s3:ObjectCreated:*` and
`s3:ObjectRemoved:*` events of the bucket. For each record in the event, the
function sends a plain-text email with Amazon SES from `notificationSender` to
`notificationRecipient`.

The function role may only call `ses:SendEmail` on the sender and recipient
identities, with `ses:FromAddress` equal to the sender and `ses:Recipients`
limited to the recipient. The addresses come from the `notificationSender` and
`notificationRecipient` CDK context values, which the CDK tasks fill from the
`NOTIFICATION_SENDER` and `NOTIFICATION_RECIPIENT` environment variables;
`cdk.json` defaults both to `notifications@example.com` so a synth needs no
configuration.

A new AWS account starts in the SES sandbox, which only delivers to verified
addresses, hence the two identities and the verification step above. Leave the
sandbox to send to arbitrary recipients.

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
