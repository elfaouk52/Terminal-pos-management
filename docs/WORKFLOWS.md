
# Device approvals

The approvals list displays one row per request. Open the request code for its
device and charger totals, item details, history and applicable decision controls.

## Activate the new roles

The verified main administrator configures one Finance Lead, one Finance Officer
and two Operations users in **Users & roles**. Choose **Activate new roles** after
deciding any assignments still pending under the old rules. Existing accounts and
records remain in the workspace. Former Device Manager and Finance Manager
accounts have read-only access until the administrator assigns an active role.

## Bank batches

1. The Finance Officer submits a bank receipt or a return to one bank.
2. The Finance Lead opens the notification and reviews the batch details and
   totals by bank and model. The lead approves or rejects the entire batch.
3. A receipt is added to the warehouse after approval. A rejected receipt appears
   in Trash as a rejected intake and cannot be restored as confirmed inventory.
   Corrected data can be submitted as a new receipt request.
4. A return is recorded only after approval. Rejection leaves custody unchanged.
5. Both Operations users receive an in-app informational notification for each
   approved bank batch, with counts, bank and timestamp.

## Allocation to a representative

1. Either Finance user requests a quantity for a representative in the Assign page.
2. The other Finance user accepts the request and scans the requested devices.
   The selected representative is locked. An unknown serial can be reconciled,
   entered as a proposed new device or removed before submission.
3. Both Operations users are notified. Either may scan and review the serials.
   Matched serials are green. Unmatched scans must be removed or resolved before
   approval. An expected serial can be excluded with a reason, leaving that device
   out of the approved custody change.
4. Rejecting the entire prepared batch returns the same request code to Finance with
   a review note. Finance can revise and resubmit. The application records the
   reviews and applies custody only after Operations approval.
