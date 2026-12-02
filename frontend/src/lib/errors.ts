import type { ApiError } from '../types/api'

export function fieldError(error: ApiError | null, ...names: string[]) {
  for (const name of names) {
    const messages = error?.fields?.[name]
    if (messages?.length) {
      return messages[0]
    }
  }
  return undefined
}

export function mismatchError(field: string): ApiError {
  return { detail: 'Invalid input.', code: 'invalid', fields: { [field]: ['Passwords do not match.'] } }
}

export function formError(error: ApiError | null) {
  if (!error) {
    return undefined
  }
  if (error.code === 'no_active_account') {
    return 'Wrong email or password.'
  }
  if (error.code === 'invalid') {
    return fieldError(error, 'non_field_errors')
  }
  return error.detail
}
