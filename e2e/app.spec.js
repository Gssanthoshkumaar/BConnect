/**
 * B Connect — blood donation coordination for India.
 * Author: mukikabi2003b · flashbytes.dev
 */
import { expect, test } from '@playwright/test'
import { PASSWORD, TOTP_CODE, createBackend, logIn, useFakeSupabase } from './fakeSupabase.js'

const inTwoDays = () => {
  const d = new Date(Date.now() + 2 * 86400000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

test.describe('signed out', () => {
  test.beforeEach(async ({ page }) => {
    await useFakeSupabase(page, createBackend())
  })

  test('home page shows the search and emergency numbers', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Find blood donors')
    await expect(page.getByRole('link', { name: /Emergency 112/ })).toHaveAttribute('href', 'tel:112')
    await expect(page).toHaveTitle(/B Connect/)
  })

  test('a signed-in page sends you to log in first', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Where Every Drop')
  })

  test('registration explains what is missing', async ({ page }) => {
    await page.goto('/register')
    await page.getByRole('button', { name: 'Next' }).click()
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(page.getByLabel('Full name')).toHaveAttribute('aria-invalid', 'true')
  })

  // Regression: a failed Google sign-in came back to the site with no message.
  test('a failed Google sign-in lands on the login page with a message', async ({ page }) => {
    await page.goto('/?error=server_error&error_code=unexpected_failure&error_description=Unable+to+exchange+external+code')
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('alert')).toContainText('Sign-in did not finish')
  })

  test('forgot password never reveals whether an account exists', async ({ page }) => {
    await page.goto('/forgot-password')
    await page.getByLabel('Email address').fill('someone@example.com')
    await page.getByRole('button', { name: 'Send reset link' }).click()
    await expect(page.getByRole('status')).toContainText('If an account exists for this email')
  })

  test('the Tamil switch translates the site and is remembered', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: /change language/ }).first().click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'ta')
    await expect(page.getByRole('heading', { level: 1 })).not.toContainText('Find blood donors')
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('lang', 'ta')
    // The footer, header city picker and sign-in pages stay in English.
    await expect(page.locator('footer')).toContainText('Not an emergency service')
    await page.goto('/login')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Where Every Drop')
    await expect(page.getByRole('button', { name: 'Log in', exact: true })).toBeVisible()
    await page.goto('/')
    await page.getByRole('button', { name: /change language/ }).first().click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Find blood donors')
  })

  test('the log-in card fits the screen without scrolling', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByRole('button', { name: 'Log in', exact: true })).toBeVisible()
    const overflow = await page.evaluate(() => document.scrollingElement.scrollHeight - window.innerHeight)
    expect(overflow).toBeLessThanOrEqual(1)
  })
})

test.describe('signed in', () => {
  test('wrong password, then the right one, opens the dashboard', async ({ page }) => {
    await useFakeSupabase(page, createBackend())
    await logIn(page, { password: 'wrong-password' })
    await expect(page.getByRole('alert')).toContainText('Incorrect email or password')
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
    await page.getByRole('button', { name: 'Log in', exact: true }).click()
    await expect(page).toHaveURL(/\/dashboard$/)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Hello, Asha')
  })

  test('an account with two-step verification needs the code', async ({ page }) => {
    const backend = createBackend({ withTwoStep: true })
    await useFakeSupabase(page, backend)
    await logIn(page)
    await expect(page.getByRole('heading', { name: 'Enter Your Code' })).toBeVisible()
    // Nothing of the account loads before the code is right.
    expect(backend.calls.some((call) => call.path === '/rest/v1/blood_requests')).toBe(false)
    await page.getByLabel('6-digit code').fill('000000')
    await page.getByRole('button', { name: 'Verify and continue' }).click()
    await expect(page.getByRole('alert')).toContainText('did not work')
    await page.getByLabel('6-digit code').fill(TOTP_CODE)
    await page.getByRole('button', { name: 'Verify and continue' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Hello, Asha')
  })

  test('a member asks a donor directly from Find blood', async ({ page }) => {
    const backend = createBackend()
    await useFakeSupabase(page, backend)
    await logIn(page)
    await expect(page).toHaveURL(/\/dashboard$/)
    await page.goto('/find-blood')
    await page.getByRole('button', { name: 'Request Donor 7f3a' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await dialog.locator('select[name="blood_group"]').selectOption('O+')
    await dialog.locator('select[name="city"]').selectOption('Chennai')
    await dialog.locator('select[name="hospital_name"]').selectOption({ label: 'Other / type manually' })
    await dialog.locator('input[name="custom_hospital_name"]').fill('Govt Blood Bank')
    await dialog.locator('input[name="required_date"]').fill(inTwoDays())
    await dialog.getByRole('button', { name: 'Send request' }).click()
    await expect(dialog.getByText(/Request sent to/)).toBeVisible()
    const rpc = backend.calls.find((call) => call.path === '/rest/v1/rpc/send_donation_request')
    expect(rpc.body).toMatchObject({ p_donor_id: 'd1', p_blood_group: 'O+', p_city: 'Chennai', p_hospital_name: 'Govt Blood Bank' })
    expect(backend.calls.some((call) => call.path === '/rest/v1/rpc/create_pilot_request')).toBe(false)
  })

  test('a donor accepts, sees the contact details and chats', async ({ page }) => {
    const backend = createBackend({ incomingRequest: true })
    await useFakeSupabase(page, backend)
    await logIn(page)
    await expect(page).toHaveURL(/\/dashboard$/)
    await page.goto('/notifications')
    await page.getByRole('link', { name: /Ravi/ }).first().click()
    await expect(page).toHaveURL(/\/messages\/u-ravi$/)
    await page.getByRole('button', { name: 'Accept' }).click()
    await expect(page.getByRole('link', { name: /Call/ })).toHaveAttribute('href', 'tel:+919800000002')
    const box = page.getByLabel('Message', { exact: true })
    await box.fill('I can come at 10 tomorrow')
    await box.press('Enter')
    await expect(page.getByText('I can come at 10 tomorrow')).toBeVisible()
    expect(backend.calls.find((call) => call.path === '/rest/v1/rpc/respond_to_donation_request').body).toEqual({ p_request_id: 'dr-in-1', p_accept: true })
    expect(backend.calls.find((call) => call.path === '/rest/v1/rpc/send_donation_message').body).toMatchObject({ p_request_id: 'dr-in-1' })
  })

  // Regression: a Google sign-up could use every page without a blood group,
  // phone, age check or accepted terms.
  test('a Google account completes its profile before anything else', async ({ page }) => {
    const backend = createBackend({ googleAccount: true })
    await useFakeSupabase(page, backend)
    await logIn(page)
    await expect(page).toHaveURL(/\/complete-profile$/)
    await page.goto('/find-blood')
    await expect(page).toHaveURL(/\/complete-profile$/)
    // Home redirects too; the privacy notice the form links to stays readable.
    await page.goto('/')
    await expect(page).toHaveURL(/\/complete-profile$/)
    await page.goto('/privacy')
    await expect(page).toHaveURL(/\/privacy$/)
    await page.goto('/find-blood')
    await expect(page).toHaveURL(/\/complete-profile$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Complete your profile')
    const overflow = await page.evaluate(() => document.scrollingElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(1)

    await page.getByLabel('Phone number').fill('+91 98000 00001')
    await page.getByLabel('Date of birth').fill('1995-04-12')
    await page.getByLabel('Blood group', { exact: true }).selectOption('B+')
    await page.getByLabel('State', { exact: true }).selectOption('Tamil Nadu')
    await page.getByLabel('City', { exact: true }).selectOption('Madurai')
    await page.getByRole('checkbox', { name: /pilot terms/ }).check()
    await page.getByRole('button', { name: 'Save and continue' }).click()

    await expect(page).toHaveURL(/\/find-blood$/)
    const saved = backend.calls.find((c) => c.method === 'PATCH' && c.path === '/rest/v1/profiles')
    expect(saved.body).toMatchObject({ phone_number: '+919800000001', date_of_birth: '1995-04-12', blood_group: 'B+', city: 'Madurai', availability: 'Unavailable' })
  })

  test('in Tamil, no page is wider than the screen', async ({ page }) => {
    await useFakeSupabase(page, createBackend())
    await logIn(page)
    await expect(page).toHaveURL(/\/dashboard$/)
    // Each page.goto below reloads the app, which reads the saved language.
    await page.evaluate(() => localStorage.setItem('bconnect-language', 'ta'))
    for (const path of ['/', '/dashboard', '/find-blood', '/request-blood', '/notifications', '/messages/general', '/profile', '/settings', '/privacy']) {
      await page.goto(path)
      await expect(page.locator('main h1')).toBeVisible()
      await expect(page.locator('html')).toHaveAttribute('lang', 'ta')
      const overflow = await page.evaluate(() => document.scrollingElement.scrollWidth - window.innerWidth)
      expect(overflow, `${path} is wider than the screen`).toBeLessThanOrEqual(1)
    }
  })

  test('you can download your data and delete your account', async ({ page }) => {
    const backend = createBackend()
    await useFakeSupabase(page, backend)
    await logIn(page)
    await expect(page).toHaveURL(/\/dashboard$/)
    await page.goto('/settings')

    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Download', exact: true }).click()
    expect((await download).suggestedFilename()).toMatch(/^b-connect-my-data-\d{4}-\d{2}-\d{2}\.json$/)

    await page.getByRole('button', { name: 'Delete account' }).click()
    const confirm = page.getByRole('button', { name: 'Delete my account permanently' })
    await expect(confirm).toBeDisabled()
    await page.getByLabel('Type DELETE to confirm').fill('DELETE')
    await confirm.click()
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('status')).toContainText('Your account and its data were deleted')
    expect(backend.deleted).toBe(true)
  })
})
