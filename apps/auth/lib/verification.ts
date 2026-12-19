import { safeRedirectPath, withBasePath } from '@radar/shared/util/links'

/** Where the browser goes once the code is accepted: the same-origin page that asked for verification, else home. */
export function afterVerification(returnTo: string | undefined | null): string {
  return safeRedirectPath(returnTo, withBasePath('/'))
}
