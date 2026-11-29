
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
- The designated verified main administrator manages access. Once the new roles are
  active, configure one Finance Lead, one Finance Officer and two numbered
  Operations accounts sharing one review queue. See docs/WORKFLOWS.md for activation and legacy accounts.
- Either Finance officer submits bank batches for the other. Operations requests an allocation.
  A different Finance officer approves preparation before an Operations user verifies
  serials before custody changes.
- A manager cannot approve their own request.
- Mark pending actions yellow, approved actions green and rejected actions red.
  Bank batches are decided together. New allocations require a full serial match.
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

