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
  window.location.assign(checkout.url)
}
