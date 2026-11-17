
# Terminal POS Management - Development Instructions

## Project Purpose
This application manages POS terminal inventory, assignments,
returns, maintenance, representatives and approvals.

## General Rules
- Inspect existing code before making changes.
- Preserve all existing working features.
- Do not delete production records.
- Do not modify AWS deployment settings without approval.
- Never commit passwords, API keys or other secrets.
- Follow the existing project architecture.
- Write tests for critical business rules.

## Device Management
- Each terminal must have a unique serial number.
- A device assigned to a representative cannot be directly
  transferred to another representative.
- The device must return to warehouse custody first.
- Track warehouse, representative and maintenance movements.
- Record each action in the audit log.

## Representatives
Each representative must have:
- Name
- Unique code
- Phone number
- Region
- City

## Roles and Approvals
- Support Device Manager and Operations Manager roles.
- Critical actions initiated by one manager require
  approval from the other manager.
- A manager cannot approve their own request.
- Pending actions must be visibly marked in red.
- Pending actions must not change confirmed inventory
  custody before final approval.
- Log approval, rejection and all relevant changes.

## Development Workflow
- Read docs/PROJECT_SPEC.md before new development.
- Read docs/WORKFLOWS.md for business procedures.
- Check docs/DECISIONS.md for approved decisions.
- Use a separate branch for each feature.
- Run appropriate tests before submitting changes.
- Create a Pull Request for review.
- Never deploy directly to production.

## Codex / Work / owner responsibilities
- Codex implements an authorized issue in one isolated branch and opens a PR.
- Work reviews acceptance criteria against the exact PR head SHA and evidence.
- Neither tool may treat its own GitHub identity, a successful check, a Work
  review, or the owner's plan approval as authorization to merge or deploy.
- The owner explicitly approves a named PR and SHA for merge; production release
  needs a separate approval naming the source SHA and artifact digest.
- A new commit requires a new Work review and renewed approval for that revision.
- Read docs/DEVELOPMENT_PROCESS.md and use the PR template.
- Never enable auto-merge, dispatch a deployment, run AWS setup/invitation scripts,
  or change cloud/repository settings without explicit approval for that action.
- Before merging any PR, complete issue #3's CI-only transition. Until it is merged
  and legacy runs are retired, even a documentation merge can trigger AWS updates.
- Do not merge PR #1 as written: its immediate custody changes conflict with the
  pending-until-approved rule. Correct it through issue #7.
