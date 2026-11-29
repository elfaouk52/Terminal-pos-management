
# Device approvals

The approvals list displays one row per request. Open the request code for its
device and charger totals, item details, history and applicable decision controls.

## Configure staff roles

The verified main administrator assigns one Finance Lead, one Finance Officer
and two numbered Operations accounts under **Users & roles**. Staff workflows
are available as soon as a supported role is assigned, subject to its page and
action permissions. A request that needs an approver still requires an eligible
account. Existing records remain in the workspace.

## Bank batches

1. Either Finance user uploads the receipt file and scans its serials. Missing, repeated or unexpected serials block a bulk receipt.
2. The prepared request goes directly to Operations for final acceptance.
   Operations scans the assigned serials or explicitly accepts without scanning
   all serials and enters a reason. The decision and reason are recorded.
3. The super admin selects individual permissions within each role from Settings.
   Existing allocations already awaiting a second Finance decision can still be
   processed from Approvals.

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
