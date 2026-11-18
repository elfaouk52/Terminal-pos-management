# Approval and representative interface — issue #8

The Assign screen submits device operations for approval; it does not change confirmed
custody. Pending devices show a red marker and cannot submit another movement.
Approvals lists pending, approved, rejected or all requests, including intake proposals
that are not yet inventory. Each request shows requester, role, time, devices, proposed
destination, condition and reference. Only the distinct opposite manager sees decision
controls. Rejection requires a reason. Decision identity/role/time/reason remain visible.
Inventory, custody totals and inventory exports use confirmed devices only.

Device timelines and movement exports distinguish requested/approved/rejected phases;
proposed destinations are labelled as such. Legacy acknowledgement events are preserved
and marked for manual review. Representative edits show before/after profile snapshots
in the affected devices' timelines/CSV, with authenticated actor evidence, without moving
those devices. Representatives require name, unique code, phone, region and city. Legacy
missing fields are displayed as not recorded and must be filled when editing.

The isolated demo lets the user switch between two synthetic manager identities. Sample
fixtures are approved during initialization; subsequent demo actions use the same pending
engine and explicit opposite-role decision. Mode switches are blocked while requests run;
loading live data clears stale records/identity, and generation guards ignore stale reads.
No production accounts or groups are provisioned by this change. Neither supplied email
address is hardcoded as authority. Account-to-role mapping remains owner-managed.

Validation: engine/API tests, component server-rendering and CSV tests, representative
edit tests, delayed-response tests, TypeScript and local build. Browser interaction and
live AWS acceptance have not been performed; keep this PR draft until issue #9 acceptance.
Depends on #13 (request engine), which depends on #11 (development-only CI). PR #1's older
immediate-effect acknowledgement implementation must not be merged as an alternative.
