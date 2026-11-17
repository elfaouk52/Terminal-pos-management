# Business workflows

These define target behavior for issues #7–#9; they do not certify existing code.

## Request and decision
1. An authenticated Device Manager or Operations Manager proposes a critical
   operation with device IDs, destination, condition and a movement reference.
2. Validate the request and record it as pending. Keep confirmed custody unchanged.
   For intake, pending devices must not enter confirmed stock or its totals.
3. Show the pending request in red alongside the confirmed location.
4. A different user with the opposite manager role reviews the exact request.
5. On approval, revalidate current device state and permissions, apply once
   atomically, then record approver identity, role, time and before/after state.
6. On rejection, record the reason and decision without changing confirmed stock.
7. Repeated decisions, stale requests and conflicting operations must not overwrite
   newer state. Codex must propose the concurrency policy in issue #7.

## Device routes
| Operation | Required confirmed starting state | Result after approval |
| --- | --- | --- |
| Intake | New validated device | Company warehouse |
| Assign | Warehouse | Selected representative |
| Warehouse return | Representative | Selected company warehouse |
| Send to maintenance | Warehouse or representative | Maintenance |
| Receive from maintenance | Maintenance | Selected warehouse; retain serial history |
| Reassign to another representative | Approved warehouse receipt first | Separate approved assignment |

A pending warehouse return is not a warehouse receipt. An assignment to the next
representative is blocked until receipt is approved. Bulk failures must not
partially update inventory. Duplicate serials and invalid references are rejected.

## Representatives and audit
Representatives require name, unique code, phone, region and city. Preserve
identifier/phone text and existing history when completing legacy records.
Each device request, approval and rejection has an authenticated actor, role, time,
reason/reference and a link to the request. Confirmed reports exclude pending
effects. CSV exports must agree with the on-screen log.

## Decisions still needed
The PR for issue #7 must specify treatment of competing requests, whether/how
pending requests can be cancelled, the precise list of other critical actions
(e.g. archive/restore), and legacy-state compatibility. Do not infer approval for
data migration, automatic rollback or expanded permissions.
