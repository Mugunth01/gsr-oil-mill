// ══════════════════════════════════════════════════════════════════════════
// PAYMENTS — PLACEHOLDER ONLY
// ══════════════════════════════════════════════════════════════════════════
//
// Payments are OUT OF SCOPE for this migration pass. This file is a
// deliberately empty stub reserved for the Razorpay client-side integration,
// which will be implemented in a separate, future prompt once merchant
// approval with Razorpay is complete.
//
// Do NOT add any payment logic here yet. The existing COD / UPI checkout
// flow (address, delivery calculation, payment method selection, UPI QR
// display, order placement) is unchanged and still lives, as-is, in
// src/features/checkout.js and src/features/orders.js -- exactly where it
// was in the original single-file app, just relocated verbatim.
//
// When the future Razorpay work begins, this is where the client-side
// integration (loading checkout.js, creating a Razorpay order via the
// reserved supabase/functions/create-razorpay-order Edge Function, opening
// the Razorpay checkout modal, and verifying the payment via
// supabase/functions/verify-razorpay-payment) will be wired in.

export function initPayments() {
  // Intentionally empty. Reserved for future Razorpay client-side integration.
}
