
# Project Decisions

## Approved Business Requirements

### Inventory
- Unique terminal serial numbers.
- Complete movement history.

### Custody
- No direct transfer between representatives.
- Warehouse return required before reassignment.

### Permissions
- Device Manager and Operations Manager.
- Mutual approval for critical custody operations.

### Deployment
- GitHub repository is the source of truth.
- Changes must be reviewed before production deployment.

## Pending Technical Decisions
- Final database architecture.
- Approval state implementation.
- Excel import validation approach.
- Automated testing coverage.

## Change Control
Record future decisions with:
- Date
- Decision
- Reason
- Approved by

## 2026-11-18 — Development plan and responsibility split
- Decision: adopt issues #3–#10 as the phased development plan. Start implementation
  with CI separation (#3) and Codex/Work governance (#5) in independent branches/PRs.
- Reason: the combined workflow deploys main automatically and review must be
  separated from production authorization.
- Approved by: project owner, explicit "موافق" in the planning conversation.
- Authorized scope: implementation and PR preparation; no merge, deployment,
  AWS/repository configuration change or manager-account setup.
- Implementation ownership: Codex. Acceptance review: Work. Merge and production
  release decisions: project owner, explicitly and separately.
- Custody contract: follow AGENTS.md — pending actions must not change confirmed
  inventory. PR #1's immediate-apply behavior requires correction under issue #7.
- Remaining decisions: exact approval request/concurrency implementation (#7),
  availability of private-repository approval gates and actual IAM trust (#4),
  immutable release provenance (#6). These are not approved infrastructure changes.
