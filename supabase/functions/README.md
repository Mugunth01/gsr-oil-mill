# supabase/functions

The following Edge Functions live in your Supabase project (deployed there
directly, not stored as source in this repo, which is why this folder still
looks empty locally):

- `create-razorpay-order` — creates a Razorpay order, re-pricing the cart
  server-side and locking the amount into `payment_intents`.
- `verify-razorpay-payment` — verifies the HMAC signature + confirms capture
  with Razorpay server-to-server, then inserts the paid order.
- `razorpay-webhook` — fallback path so an order isn't left "stuck" if the
  customer closes the tab right after paying; verifies Razorpay's webhook
  signature independently.

Also unchanged and already live: `geocode-pincode`, `delhivery-rate`,
`delhivery-tat`, `send-order-alert`, `send-phone-otp`, `verify-phone-otp`,
`swift-api`, `delete-customer`, `get-wallet-balance`, `check-messaging-balance`.

Required Edge Function secrets (set in Supabase Dashboard -> Edge Functions ->
Secrets -- never in this repo, never in the frontend):

- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET` (from Razorpay Dashboard -> Webhooks, pointed at
  the `razorpay-webhook` function URL, subscribed to `payment.captured` and
  `payment.failed`)

The admin-facing "Enable Razorpay" toggle (Admin Panel -> Razorpay Settings)
only controls whether customers see the online payment option at checkout —
it does not affect these secrets.
