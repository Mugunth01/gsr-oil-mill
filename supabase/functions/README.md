# supabase/functions

This folder is intentionally empty for now.

It is reserved for the payment-related Supabase Edge Functions that will be
added in a future, separate migration pass once Razorpay merchant approval
is complete:

- `create-razorpay-order`
- `verify-razorpay-payment`
- `razorpay-webhook`

Do not create these functions yet. All existing Edge Functions this app
already depends on (`geocode-pincode`, `delhivery-rate`, `delhivery-tat`,
`send-order-alert`, `send-phone-otp`, `verify-phone-otp`, `swift-api`,
`delete-customer`, `get-wallet-balance`) are unchanged and continue to live
in your Supabase project exactly as before — this migration did not touch
any Edge Function code, name, or contract.
