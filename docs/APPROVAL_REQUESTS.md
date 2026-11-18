# Pending custody requests — issue #7

Confirmed inventory lives in `devices`; proposals live in optional `requests`.
All device operations (intake, assignment, warehouse return, maintenance send/receive,
condition changes, bank return, archive and restore) require an authenticated device
or operations manager to submit and a different user in the opposite role to decide.
Settings edits are immediate for authorized editors. No email is hardcoded as a role.
Cognito account/group configuration is outside this change and requires owner approval.

A request stores the sanitized command, immutable before/proposed-after snapshots,
requester identity and role, and decision identity, role, UTC time and reason.
Requested, approved and rejected events are appended per device. Requested/rejected
event `after` snapshots describe proposals, not confirmed movements. Existing event
entries are never rewritten. Approval applies once; duplicate decisions fail.

Only one pending request may affect a device. Pending proposals also reserve serial
and bank/TID pairs. Rejection requires a reason, keeps inventory unchanged and releases
reservations. Approval revalidates current snapshots, destination references, serial/TID
uniqueness, capacity and lifecycle transitions before applying the whole batch. Stale
requests must be rejected and resubmitted. The store's revision/ETag conditional write
ensures only one concurrent decision commits; clients refresh after a 409 conflict.
Reassignment requires an approved warehouse return first, then a separate assignment.

Legacy documents without requests remain readable. Existing confirmed inventory and
history are retained. Earlier immediate-effect `event.approval` acknowledgements are
not converted into new requests or automatically approved: review them manually against
physical inventory before deciding on any separate remediation. No migration, AWS
change or production write has been performed. Stored history is append-only through
this application, not protected against a storage administrator rewriting the document.

Issue #8 supplies the complete request/decision interface. Do not release this engine
with the old interface. PR #11's isolated CI is a dependency; owner authorization is
still required separately for merge and release. Test fixture auto-approval is used
only for synthetic demo/test setup, never as a live API authorization path.
