import { test, expect, type Page } from '@playwright/test'

const login = async (page: Page) => {
  await page.goto('http://localhost:5173/login')
  await page.getByRole('textbox', { name: 'email' }).fill('test@example.com')
  await page.getByRole('textbox', { name: 'password' }).fill('Password123@')
  await page.getByTestId('sign-in').click()
}

test('has-launched', async ({ page }) => {
  await page.goto('http://localhost:5173')

  await expect(page).toHaveTitle('Desk Manager')
})

test.describe('application flow', () => {
  test('create-accounts', async ({ page }) => {
    await page.goto('http://localhost:5173/signup')

    await page.getByTestId('name').fill('John Doe')
    await page.getByTestId('email').fill('test@example.com')
    await page.getByTestId('password').fill('Password123@')
    await page.getByTestId('sign-up').click()

    await page.waitForTimeout(2000)

    await page.getByTestId('organization-name').fill('Acme Inc.')
    await page.getByTestId('create-organization').click()

    await page.waitForTimeout(2000)

    await expect(page.getByTestId('smart-desk-management')).toBeVisible()

    await page.getByTestId('user-profile-menu').click()
    await page.getByTestId('sign-out').click()

    await page.waitForTimeout(2000)

    await page.goto('http://localhost:5173/signup')

    await page.getByTestId('name').fill('Jane Doe')
    await page.getByTestId('email').fill('test2@example.com')
    await page.getByTestId('password').fill('Password123@')
    await page.getByTestId('sign-up').click()

    await page.waitForTimeout(2000)

    await expect(page.getByText('Join Your Office')).toBeVisible()
  })

  test('setup-wifi2ble-box', async ({ page }) => {
    await login(page)

    await expect(page.getByTestId('smart-desk-management')).toBeVisible()

    await page.getByTestId('user-profile-menu').click()
    await page.getByTestId('settings').click()

    await page.waitForTimeout(2000)

    await page.getByText('General').click()
    await page.getByTestId('wifi2ble-box-url-input').fill('http://localhost:5001')
    await page.getByText('Update URL').click()

    await page.waitForTimeout(1000)

    await expect(page.getByText('Organization updated successfully')).toBeVisible()
  })

  test('add-org-member', async ({ page }) => {
    await login(page)

    await expect(page.getByTestId('smart-desk-management')).toBeVisible()

    await page.getByTestId('user-profile-menu').click()
    await page.getByTestId('manage-members').click()

    await page.waitForTimeout(2000)

    await page.getByTestId('member-email-input').fill('test2@example.com')
    await page.getByTestId('add-member-button').click()

    await page.waitForTimeout(2000)

    await expect(page.getByText('test2@example.com')).toBeVisible()
  })

  test('add-device', async ({ page }) => {
    await login(page)

    await expect(page.getByTestId('smart-desk-management')).toBeVisible()

    await page.getByTestId('user-profile-menu').click()
    await page.getByTestId('manage-devices').click()

    await page.waitForTimeout(2000)

    await page.getByTestId('device-name-input').fill('Office monitor')
    await page.getByTestId('device-serial-number-input').fill('MNTR-0000-0000-0000')
    await page.getByTestId('register-device-button').click()

    await page.waitForTimeout(2000)

    await expect(page.getByText('MNTR-0000-0000-0000')).toBeVisible()
  })

  test('assign-desk', async ({ page }) => {
    await login(page)

    await expect(page.getByTestId('smart-desk-management')).toBeVisible()

    await page.getByTestId('user-profile-menu').click()
    await page.getByTestId('manage-desks').click()

    await page.waitForTimeout(2000)

    await page.getByTestId('manage-desk-assignments-button').first().click()
    await page.getByTestId('assign-user-search').fill('test@example.com')
    await page.getByTestId('assign-member-button').click()

    await page.waitForTimeout(2000)

    await expect(page.getByText('No users assigned.')).toBeHidden()
  })
})
