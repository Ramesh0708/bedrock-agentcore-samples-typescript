import { ToolLoopAgent, tool, type ModelMessage } from 'ai'
import { createAmazonBedrock } from '@ai-sdk/amazon-bedrock'
import { fromNodeProviderChain } from '@aws-sdk/credential-providers'
import { WebSearchClient, type WebSearchResult } from 'bedrock-agentcore/web-search'
import { BedrockAgentCoreApp } from 'bedrock-agentcore/runtime'
import { z } from 'zod'

const region = process.env['AWS_REGION'] ?? 'us-east-1'
const bedrock = createAmazonBedrock({ region, credentialProvider: fromNodeProviderChain() })
const targetName = 'amazon-web-search'

// Deploy injects the gateway ARN and URL. Locally, agentcore dev does not, so copy them into agentcore/.env.local
let webSearchClient: WebSearchClient | undefined

function getWebSearchClient(): WebSearchClient {
  if (webSearchClient) return webSearchClient

  const gatewayArn = process.env['AGENTCORE_GATEWAY_WEB_SEARCH_ARN']
  const gatewayUrl = process.env['AGENTCORE_GATEWAY_WEB_SEARCH_URL']
  if (gatewayArn) {
    webSearchClient = new WebSearchClient({ gatewayArn, targetName })
  } else if (gatewayUrl) {
    webSearchClient = new WebSearchClient({ region, gatewayEndpoint: gatewayUrl, targetName })
  } else {
    throw new Error(
      'Set AGENTCORE_GATEWAY_WEB_SEARCH_ARN or AGENTCORE_GATEWAY_WEB_SEARCH_URL. agentcore deploy sets them on the runtime; for agentcore dev, copy them into agentcore/.env.local.'
    )
  }
  return webSearchClient
}

const webSearch = tool({
  description:
    'Search the web through AgentCore Gateway. Returns titles, URLs, snippets and publication dates. Cite the sources you use.',
  inputSchema: z.object({
    query: z.string().max(200).describe('What to search for, 200 characters or fewer'),
    maxResults: z.number().int().min(1).max(25).optional().describe('How many results to return, 1 to 25'),
    includeDomains: z.array(z.string()).max(100).optional().describe('Restrict results to these domains'),
    excludeDomains: z.array(z.string()).max(100).optional().describe('Drop results from these domains'),
    publishedAfter: z.string().optional().describe('Earliest publication date, ISO-8601 UTC'),
    publishedBefore: z.string().optional().describe('Latest publication date, ISO-8601 UTC'),
  }),
  execute: async ({ query, ...options }): Promise<WebSearchResult[]> => {
    const response = await getWebSearchClient().search(query, options)
    return response.results
  },
})

const agent = new ToolLoopAgent({
  model: bedrock('global.anthropic.claude-haiku-5-5'),
  instructions:
    'You are a research assistant. Search the web for current information, then answer with the facts you found. Cite each source with its title and URL.',
  tools: { webSearch },
})

const messages: ModelMessage[] = []

const app = new BedrockAgentCoreApp({
  invocationHandler: {
    requestSchema: z.object({ prompt: z.string() }),
    process: async function* (request) {
      const userMessage: ModelMessage = { role: 'user', content: request.prompt }
      const stream = await agent.stream({ messages: [...messages, userMessage] })

      for await (const part of stream.fullStream) {
        if (part.type === 'tool-call') {
          yield { event: 'tool', data: { name: part.toolName, input: part.input } }
        }
        if (part.type === 'text-delta') {
          yield { event: 'message', data: { text: part.text } }
        }
      }
      // The turn joins the history only once it completes, so a failed or abandoned request leaves nothing behind
      messages.push(userMessage, ...(await stream.responseMessages))
    },
  },
})

app.run({ port: parseInt(process.env['PORT'] ?? '8080') })
