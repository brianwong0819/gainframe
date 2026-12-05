import {
  CognitoIdentityProviderClient,
  ListUsersInGroupCommand,
} from '@aws-sdk/client-cognito-identity-provider'
import { AI_GROUP } from '@gainframe/shared'

import { userPoolIdOf } from '../account/identity.ts'

/** The `sub` of every member of the `ai` group: the user IDs that may use AI. */
export type ListAiMembers = () => Promise<ReadonlySet<string>>

// A scheduled job has no access token to read `cognito:groups` from, so it
// asks the user pool for the group's members (ListUsersInGroup, at most 60 a
// page). The API's role may call it on its own environment's pool only
// (infra/modules/auth).
export function cognitoAiMembers(issuer: string): ListAiMembers {
  const client = new CognitoIdentityProviderClient({})
  const userPoolId = userPoolIdOf(issuer)
  return async () => {
    const members = new Set<string>()
    let nextToken: string | undefined
    do {
      const page = await client.send(
        new ListUsersInGroupCommand({
          UserPoolId: userPoolId,
          GroupName: AI_GROUP,
          Limit: 60,
          NextToken: nextToken,
        }),
      )
      for (const user of page.Users ?? []) {
        const sub = user.Attributes?.find(({ Name }) => Name === 'sub')?.Value
        if (sub !== undefined) members.add(sub)
      }
      nextToken = page.NextToken
    } while (nextToken !== undefined)
    return members
  }
}
