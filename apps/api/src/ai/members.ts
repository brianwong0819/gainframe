import {
  AdminListGroupsForUserCommand,
  CognitoIdentityProviderClient,
  ListUsersInGroupCommand,
  UserNotFoundException,
} from '@aws-sdk/client-cognito-identity-provider'
import { AI_GROUP, groupsAllowAi } from '@gainframe/shared'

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

/** Whether the user with this Cognito user name may use AI at this moment. */
export type IsAiMember = (username: string) => Promise<boolean>

// Asked for each AI request rather than read from the access token, whose
// groups are up to an hour old: turning AI off or on works at once (M6-08). The
// pool has one group, so the first page (up to 60 groups) holds the answer. A
// failed call throws, so nobody gets AI by it.
export function cognitoIsAiMember(issuer: string): IsAiMember {
  const client = new CognitoIdentityProviderClient({})
  const UserPoolId = userPoolIdOf(issuer)
  return async (username) => {
    try {
      const { Groups } = await client.send(
        new AdminListGroupsForUserCommand({ UserPoolId, Username: username }),
      )
      return groupsAllowAi((Groups ?? []).flatMap(({ GroupName }) => GroupName ?? []))
    } catch (error) {
      // A token outlives a deleted account by up to an hour (M2-10).
      if (error instanceof UserNotFoundException) return false
      throw error
    }
  }
}
