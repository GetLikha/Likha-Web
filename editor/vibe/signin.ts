/**
 * @fileoverview Sign-in entrypoint (`/signin`) supporting passwordless 8-digit
 * email codes, Google OIDC login/linking, and graceful local-edition fallback.
 */
// Silex Vibe — Copyright (c) 2026 Asensado. AGPL-3.0-only.
import './dashboard.scss'
import './signin.scss'
import './ui/motion.scss'
import { applyTheme } from './ui/theme'
import { applyMotionPreference, installPageTransitions } from './ui/motion'
import { api, platform } from './platform-client'
import { $ } from './shared/dom'
import { renderErrorWithSupport } from './ui/error-banner'
let challenge = ''
let busy = false
const parameters = new URL(location.href).searchParams
const invitation = parameters.get('invite') || ''
const error = parameters.get('error')
history.replaceState(null, '', '/signin')
applyTheme()
applyMotionPreference()
installPageTransitions()
$<HTMLInputElement>('invite').value = invitation.slice(0, 100)
function message(text: string, failed = false) { $('status').textContent = text; $('status').classList.toggle('error', failed) }
async function run(task: () => Promise<void>) {
  if (busy) return
  busy = true
  document.querySelectorAll<HTMLButtonElement>('form button').forEach(button => { button.disabled = true })
  try { await task() } catch (error) { $('status').classList.add('error'); renderErrorWithSupport($('status'), error, { surface: 'signin' }) }
  finally { busy = false; document.querySelectorAll<HTMLButtonElement>('form button').forEach(button => { button.disabled = false }) }
}
function oauthLinks() {
  const invite = $<HTMLInputElement>('invite').value.trim()
  const qs = invite ? `?invite=${encodeURIComponent(invite)}` : ''
  $<HTMLAnchorElement>('google').href = `/api/auth/google/start${qs}`
  $<HTMLAnchorElement>('github').href = `/api/auth/github/start${qs}`
}
$('invite').addEventListener('input', oauthLinks)
$<HTMLFormElement>('email-form').addEventListener('submit', event => {
  event.preventDefault()
  void run(async () => {
    const result = await api<{ challenge: string; message: string }>('/api/auth/email/start', 'POST', { email: $<HTMLInputElement>('email').value.trim(), invite: $<HTMLInputElement>('invite').value.trim() })
    challenge = result.challenge
    $('email-form').hidden = true; $('google').hidden = true; $('github').hidden = true; $('code-form').hidden = false
    message(result.message); $('code').focus()
  })
})
$<HTMLFormElement>('code-form').addEventListener('submit', event => {
  event.preventDefault()
  void run(async () => {
    await api('/api/auth/email/verify', 'POST', { challenge, code: $<HTMLInputElement>('code').value.trim() })
    location.assign('/dashboard')
  })
})
$('restart').addEventListener('click', () => { void run(async () => {
  const settings = await platform()
  challenge = ''; $<HTMLInputElement>('code').value = ''; $('code-form').hidden = true; $('email-form').hidden = false
  $('google').hidden = !settings.googleEnabled
  $('github').hidden = !settings.githubEnabled
  message('Use your email to request another code. A resend cooldown may apply.'); $('email').focus()
}) })
void run(async () => {
  const settings = await platform()
  if (settings.mode === 'local') { $('local-edition').hidden = false; message('Local development edition'); return }
  $('cloud-auth').hidden = false; $('email-form').hidden = !settings.emailEnabled; $('google').hidden = !settings.googleEnabled; $('github').hidden = !settings.githubEnabled
  $('setup-needed').hidden = settings.emailEnabled || settings.googleEnabled || Boolean(settings.githubEnabled)
  $('registration-note').textContent = settings.registrationMode === 'public' ? 'New here? Signing in creates your account if registration capacity is available.' : settings.registrationMode === 'disabled' ? 'Existing accounts can sign in. New registrations are currently closed.' : 'New accounts need a beta invitation. Existing approved accounts can sign in normally.'
  oauthLinks()
  message(error === 'link-email' ? 'This email already has an account. Sign in by email, then link Google or GitHub from Account settings.' : error ? 'OAuth sign-in could not be completed. Please start again.' : 'Sign in to open your private workspace.', !!error)
})
