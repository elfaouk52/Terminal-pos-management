# Development and review process

## Roles and approval boundaries
| Role | Responsibility | Cannot infer authority to |
| --- | --- | --- |
| Codex | Implement authorized issue, isolated branch, tests, PR | Merge, auto-merge, deploy, alter AWS/settings |
| Work | Requirement-by-requirement review at exact SHA | Substitute acceptance for owner permission |
| Owner | Explicit scope, merge, configuration and release decisions | — |

Tools may act through the same GitHub account as the owner. A GitHub actor name,
assignee, CODEOWNERS match or agent-written approval comment is not evidence that
the human approved. Preserve a reference to the owner's explicit instruction.
Creating an issue or PR does not start an external Codex task automatically.

## Procedure
1. Read AGENTS.md, PROJECT_SPEC.md, WORKFLOWS.md, DECISIONS.md and the issue.
2. Confirm implementation scope is authorized. Use one branch/PR per issue:
   `chore/issue-3-ci-only`, `docs/issue-5-development-governance`, or
   `feat/issue-N-short-name`. Declare dependencies; do not silently include another issue.
3. Codex implements and runs relevant checks without production credentials or
   customer data. Provide changed behavior, tests, remaining limits and a mapping
   from acceptance criterion to evidence. Do not mark untested items passed.
4. Open a PR using the template. Include the exact source SHA in the review
   handoff, test commands/results, affected files and operational prerequisites.
5. Work reviews that SHA and publishes an acceptance record:
   criterion ID; pass/fail/not verified; evidence; risk; required correction.
   Any failed or unverified required criterion returns to Codex or needs an explicit
   documented owner exception. Work must distinguish automation from human approval.
6. After acceptance, ask the owner to approve merge of the specific PR/SHA.
   No automatic merge. Resolve/retest conflicts and obtain a fresh review if code changes.
7. After an authorized merge, CI only verifies/builds. Release preparation identifies
   the exact commit, artifact digest, test run, known risks and rollback target.
8. Obtain a separate owner approval for that exact production release and any
   configuration change. Rejection or missing evidence stops the release.
   The production gate is not active until issues #4 and #6 are implemented,
   explicitly approved, configured and verified.
9. Record actual deployment evidence only if deployment was authorized and performed.

A new commit invalidates acceptance and merge/release approval for the previous
revision. A changed artifact digest also needs renewed release approval.
An instruction approving this development plan authorizes scoped implementation;
it does not authorize steps 6–9 or live infrastructure changes.

## Review record
```text
Issue / PR:
Reviewed head SHA:
Reviewer role: Work
Criterion | Pass / Fail / Not verified | Evidence
Tests and environment:
Production / AWS activity: none, or explicit approved action and result
Outstanding corrections / exceptions:
Owner merge approval: not granted / explicit instruction reference and SHA
Owner release approval: not granted / explicit instruction reference, SHA, digest
```

Do not report an independent Work review if only Codex self-review occurred.

## Proposed repository safeguards (not applied by these documents)
- Require PRs and the accepted CI checks; restrict direct main pushes and bypasses.
- Propose CODEOWNERS coverage for workflows, deploy/setup scripts and business specs
  once the owner confirms eligible independent reviewers; the shared owner/agent
  identity must not be represented as independent human review.
- Check private repository plan support before relying on environment reviewers
  or branch rules. Configure nothing without explicit authorization.
- No automatic deployment while a satisfactory gate is unavailable.

## Initial transition
Issue #3 must be the first approved merge, after checking/cancelling or disabling
legacy runs with separate owner authorization. Until then even this docs-only PR
would trigger the old deployment if merged. Do not rerun legacy deployment jobs.
The detailed rollout checklist belongs to issue #3 (docs/CI_BOOTSTRAP.md).

## Tabletop acceptance scenarios
| Scenario | Required decision |
| --- | --- |
| All criteria pass, no owner merge approval | Ready for decision; do not merge |
| Failed custody test | Return to Codex; no acceptance |
| New commit after Work acceptance | Review and approve the new SHA again |
| Merge approved, release not approved | CI only; no AWS update |
| Owner plan approved, account setup pending | Do not run Cognito/setup scripts |
| Agent runs under owner's GitHub username | Do not treat actor identity as human approval |
| Main still has legacy deploy workflow | Block unrelated merges pending issue #3 transition |
