import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm'

// Bounds the cold-start read so a slow SSM call fails instead of using up the function timeout.
const SSM_TIMEOUT_MS = 3000

const ssm = new SSMClient({})

export async function getParameter(name: string): Promise<string> {
  const { Parameter } = await ssm.send(
    new GetParameterCommand({ Name: name, WithDecryption: true }),
    { abortSignal: AbortSignal.timeout(SSM_TIMEOUT_MS) },
  )
  if (Parameter?.Value === undefined) {
    throw new Error(`SSM parameter ${name} has no value`)
  }
  return Parameter.Value
}
