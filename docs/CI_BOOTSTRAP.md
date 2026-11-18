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

The inventory below is a read-only snapshot, not authorization for steps 3–7.
Repeat the inventory immediately before any owner-approved first merge. No run
has been cancelled, disabled, dispatched or rerun as part of this implementation.

## Read-only legacy inventory

Snapshot: **18 November 2026, 12:48–12:50 Asia/Riyadh**. GitHub's paginated
workflow/run and job APIs were read for all branches. The legacy workflow
`420571022` (`.github/workflows/deploy.yml`) is still **active** in repository
settings. Every returned legacy run was completed; no repository run was queued,
in progress, waiting, requested, pending or otherwise non-completed at that time.

| Run | Event / branch | Head SHA | Conclusion | AWS job evidence |
| --- | --- | --- | --- | --- |
| [44186777423](https://github.com/elfaouk52/Terminal-pos-management/actions/runs/44186777423) | PR / docs/issue-5-development-governance | e444f017c280b353f9f38029d0ef3d34939b7680 | success | deploy skipped |
| [44183836139](https://github.com/elfaouk52/Terminal-pos-management/actions/runs/44183836139) | PR / feature/custody-manager-approvals | e39ab34f33ab4a9e58d82b30b10611270a81d613 | success | deploy skipped |
| [44182736573](https://github.com/elfaouk52/Terminal-pos-management/actions/runs/44182736573) | push / main | 04954705e99747d056514ce47c9a0b4a0a104485 | failure | AWS authentication succeeded; update/verification failed |
| [44181315893](https://github.com/elfaouk52/Terminal-pos-management/actions/runs/44181315893) | PR / setup/project-docs | efb9ff2196088f22f6d3839e5c11014db888fbea | success | deploy skipped |
| [44030775709](https://github.com/elfaouk52/Terminal-pos-management/actions/runs/44030775709) | PR / feature/custody-manager-approvals | 420de2f9efef2ea65037337adf62609a2e612e30 | success | deploy skipped |
| [43950360019](https://github.com/elfaouk52/Terminal-pos-management/actions/runs/43950360019) | push / main (attempt 2) | 52fc269acabf9fc7b5b742177601b21ac036667c | failure | AWS authentication succeeded; update/verification failed |

A failed deployment does **not** prove that Lambda was unchanged: the old helper
updates code before checking its hash and public endpoints. No AWS API was called
to inspect these historical updates; deployed code and IAM remain **unverified**.
Deleting the YAML in this PR affects the workflow selected for the eventual merge
commit, so that commit has only development CI. It does not stop already-created
jobs or make historical deployment reruns safe. Owner-authorized retirement of
those paths remains a prerequisite to the first merge, not an action taken here.

## Security and verification boundaries

Development CI runs on pushes to any branch, PRs targeting main, and manual CI
requests. It has contents:read, no OIDC, no production environment, no secrets in
workflow definitions, no saved checkout credentials and a GitHub-hosted runner.
Instance metadata credential discovery is disabled. Before npm installation, a
dependency-free guard rejects AWS configuration/credential variables, GitHub OIDC
request variables and default AWS configuration/credential files. It logs names
only, never values. Existing runs are not automatically cancelled by concurrency.
Dependencies are installed without lifecycle scripts. Only pinned checkout/setup
and explicit verification commands are allowed by the policy tests. Root npm
scripts are checked as well, including rejection of new pre/post lifecycle hooks.

Tests parse every workflow and reject extra workflows, cloud credentials, deploy
commands, write permissions, privileged triggers, secret injection, self-hosted
runners and ignored test failures. Local event simulations execute the checked-in
shell steps with npm and AWS stubs for a PR, main push, branch push, manual CI and
failed tests. Allowed events make zero AWS calls; failed tests stop before build.
Injected credentials stop CI before installation. The stub itself is tested to
record attempted calls so that an empty call log is meaningful.

These checks do not emulate GitHub's scheduler, OIDC service or live IAM and are
not a network sandbox. They do not protect against an administrator changing the
tests, IAM or GitHub settings. Application tests/builds still execute repository
code. Live AWS permission/release tests are intentionally unrun: this task does
not authorize AWS access, manual workflow dispatch, a merge or deployment.

The production release workflow is intentionally absent. Main CI success provides
verification evidence, not release approval. Immutable artifacts, protected
approval and release eligibility/provenance checks belong to issues #4 and #6.
Legacy manual deploy/setup scripts remain unchanged and must not be executed
without separate owner authorization.
