const RSA_BACKEND_URL = process.env.RSA_BACKEND_URL

export async function makeRestSourceUser(
  accessToken: string,
  userId: string,
  projectId: string,
  sourceType: string,
  startDate?: Date,
  endDate?: Date
): Promise<string | null> {
  try {
    if (RSA_BACKEND_URL == undefined) { return null }
    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${accessToken}`
    }
    const body = JSON.stringify({
      userId: userId,
      projectId: projectId,
      sourceType: sourceType,
      startDate: startDate ?? new Date(2016, 6).toISOString(),
      endDate: endDate ?? new Date(2029, 0).toISOString()
    })
    const response = await fetch(`${RSA_BACKEND_URL}/users`, {
      method: "POST",
      headers: headers,
      body: body
    })
    if (!response.ok) {
      if (response.status === 409) {
        const data = await response.json()
        return data.user.id
      } else {
        const data = await response.text()
        throw new Error(
          `Failed to create user: ${data || response.statusText}`,
        )
      }
    }
    const userDto = await response.json()
    return userDto.id
  } catch (error) {
    console.error(error)
    return null
  }
}

/**
 * A one-time registration for the rest-sources user: rest-sources-authorizer's response, with
 * its token, secret and the provider's sign-in URL (see ./authLink). Null if it can't be made.
 */
export async function getRestSourceRegistration(accessToken: string, rsaUserId: string): Promise<unknown | null> {
  try {
    const response = await fetch(`${RSA_BACKEND_URL}/registrations`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ userId: rsaUserId, persistent: false }),
    })
    if (!response.ok) {
      throw new Error(`Failed to create a registration at ${RSA_BACKEND_URL}/registrations: ${response.status}`)
    }
    return await response.json()
  } catch (error) {
    console.error(error)
    return null
  }
}
