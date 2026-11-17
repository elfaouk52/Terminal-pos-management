# Development CI transition — issue #3

This change removes the combined deploy workflow and introduces verification only.
It does not change IAM, Cognito, Lambda, inventory or repository settings. Until
this PR is explicitly approved and merged, main still has the old automatic deploy.
Do not merge any other PR first, including documentation-only PRs.

## Before the first merge (owner-approved operational actions)

1. Work reviews the exact PR head SHA, policy tests, typecheck, tests and build.
2. Read GitHub Actions runs for **all branches**, including queued/in-progress,
   waiting and requested runs of the old `Test and deploy to AWS` workflow.
   Record run ID, SHA, event, status and whether AWS steps have started.
3. Ask the owner for explicit permission to disable the legacy workflow and cancel
   outstanding legacy jobs. Do not execute these operations based on plan approval.
   A cancellation does not undo an AWS write that already happened; inspect that
   run before claiming the production version is unchanged.
4. Check active cloud operations read-only with authorized AWS access if a legacy
   deployment started. Without that access, mark production state unverified.
5. Obtain approval to merge the reviewed CI-only commit. Merge no feature changes.
6. Verify the resulting main run contains only `verify`, no AWS credentials or
   deployment job. Do not manually dispatch the old workflow or rerun old runs.
7. Check that old deployment workflows are disabled and remain disabled. Workflow
   deletion does not revoke IAM permissions or guarantee that an old run cannot
   be rerun. Issue #4 must address deployed trust and remaining bypass paths.

None of steps 2–7 have been executed merely by adding this document. State the
actual evidence and remaining work in the Work acceptance record.

## Security and verification boundaries

Development CI runs on pushes to any branch, PRs targeting main, and manual CI
requests. It has contents:read, no OIDC, no production environment, no secrets in
workflow definitions, no saved checkout credentials and a GitHub-hosted runner.
Dependencies are installed without lifecycle scripts. Only pinned checkout/setup
and explicit typecheck/test/build commands are allowed by the policy tests.

Tests parse every workflow and reject extra workflows, cloud credentials, deploy
commands, write permissions, privileged triggers, secret injection, self-hosted
runners and ignored test failures. These are static regression tests, not a claim
of live AWS isolation or resistance to an administrator changing the tests, IAM
or GitHub settings. Application tests/builds still execute repository code.

The production release workflow is intentionally absent. Main CI success provides
verification evidence, not release approval. Immutable artifacts, protected
approval and release eligibility/provenance checks belong to issues #4 and #6.
Legacy manual deploy/setup scripts remain unchanged and must not be executed
without separate owner authorization.
