
# Terminal POS Management

## Objective
Manage the full lifecycle of POS terminals.

## Main Modules
1. Device Inventory
2. Device Assignment
3. Warehouse Returns
4. Maintenance
5. Representatives
6. User Roles and Permissions
7. Dual Manager Approval
8. Audit Logs
9. Excel Import and Export
10. Dashboard and Reports

## Required Capabilities
- Bulk device registration and updates
- Search by serial number
- Assign terminals to representatives
- Track device custody and status
- Record maintenance and returns
- Track all device movements
- Enforce role-based access controls
- Require dual authorization for critical actions
- Provide reports by region, city and representative

## Data Integrity
No duplicate serial numbers.
No unauthorized custody transfers.
Maintain a complete history of changes.

## Acceptance contract
| ID | Requirement | Acceptance evidence |
| --- | --- | --- |
| INV-01 | No duplicate terminal serials | Intake/replacement and bulk duplicate tests |
| CUS-01 | No direct representative-to-representative transfer | Server rejects the transfer |
| CUS-02 | Approved warehouse return before reassignment | Pending return blocks reassignment |
| APR-01 | Pending/rejected requests leave confirmed inventory unchanged | Before/after state and API tests |
| APR-02 | Only distinct opposite-role manager can decide | Self/same-role/forged identity rejection tests |
| APR-03 | Apply an approved action once against valid current state | Repeat/stale/concurrent and bulk atomicity tests |
| REP-01 | Name, unique code, phone, region and city | Create/edit validation and legacy-field tests |
| AUD-01 | Requests and decisions recorded for each device | Actor, role, time, reason and request/event linkage |
| UI-01 | Red pending indicator separate from confirmed custody | UI, reload and CSV/report consistency |
| REL-01 | Development tests have no production deployment path | Issue #3 workflow policy evidence |
| REL-02 | Exact production artifact needs explicit owner approval | Issues #4/#6 approval and digest evidence |

These are acceptance requirements, not a statement that main or PR #1 already
implements them. Work reports failures and missing evidence explicitly.
Business manager approvals and the owner's software release approvals are
separate mechanisms; neither substitutes for the other.

## Change boundaries
No production data deletion, AWS configuration change, migration, account setup,
merge or deployment follows automatically from an implementation task. New cloud
resources and staging costs need a separate proposal and approval.
