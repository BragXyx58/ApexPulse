import type { Checkout, Plan } from '../types/api'

export const PREMIUM_PRICE = '$2.99'

const symbols: Record<string, string> = { USD: '$', EUR: '€', UAH: '₴' }

export function formatMoney(cents: number, currency: string) {
  return `${symbols[currency] ?? `${currency} `}${(cents / 100).toFixed(2)}`
}

export function planPrice(plan: Plan | undefined) {
  return plan ? formatMoney(plan.price_cents, plan.currency) : PREMIUM_PRICE
}

export function openCheckout({ checkout }: Checkout) {
  const form = document.createElement('form')
  form.method = 'POST'
  form.action = checkout.url
  form.acceptCharset = 'utf-8'
  for (const [name, value] of Object.entries({ data: checkout.data, signature: checkout.signature })) {
    const input = document.createElement('input')
    input.type = 'hidden'
    input.name = name
    input.value = value
    form.append(input)
  }
  document.body.append(form)
  form.submit()
}
