import { test, expect, type Page, type Locator } from '@playwright/test'
import { randomUUID } from 'node:crypto'
const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true })
const link = (scope: Page | Locator, name: string) => scope.getByRole('link', { name, exact: true })
const dialog = (p: Page) => p.getByRole('dialog')
const card = (p: Page, name: string) => p.getByRole('article').filter({ has: button(p, name) })
const petName = 'Боня'
const secret = randomUUID()
async function sign(p: Page, login: string, password: string, register = false) {
  const form = dialog(p)
  if (register) await button(form, 'Создать аккаунт').click()
  await form.getByLabel('Логин', { exact: true }).fill(login)
  await form.getByLabel('Пароль', { exact: true }).fill(password)
  if (register) await form.getByLabel('Повтори пароль').fill(password)
  await button(form, register ? 'Зарегистрироваться' : 'Войти').click()
  await expect(button(p, 'Личный кабинет')).toBeAttached()
}
async function createPet(p: Page, name: string) {
  const form = dialog(p)
  await form.getByLabel('Имя', { exact: true }).fill(name)
  await form.getByLabel('Приют', { exact: true }).fill('Друг')
  await form.getByLabel('Возраст', { exact: true }).fill('2')
  await form.getByLabel('Описание и цель сбора').fill('Корм на месяц')
  await form.getByLabel('Цель, BYN').fill('50')
}
async function fits(p: Page) {
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  ).toBe(0)
  expect(
    await p
      .locator('header .head, article, dialog[open], .types, .bar, .budgets, .totals, .report-row')
      .evaluateAll((items) =>
        items.filter((el) => el.scrollWidth > el.clientWidth + 2).map((el) => el.className),
      ),
  ).toEqual([])
}

test('Desktop, tablet and narrow phones keep the catalog, forms, filters and report on screen', async ({
  page: p,
}) => {
  await p.goto('/')
  await expect(p.getByRole('article')).toHaveCount(6)
  await p.evaluate(() => document.fonts.ready.then(() => true))
  for (const width of [1440, 1171, 1001, 900, 836, 768, 701, 640, 561, 414, 390, 360, 320]) {
    await p.setViewportSize({ width, height: 804 })
    // WebKit applies responsive media queries on the next rendered frame.
    await p.evaluate(
      () =>
        new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
    await fits(p)
  }
  await button(p, 'Подобрать').click()
  await expect(p.getByRole('article')).toHaveCount(2)
  await expect(button(card(p, 'Финик'), 'Внести 5 BYN')).toBeVisible()
  await button(p, 'В избранное · Луна').click()
  await link(p, 'Избранное').click()
  await expect(p.getByRole('article')).toHaveCount(1)
  await p.reload()
  await expect(button(p, 'Луна')).toBeVisible()
  await button(p, 'Открыть меню').click()
  await link(p, 'Отчёт').click()
  await expect(p.getByText('471 BYN', { exact: true })).toBeVisible()
  await expect(button(p, 'Записать расход')).toHaveCount(0)
  await fits(p)
  await button(p, 'Добавить питомца').click()
  await button(dialog(p), 'Создать аккаунт').click()
  await fits(p)
  await p.keyboard.press('Escape')
  await expect(dialog(p)).toHaveCount(0)
})

test('Publication approval, owner restriction, interest, two donations, expense and logout', async ({
  page: owner,
  browser,
  baseURL,
}) => {
  const admin = await browser.newPage({ baseURL, viewport: { width: 1024, height: 768 } })
  const donor = await browser.newPage({ baseURL, viewport: { width: 375, height: 812 } })
  const errors: string[] = []
  for (const page of [owner, admin, donor]) page.on('pageerror', (e) => errors.push(e.message))
  try {
    await owner.setViewportSize({ width: 360, height: 740 })
    await owner.goto('/')
    await button(owner, 'Добавить питомца').click()
    await sign(owner, 'volunteer', secret, true)
    await createPet(owner, petName)
    await fits(owner)
    await button(dialog(owner), 'Отправить на проверку').click()
    await expect(owner.getByText('На проверке', { exact: true })).toBeVisible()
    await fits(owner)
    await admin.goto('/')
    await expect(button(admin, petName)).toHaveCount(0)
    await button(admin, 'Войти').click()
    await sign(admin, 'admin', process.env.PMP_E2E_PASS!)
    await button(admin, 'Личный кабинет').click()
    await expect(admin.getByText('Боня', { exact: true })).toBeVisible()
    await button(admin, 'Опубликовать').click()
    await expect(admin.getByText('Все заявки проверены')).toBeVisible()
    await owner.reload()
    await expect(owner.getByText('Опубликовано', { exact: true })).toBeVisible()
    await owner.goto('/#pets')
    await expect(button(card(owner, petName), 'Твоя публикация')).toBeVisible()
    await expect(button(card(owner, petName), 'Помочь')).toHaveCount(0)
    await button(owner, 'Подобрать').click()
    await expect(button(owner, petName)).toHaveCount(0)
    await donor.goto('/')
    await button(donor, petName).click()
    await button(dialog(donor), 'Забрать в семью').click()
    await expect(button(donor, 'Интерес отмечен')).toBeDisabled()
    await button(dialog(donor), 'Помочь').click()
    await sign(donor, 'supporter', secret, true)
    await dialog(donor).getByLabel('Сумма, BYN').fill('40')
    await dialog(donor).getByLabel('Твоё имя').fill('Саша')
    await button(dialog(donor), 'Помочь на 40 BYN').click()
    await link(dialog(donor), 'К питомцам').click()
    await button(donor, 'Подобрать').click()
    await button(card(donor, petName), 'Внести 10 BYN').click()
    await dialog(donor).getByLabel('Помочь анонимно').check()
    await button(dialog(donor), 'Помочь на 10 BYN').click()
    await expect(dialog(donor).getByText('Сбор закрыт!')).toBeVisible()
    await link(dialog(donor), 'Открыть отчёт').click()
    await expect(donor.getByText('521 BYN')).toBeVisible()
    await expect(button(donor, 'Записать расход')).toHaveCount(0)
    await link(admin, 'Отчёт и расходы').click()
    await button(admin, 'Записать расход').click()
    await expect(dialog(admin).getByLabel('Питомец')).toContainText(petName)
    await dialog(admin).getByLabel('Назначение').fill('Корм для Бони')
    await dialog(admin).getByLabel('Сумма, BYN').fill('5')
    await button(dialog(admin), 'Записать расход').click()
    await expect(admin.getByText('401 BYN', { exact: true })).toBeVisible()
    await donor.reload()
    await expect(donor.getByText('401 BYN', { exact: true })).toBeVisible()
    await button(donor, 'Расходы').click()
    await expect(donor.getByText('Корм для Бони', { exact: true })).toBeVisible()
    await button(donor, 'Личный кабинет').click()
    await button(donor, 'Выйти').click()
    await expect(button(donor, 'Войти')).toBeVisible()
    await donor.reload()
    await expect(button(donor, 'Войти')).toBeVisible()
    expect(errors).toEqual([])
  } finally {
    await admin.close()
    await donor.close()
  }
})
