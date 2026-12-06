// Login/register/OTP/forgot-password + session bootstrap + notifications.

import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../config/env';
import { updateCartCount } from './cart';
import { openProductPage } from './products';
import { dbGet, dbInsert, dbUpdate } from '../lib/api';
import { sb } from '../lib/supabaseClient';
import { closeMobileMenu, showPage } from '../main';
import { store } from '../store/state';
import { escHtml, showToast } from '../ui/helpers';



export let otpRegData = {};
export let customGeneratedOTP = '';
export let otpTimer = null;
export let otpCountdown = 60;
export let forgotOTP = '';
export let forgotResetToken = '';
export let forgotUserPhone = '';
// ══════════ NOTIFICATIONS ══════════
export let notifications = [];
export let notifUnreadCount = 0;
export async function loadNotifications() {
  if (!store.currentUser) return;
  try {
    const [{ data, error }, { data: dismissedData }] = await Promise.all([
      sb.from('notifications').select('*').or(`user_id.eq.${store.currentUser.id},user_id.is.null`).order('created_at', { ascending: false }).limit(50),
      sb.from('notification_dismissals').select('notification_id').eq('user_id', store.currentUser.id)
    ]);
    if (error) throw error;
    const dismissedIds = new Set((dismissedData || []).map(d => d.notification_id));
    notifications = (data || []).filter(n => !dismissedIds.has(n.id));
    const lastSeen = store.currentUser.lastNotificationsSeenAt ? new Date(store.currentUser.lastNotificationsSeenAt) : null;
    notifUnreadCount = notifications.filter(n => n.user_id ? !n.is_read : (!lastSeen || new Date(n.created_at) > lastSeen)).length;
    updateNotifBadge();
  } catch (e) { console.error('loadNotifications', e); } 
}
export function updateNotifBadge() {
  const badge = document.getElementById('notifBadge');
  if (!badge) return;
  if (notifUnreadCount > 0) { badge.textContent = notifUnreadCount > 9 ? '9+' : notifUnreadCount; badge.style.display = 'flex'; }
  else badge.style.display = 'none';
}
export function renderNotificationsPage() {
  const list = document.getElementById('notifPageList');
  if (!list) return;
  if (!notifications.length) { list.innerHTML = '<div class="empty-state"><div class="icon">🔔</div><p>No notifications yet.</p></div>'; return; }
  list.innerHTML = notifications.map(n => {
    const isUnread = n.user_id ? !n.is_read : true;
    const timeStr = new Date(n.created_at).toLocaleDateString('en-IN', {day:'numeric', month:'short', year:'numeric'});
    return `<div class="notif-item ${isUnread?'unread':''}" style="border:1px solid var(--border);border-radius:10px;margin-bottom:10px;" onclick='handleNotifClick(${n.id}, ${JSON.stringify(n.link_type)}, ${JSON.stringify(n.link_id)})'>
      <h5>${escHtml(n.title)}</h5>
      <p>${escHtml(n.message)}</p>
      <div class="notif-time">${timeStr}</div>
    </div>`;
  }).join('');
}
export async function markNotificationsRead() {
  if (!store.currentUser || notifUnreadCount === 0) return;
  const now = new Date().toISOString();
  await sb.from('notifications').update({ is_read: true }).eq('user_id', store.currentUser.id).eq('is_read', false);
  await dbUpdate('profiles', store.currentUser.id, { last_notifications_seen_at: now });
  store.currentUser.lastNotificationsSeenAt = now;
  notifications.forEach(n => { if (n.user_id) n.is_read = true; });
  notifUnreadCount = 0;
  updateNotifBadge();
}
export function handleNotifClick(id, linkType, linkId) {
  if (linkType === 'product' && linkId) openProductPage(parseInt(linkId));
  else if (linkType === 'faq') showPage('faq');
  else if (linkType === 'order') showPage('user');
}
export async function clearAllNotifications() {
  if (!store.currentUser || !notifications.length) return;
  if (!confirm('Clear all notifications? This cannot be undone.')) return;
  const personalIds = notifications.filter(n => n.user_id).map(n => n.id);
  const broadcastIds = notifications.filter(n => !n.user_id).map(n => n.id);
  try {
    if (personalIds.length) await sb.from('notifications').delete().in('id', personalIds);
    if (broadcastIds.length) {
      const rows = broadcastIds.map(id => ({ user_id: store.currentUser.id, notification_id: id }));
      await sb.from('notification_dismissals').upsert(rows);
    }
    notifications = [];
    notifUnreadCount = 0;
    updateNotifBadge();
    renderNotificationsPage();
    showToast('Notifications cleared');
  } catch (e) { showToast('Failed to clear notifications', 'error'); }
}
export async function notifyBroadcast(type, title, message, linkType, linkId) {
  try { await dbInsert('notifications', { user_id: null, type, title, message, link_type: linkType, link_id: linkId ? String(linkId) : null }); }
  catch (e) { console.error('notifyBroadcast', e); }
}
export async function notifyUserByEmail(email, type, title, message, linkType, linkId) {
  if (!email) return;
  try {
    const { data } = await sb.from('profiles').select('id').eq('email', email).limit(1);
    const uid = data && data[0] ? data[0].id : null;
    if (!uid) return;
    await dbInsert('notifications', { user_id: uid, type, title, message, link_type: linkType, link_id: linkId ? String(linkId) : null });
  } catch (e) { console.error('notifyUserByEmail', e); }
}
// ══════════ AUTH ══════════
export function switchAuth(tab){document.getElementById('tabLogin').classList.toggle('active',tab==='login');document.getElementById('tabRegister').classList.toggle('active',tab==='register');document.getElementById('loginForm').style.display=tab==='login'?'block':'none';document.getElementById('registerForm').style.display=tab==='register'?'block':'none';if(tab==='login'){document.querySelectorAll('#loginForm .otp-step').forEach(s=>s.classList.remove('active'));document.getElementById('loginStep1').classList.add('active');}if(tab==='register'){document.getElementById('regStep1').classList.add('active');document.getElementById('regStep2').classList.remove('active');clearOtpTimer();
const otpSingleEl=document.getElementById('otpSingle');if(otpSingleEl)otpSingleEl.value='';customGeneratedOTP='';otpRegData={};}}
export function toggleEye(inputId,btnId){const inp=document.getElementById(inputId);const btn=document.getElementById(btnId);if(!inp)return;inp.type=inp.type==='password'?'text':'password';btn.textContent=inp.type==='password'?'👁':'🙈';}
export function showLoginStep1(){document.querySelectorAll('#loginForm .otp-step').forEach(s=>s.classList.remove('active'));document.getElementById('loginStep1').classList.add('active');}
export function showForgotStep1(){document.querySelectorAll('#loginForm .otp-step').forEach(s=>s.classList.remove('active'));document.getElementById('forgotStep1').classList.add('active');document.getElementById('forgotPhone').value='';}
export async function sendForgotOTP(){const phoneDigits=document.getElementById('forgotPhone').value.trim().replace(/\D/g,'');if(!phoneDigits||phoneDigits.length!==10){showToast('Please enter a valid 10-digit phone number','error');return;}const fullPhone='+91'+phoneDigits;forgotUserPhone=fullPhone;try{const res=await fetch(`${SUPABASE_URL}/functions/v1/send-phone-otp`,{method:'POST',headers:{'Content-Type':'application/json','Authorization':`Bearer ${SUPABASE_ANON_KEY}`},body:JSON.stringify({phone:fullPhone,purpose:'password_reset'})});const result=await res.json();if(!res.ok){showToast(result.error||'Failed to send WhatsApp OTP.','error');return;}document.getElementById('forgotOtpSentTo').textContent=fullPhone;document.querySelectorAll('#loginForm .otp-step').forEach(s=>s.classList.remove('active'));document.getElementById('forgotStep2').classList.add('active');document.getElementById('fotpSingle').value='';showOtpSentModal(fullPhone,'fotpSingle');}catch(e){showToast('Failed to send WhatsApp OTP.','error');}
}
export async function verifyForgotOTP(){const token=document.getElementById('fotpSingle').value.trim();if(token.length<6){showToast('Enter complete 6-digit OTP','error');return;}try{const res=await fetch(`${SUPABASE_URL}/functions/v1/verify-phone-otp`,{method:'POST',headers:{'Content-Type':'application/json','Authorization':`Bearer ${SUPABASE_ANON_KEY}`},body:JSON.stringify({phone:forgotUserPhone,purpose:'password_reset',otp:token})});const result=await res.json();if(!res.ok){showToast(result.error||'Incorrect OTP.','error');return;}if(!result.resetToken){showToast('Could not start password reset. Please try again.','error');return;}forgotResetToken=result.resetToken;}catch(e){showToast('OTP verification failed.','error');return;}document.querySelectorAll('#loginForm .otp-step').forEach(s=>s.classList.remove('active'));document.getElementById('forgotStep3').classList.add('active');showToast('OTP verified! Set your new password.');}
export async function doResetPassword(){const newPass=document.getElementById('newPass').value;const confirmPass=document.getElementById('confirmPass').value;if(!newPass||newPass.length<6){showToast('Password must be at least 6 characters','error');return;}if(!forgotResetToken){showToast('Session expired.','error');showForgotStep1();return;}if(newPass!==confirmPass){showToast('Passwords do not match','error');return;}try{const res=await fetch(`${SUPABASE_URL}/functions/v1/swift-api`,{method:'POST',headers:{'Content-Type':'application/json','Authorization':`Bearer ${SUPABASE_ANON_KEY}`},body:JSON.stringify({resetToken:forgotResetToken,newPassword:newPass})});const result=await res.json();if(!res.ok)throw new Error(result.error);showToast('✅ Password updated! Please login.');forgotOTP='';forgotResetToken='';showLoginStep1();}catch(e){showToast('Failed: '+e.message,'error');}}
export async function doLogin(){const phoneDigits=document.getElementById('loginIdentifier').value.trim().replace(/\D/g,'');const pass=document.getElementById('loginPass').value;if(!phoneDigits||phoneDigits.length!==10||!pass){showToast('Please enter a valid 10-digit phone number and password','error');return;}const fullPhone='+91'+phoneDigits;const {data:loginEmail,error:lookupError}=await sb.rpc('get_login_email_by_phone',{p_phone:fullPhone});if(lookupError||!loginEmail){showToast('No account found with this phone number','error');return;}const {data,error}=await sb.auth.signInWithPassword({email:loginEmail,password:pass});if(error){showToast('Login failed: '+error.message,'error');return;}await onLoginSuccess(data.user);}
export async function onLoginSuccess(authUser, redirect = true){const email=authUser.email||'';const profiles=await dbGet('profiles',{id:authUser.id});const profile=profiles[0]||{};store.isAdmin=profile.role==='admin';
store.currentUser={
  id:authUser.id,
  name:[profile.first_name,profile.last_name].filter(Boolean).join(' ')||email.split('@')[0],
  email:profile.email||email,
  phone:profile.phone||'',
  address: profile.address || '',
  address_line1: profile.address_line1 || '',
  address_line2: profile.address_line2 || '',
  city: profile.city || '',
  state: profile.state || '',
  pincode: profile.pincode || '',
  lastNotificationsSeenAt: profile.last_notifications_seen_at || null
};
updateNavForUser();loadNotifications();if(redirect){showToast(store.isAdmin?'Welcome, Admin! 🛡️':'Welcome back, '+store.currentUser.name+'!');showPage(store.isAdmin?'admin':'home');}}
export function updateNavForUser(){const mBtn=document.getElementById('mobileAccountLink');const bellWrap=document.getElementById('notifBellWrap');if(bellWrap)bellWrap.style.display=store.currentUser?'block':'none';if(store.isAdmin){if(mBtn)mBtn.onclick=()=>{showPage('admin');closeMobileMenu();};}else if(store.currentUser){if(mBtn)mBtn.onclick=()=>{showPage('user');closeMobileMenu();};}}
export async function doLogout(){await sb.auth.signOut();store.currentUser=null;store.isAdmin=false;store.cart=[];notifications=[];notifUnreadCount=0;updateNotifBadge();updateCartCount();const mBtn=document.getElementById('mobileAccountLink');if(mBtn)mBtn.onclick=()=>{showPage('auth');closeMobileMenu();};const bellWrap=document.getElementById('notifBellWrap');if(bellWrap)bellWrap.style.display='none';showPage('home');showToast('Logged out successfully');}
export async function sendOTP(){const fn=document.getElementById('regFN').value.trim();
const ln=document.getElementById('regLN').value.trim();const email=document.getElementById('regEmail').value.trim();const ph=document.getElementById('regPhone').value.trim().replace(/\D/g,'');const pass=document.getElementById('regPass').value;const cc=document.getElementById('regCountryCode').value;if(!fn){showToast('Please enter your first name');return;}if(email && !email.includes('@')){showToast('Please enter a valid email or leave it blank','error');return;}if(!ph||ph.length!==10){showToast('Please enter a valid 10-digit WhatsApp number','error');return;}
if(!pass||pass.length<6){showToast('Password must be at least 6 characters');return;}const passConfirm=document.getElementById('regPassConfirm').value;if(pass!==passConfirm){showToast('Passwords do not match — please re-enter','error');return;}const fullPhone=cc+ph;
const btn=document.getElementById('sendOtpBtn');btn.textContent='Checking…';btn.disabled=true;try{if(email){const {data:emailCheck}=await sb.from('profiles').select('id').eq('email',email).limit(1);if(emailCheck&&emailCheck.length>0){showToast('This email is already registered.','error');btn.textContent='Send OTP →';btn.disabled=false;return;}}
  otpRegData={fn,ln,email,phone:fullPhone,pass};btn.textContent='Sending OTP…';const res=await fetch(`${SUPABASE_URL}/functions/v1/send-phone-otp`,{method:'POST',headers:{'Content-Type':'application/json','Authorization':`Bearer ${SUPABASE_ANON_KEY}`},body:JSON.stringify({phone:fullPhone,purpose:'registration'})});const result=await res.json();if(!res.ok){showToast(result.error||'Failed to send OTP.','error');btn.textContent='Send OTP →';btn.disabled=false;return;}document.getElementById('regStep1').classList.remove('active');document.getElementById('regStep2').classList.add('active');document.getElementById('otpSentTo').textContent=fullPhone;startOtpTimer();showOtpSentModal(fullPhone,'otpSingle');}catch(err){
console.error('sendOTP error:',err);showToast('Failed to send OTP.','error');}finally{btn.textContent='Send OTP →';btn.disabled=false;}}
// Popup confirming the OTP went to the customer's WhatsApp; OK focuses the OTP box.
let otpFocusId = '';
export function showOtpSentModal(phone, focusId){otpFocusId=focusId;document.getElementById('otpSentModalPhone').textContent=phone.replace(/^(\+91)(\d{5})(\d{5})$/,'$1 $2 $3');document.getElementById('otpSentModal').classList.add('open');}
export function closeOtpSentModal(){document.getElementById('otpSentModal').classList.remove('open');document.getElementById(otpFocusId)?.focus();}
export function getOTPValue(){return document.getElementById('otpSingle').value.trim();}
export async function verifyOTPAndRegister(){const token=getOTPValue();if(token.length<6){showToast('Please enter the complete 6-digit OTP');return;}try{const vRes=await fetch(`${SUPABASE_URL}/functions/v1/verify-phone-otp`,{method:'POST',headers:{'Content-Type':'application/json','Authorization':`Bearer ${SUPABASE_ANON_KEY}`},body:JSON.stringify({phone:otpRegData.phone,purpose:'registration',otp:token})});const vResult=await vRes.json();if(!vRes.ok){showToast(vResult.error||'Invalid OTP.','error');return;}}catch(e){showToast('OTP verification failed.','error');return;}const authEmail=(otpRegData.email&&otpRegData.email.trim())?otpRegData.email.trim():(otpRegData.phone.replace(/\D/g,'')+'@no-email.gsroils.internal');try{const {data:signUpData,error:signUpError}=await sb.auth.signUp({email:authEmail,password:otpRegData.pass,options:{data:{first_name:otpRegData.fn,last_name:otpRegData.ln}}});if(signUpError){if(signUpError.message.includes('already registered')||signUpError.message.includes('rate limit')){showToast('Account already exists.','error');switchAuth('login');return;}showToast('Account creation failed: '+signUpError.message,'error');return;}let userId=signUpData.user?.id;let session=signUpData.session;if(!session){const {data:signInData,error:signInError}=await sb.auth.signInWithPassword({email:authEmail,password:otpRegData.pass});if(signInError){showToast('Auto-login failed: '+signInError.message,'error');return;}session=signInData.session;userId=signInData.user?.id;}if(!userId){showToast('Could not get user ID.','error');return;} 
const profile={id:userId,first_name:otpRegData.fn,last_name:otpRegData.ln,email:(otpRegData.email&&otpRegData.email.trim())?otpRegData.email.trim():null,phone:otpRegData.phone,role:'user'};
const {error:profileError}=await sb.from('profiles').upsert(profile,{onConflict:'id'});if(profileError){showToast('Profile save failed: '+profileError.message,'error');return;}const newUser={...profile,name:[otpRegData.fn,otpRegData.ln].filter(Boolean).join(' '),joined:new Date().toLocaleDateString('en-IN')};store.users.push(newUser);
store.currentUser={...newUser,id:userId};store.isAdmin=false;clearOtpTimer();updateNavForUser();showToast('Welcome, '+otpRegData.fn+'! 🎉');showPage('home');
}catch(e){console.error('Registration error:',e);showToast('Unexpected error.','error');}}
export async function resendRegOTP(){if(otpCountdown>0)return;if(!otpRegData.phone)return;try{const res=await fetch(`${SUPABASE_URL}/functions/v1/send-phone-otp`,{method:'POST',headers:{'Content-Type':'application/json','Authorization':`Bearer ${SUPABASE_ANON_KEY}`},body:JSON.stringify({phone:otpRegData.phone,purpose:'registration'})});const result=await res.json();if(!res.ok){showToast(result.error||'Failed to resend OTP','error');return;}showToast('WhatsApp OTP resent!');startOtpTimer();}catch(e){showToast('Failed to resend OTP','error');}}
export function startOtpTimer(){otpCountdown=60;clearInterval(otpTimer);const timerEl=document.getElementById('otpTimer');const resendLink=document.getElementById('resendLink');if(resendLink)resendLink.style.pointerEvents='none';otpTimer=setInterval(()=>{otpCountdown--;if(timerEl)timerEl.textContent=otpCountdown;if(otpCountdown<=0){clearInterval(otpTimer);if(timerEl)timerEl.textContent='';const rl=document.getElementById('resendLink');if(rl){rl.innerHTML='Resend OTP';rl.style.pointerEvents='auto';}}},1000);}
export function clearOtpTimer(){clearInterval(otpTimer);}
export function backToRegStep1(){document.getElementById('regStep2').classList.remove('active');document.getElementById('regStep1').classList.add('active');clearOtpTimer();const el=document.getElementById('otpSingle');if(el)el.value='';}

// --- expose to window: referenced by inline HTML on*="" attributes (see migration notes) ---

window.backToRegStep1 = backToRegStep1;

window.clearAllNotifications = clearAllNotifications;

window.doLogin = doLogin;

window.doLogout = doLogout;

window.doResetPassword = doResetPassword;

window.handleNotifClick = handleNotifClick;

window.resendRegOTP = resendRegOTP;

window.sendForgotOTP = sendForgotOTP;

window.sendOTP = sendOTP;
window.closeOtpSentModal = closeOtpSentModal;

window.showForgotStep1 = showForgotStep1;

window.showLoginStep1 = showLoginStep1;

window.switchAuth = switchAuth;

window.toggleEye = toggleEye;

window.verifyForgotOTP = verifyForgotOTP;

window.verifyOTPAndRegister = verifyOTPAndRegister;
