<!--
Write pull requests in English.
Describe the final diff against main, not the intermediate steps that were
later changed.
The PR title becomes the squash commit subject and the merge commit body stays
empty. Write `## Why` as prose for the reviewer, not as a list of commits.
-->

## Why

<!-- The problem this change solves and why it matters. -->

## What

<!-- What changed, at the level of files, roles and behavior. -->

## How verified

<!-- Commands run and any manual/visual verification, including the real E2E
result through the mise pipelines for changes that can affect the deployment; a
change that cannot affect it says so. The checks in lefthook.yml must pass. -->

## Risk to infrastructure

<!-- None: no AWS resources touched. Otherwise: resources created, replaced
or deleted, IAM scope, data loss, cost and rollback. -->
