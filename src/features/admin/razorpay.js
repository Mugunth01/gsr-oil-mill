// Admin module: Razorpay online payment settings.
// Kept deliberately separate from the manual UPI QR settings (orders.js /
// loadUpiSettingsEditor) per requirement -- this is its own panel with its
// own sidebar entry.
//
// This panel only ever writes ONE flag to site_content: enableRazorpay.
// Everything else (Key ID / Key Secret / Webhook Secret) lives in Supabase
// Edge Function secrets, never in this table and never sent to the browser --
// so there is nothing sensitive for this admin UI to display or leak.

import { saveContentToDb } from './content';
import { store } from '../../store/state';
import { showToast } from '../../ui/helpers';

export function loadRazorpaySettingsEditor() {
  document.getElementById('ed-enableRazorpay').checked = store.content.enableRazorpay === true;
  const m = store.content.razorpayMethods || { upi: true, card: false, netbanking: false, wallet: false };
  document.getElementById('ed-rzpUpi').checked = m.upi !== false;
  document.getElementById('ed-rzpCard').checked = !!m.card;
  document.getElementById('ed-rzpNetbanking').checked = !!m.netbanking;
  document.getElementById('ed-rzpWallet').checked = !!m.wallet;
  updateRazorpayMutexNote();
}

function updateRazorpayMutexNote() {
  const note = document.getElementById('razorpayMutexNote');
  if (!note) return;
  const upiOn = store.content.enableUpi !== false && store.content.enableRazorpay !== true;
  note.textContent = upiOn
    ? 'Manual UPI QR is currently active. Turning Razorpay ON will automatically turn the manual QR OFF.'
    : 'Manual UPI QR is currently off.';
}

export async function saveRazorpaySettings() {
  const enableRazorpay = document.getElementById('ed-enableRazorpay').checked;
  const razorpayMethods = {
    upi: document.getElementById('ed-rzpUpi').checked,
    card: document.getElementById('ed-rzpCard').checked,
    netbanking: document.getElementById('ed-rzpNetbanking').checked,
    wallet: document.getElementById('ed-rzpWallet').checked,
  };
  if (!razorpayMethods.upi && !razorpayMethods.card && !razorpayMethods.netbanking && !razorpayMethods.wallet) {
    showToast('Select at least one payment method for Razorpay.', 'error');
    return;
  }
  const updates = { enableRazorpay, razorpayMethods };

  // Enforce mutual exclusion: Razorpay and the manual UPI QR can never both
  // be on. This mirrors the same rule saveUpiSettings() enforces in the
  // other direction, so it holds regardless of which panel the admin uses.
  if (enableRazorpay && store.content.enableUpi !== false) {
    updates.enableUpi = false;
    showToast('Razorpay enabled — manual UPI QR was automatically turned off.');
  } else {
    showToast(enableRazorpay ? 'Razorpay enabled ✓' : 'Razorpay disabled ✓');
  }

  Object.assign(store.content, updates);
  await saveContentToDb(updates);
  loadRazorpaySettingsEditor();
}

// --- expose to window: referenced by inline HTML onclick="" attribute ---
window.saveRazorpaySettings = saveRazorpaySettings;
