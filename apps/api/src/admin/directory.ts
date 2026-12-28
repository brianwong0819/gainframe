import {
  AdminAddUserToGroupCommand,
  AdminRemoveUserFromGroupCommand,
  CognitoIdentityProviderClient,
  ListUsersCommand,
  type UserType,
} from '@aws-sdk/client-cognito-identity-provider'
import { AI_GROUP } from '@gainframe/shared'

import { userPoolIdOf } from '../account/identity.ts'
import { cognitoAiMembers } from '../ai/members.ts'

export interface DirectoryUser {
  // The `sub`, which the account's rows carry as `user_id`.
  id: string
  // Cognito's user name, which differs from `sub` for a Google-only user.
  username: string
  email: string | null
  joinedAt: string
}

export type Directory = ReturnType<typeof cognitoDirectory>

// A sign-up that never entered its code is not an account.
function directoryUser(user: UserType): DirectoryUser[] {
  const attribute = (name: string) => user.Attributes?.find(({ Name }) => Name === name)?.Value
  const id = attribute('sub')
  if (id === undefined || user.Username === undefined || user.UserCreateDate === undefined) {
    throw new Error('Cognito listed a user without sub, user name or creation date')
  }
  if (user.UserStatus === 'UNCONFIRMED') return []
  return [
    {
      id,
      username: user.Username,
      email: attribute('email') ?? null,
      joinedAt: user.UserCreateDate.toISOString(),
    },
  ]
}

// The app's user pool as the admin page reads and changes it. The function's
// role may do so on its own environment's pool only (infra/modules/admin).
export function cognitoDirectory(issuer: string) {
  const client = new CognitoIdentityProviderClient({})
  const UserPoolId = userPoolIdOf(issuer)
  return {
    listUsers: async (): Promise<DirectoryUser[]> => {
      const users: DirectoryUser[] = []
      let token: string | undefined
      do {
        const page = await client.send(
          new ListUsersCommand({ UserPoolId, Limit: 60, PaginationToken: token }),
        )
        users.push(...(page.Users ?? []).flatMap(directoryUser))
        token = page.PaginationToken
      } while (token !== undefined)
      return users
    },
    // `id` goes into the filter's text, so the route takes hex digits and dashes only.
    findUser: async (id: string): Promise<DirectoryUser | null> => {
      const page = await client.send(
        new ListUsersCommand({ UserPoolId, Limit: 1, Filter: `sub = "${id}"` }),
      )
      return (page.Users ?? []).flatMap(directoryUser)[0] ?? null
    },
    aiMembers: cognitoAiMembers(issuer),
    setAiAllowed: async (username: string, allowed: boolean): Promise<void> => {
      const input = { UserPoolId, Username: username, GroupName: AI_GROUP }
      await client.send(
        allowed
          ? new AdminAddUserToGroupCommand(input)
          : new AdminRemoveUserFromGroupCommand(input),
      )
    },
  }
}
