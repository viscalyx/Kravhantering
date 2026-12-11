import type { AiRunCost } from './run-contracts'

const MAX_AMOUNT_LENGTH = 80
const PLAIN_DECIMAL = /^(?:0|[1-9]\d*)(?:\.\d+)?$/u
const currencies = new Set(Intl.supportedValuesOf('currency'))

export function formatAiRunCostAmount(value: unknown): string | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0)
    return undefined

  const amount = String(value)
  const [coefficient, exponent] = amount.split('e')
  if (exponent === undefined) return amount

  // Expand the shortest decimal that round-trips to the provider number.
  // A finite number's exponent bounds how much padding this can add.
  const digits = coefficient.replace('.', '')
  const position = Number(exponent) + 1
  const decimal =
    position <= 0
      ? `0.${'0'.repeat(-position)}${digits}`
      : digits.padEnd(position, '0')
  return decimal.length <= MAX_AMOUNT_LENGTH ? decimal : amount
}

export function readAiRunCost(
  cost: AiRunCost | undefined,
): (AiRunCost & { numericAmount: number }) | undefined {
  if (
    typeof cost?.amount !== 'string' ||
    cost.amount.length > MAX_AMOUNT_LENGTH ||
    !currencies.has(cost.currency)
  ) {
    return undefined
  }

  const { amount, currency } = cost
  const numericAmount = Number(amount)
  if (!Number.isFinite(numericAmount) || numericAmount < 0) return undefined

  if (PLAIN_DECIMAL.test(amount)) return { amount, currency, numericAmount }
  if (amount !== String(numericAmount)) return undefined
  const normalized = formatAiRunCostAmount(numericAmount)
  return normalized === undefined
    ? undefined
    : { amount: normalized, currency, numericAmount }
}
