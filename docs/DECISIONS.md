
# Project Decisions

## Approved Business Requirements

### Inventory
- Unique terminal serial numbers.
- Complete movement history.

### Custody
- No direct transfer between representatives.
- Warehouse return required before reassignment.

### Permissions
- The designated owner manages invitations, unique operator codes and roles.
- With the new roles active, the Finance Lead approves complete bank batches submitted by the Finance Officer. An independent Operations reviewer verifies the serials for Finance allocations. Partial decisions affect only the selected devices in workflows that support them.
- A replacement serial stays attached to the same terminal ID and its prior serial remains in history.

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

