
# Device approvals

The approvals list displays one row per request. Open the request code for its
device and charger totals, item details, history and applicable decision controls.

## Activate the new roles

The verified main administrator configures one Finance Lead, one Finance Officer
and two Operations users in **Users & roles**. Choose **Activate new roles** after
deciding any assignments still pending under the old rules. Existing accounts and
records remain in the workspace. Former Device Manager and Finance Manager
accounts cannot access inventory until the administrator assigns an active role.

## Bank batches

1. Either Finance user uploads the receipt file and scans its serials. Missing, repeated or unexpected serials block a bulk receipt.
2. The other Finance user reviews the models, quantities, chargers and bank. Approval adds the devices to the warehouse. Rejection files the proposed receipt in Trash.
3. Bank returns follow the same independent approval. Operations receives an informational notification after a bank batch is approved.

## Allocation to a representative

1. Operations 1 or 2 selects the bank, representative and quantity. Either Finance user accepts the request and scans the devices.
2. The other Finance user reviews the prepared serials. Rejection closes the allocation in deleted actions and releases its reservations.
3. After financial approval either Operations user scans the full batch. A match records custody. Rejection returns the same request to Finance for correction and a fresh independent review.
4. The super admin selects individual permissions within each role from Settings. Existing shared Operations accounts receive distinct numbered slots.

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
