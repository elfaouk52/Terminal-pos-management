
# Device approvals

The approvals list displays one row per request. Open the request code for its
device and charger totals, item details, history and applicable decision controls.

## Configure staff roles

The verified main administrator assigns one Finance Lead, one Finance Officer
and two numbered Operations accounts under **Users & roles**. Staff workflows
are available as soon as a supported role is assigned, subject to its page and
action permissions. A request that needs an approver still requires an eligible
account. Existing records remain in the workspace.

## Bank batches and movement approvals

Either Finance officer can initiate a bank receipt or return. The other Finance
officer decides the whole batch. Operations receives an informational notice after approval.
The same independent Finance review applies to a Finance-initiated representative
handover, warehouse return or condition update.

Either Finance officer may decide an Operations warehouse return or condition update.
Operations receives the decision, including the reason for a rejection. Custody
changes on approval. A condition update preserves the custodian.

Operations requests devices by bank, quantity and representative. Either Finance
officer can accept the request and prepare the serials. Operations then verifies
the allocation or explicitly accepts it with a recorded reason. Older allocations
already awaiting a second Finance decision remain actionable.

## Maintenance custody

Operations records sending a device to maintenance and receiving it back directly.
A device sent from a representative's custody keeps that representative association
and returns to the same representative. A warehouse-held device returns to its
original warehouse. For older repairs with no recoverable origin, Operations
selects a warehouse when receiving the device.

## Inventory control center

The control center opens the existing operational forms and request queues. Start
from a stock balance, an exception or a recent audit entry to open the associated
devices, request, or movements. A device can return from representative custody to
the warehouse; assignment from the warehouse can then start for another
representative. Maintenance intake and repair receipts use the same device record.

The current inventory balances use confirmed device records. Devices in company
custody are those in a warehouse, with a representative, or under maintenance.
A warehouse device reserved by an open request is held separately from available
warehouse stock. Proposed bank intakes are listed in approvals; returned devices
are shown in a separate balance and archived records are listed in Trash.

The inventory report groups current balances and charger or damage figures by
bank, model, warehouse, representative, region or city. Region and city come
from the current representative profile. A group or status count opens the
same filtered set in the inventory register. Inventory exports use the current
filters across all pages, while selecting devices for a movement is limited to a
200-device batch.

The activity report uses applied movement records within the requested Riyadh
time range. It excludes proposals, rejected actions, representative profile
changes, and legacy decisions that only acknowledge an already-logged event.
An action involving several devices contributes one movement for each device.
Open a bar to inspect and export the corresponding events in the movement register.

### Maintenance receipt and bank file review

For a service receipt, record the work performed, the tested operating condition,
and the handover reference. Each serial has its own physical condition and optional
service reference. Enter the cost in SAR, use zero for a free repair, and leave
the amount empty if the cost is unknown. The service visit is available in the
device timeline and the maintenance workbook. Receiving a faulty device records
its condition separately from its return to the original custodian.

Use the Excel intake template for bank files. The review lists original file rows
and validation errors before submission. Correct the source file and upload it
again, then scan the serials and record each screen and charger. The physical
receipt date and bank document reference are kept separately from the REQ code
and approval time.

### Regional structure and archive decisions (five-role workflow)

- A supervisor is a directory record, not an account. The owner and Operations users with Representatives page and edit access manage supervisors and representatives. Legacy or imported representatives may remain unlinked. Supervisor codes are unique ignoring case. Move linked representatives before moving their supervisor to a different region.
- Disabling a person requires a reason. No custody is transferred by this action. Existing assignments can be returned. An inactive representative or one reporting to an inactive supervisor cannot receive a new assignment. Finance can decline a blocked request during preparation or revision with a reason. Operations may return a prepared request for revision.
- The allocation captures the requested destination at creation. Current availability is checked again before handover. Inventory grouping uses the current reporting line. Directory changes are recorded separately from physical device movements.
- Finance or Operations proposes archiving. The owner reviews these proposals, including pending staff archive requests. The owner restores archived records directly. Older owner-originated proposals retain their previous reviewer route. Archive never purges history.
- In the five-role workflow a terminal ID is unique within its bank, including archived records and pending reservations. Serial numbers remain unique across banks. The legacy workflow retains global TID uniqueness. Use the bank with the TID in reconciliation.

### Withdrawal
In the five-role workflow the original submitter must still have the submitting role, action permission and approval page access. Withdrawal requires a reason and applies to the whole pending request only. A partial decision or Finance opening an allocation prevents withdrawal. Withdrawal releases reservations, keeps the original request number and history, and replaces the actionable alert for reviewers. No inventory, custody or confirmed movement is created. A corrected submission receives a new code.
