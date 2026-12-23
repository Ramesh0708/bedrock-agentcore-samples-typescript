# Web Search (Vercel AI SDK)

A [Vercel AI SDK](https://ai-sdk.dev/) agent on AgentCore Runtime that searches the web with AgentCore Web Search.

→ See the [parent README](../README.md) for how `WebSearchClient` and the Gateway work.

## Prerequisites

- Node.js 22+
- AWS credentials with access to Amazon Bedrock and AgentCore
- An AWS region that offers Web Search: `us-east-1`, `eu-west-1` or `ap-northeast-1`
- The [AgentCore CLI](https://github.com/aws/agentcore-cli):

```bash
npm install -g @aws/agentcore
```

## Project Structure

```
vercel-ai/
├── app/agent/          # The agent: main.ts, package.json
└── agentcore/
    ├── agentcore.json  # Runtime, Gateway and web search connector, read by the AgentCore CLI
    └── cdk/            # CDK app the CLI deploys
```

## The Agent

```typescript
const webSearch = tool({
  description:
    'Search the web through AgentCore Gateway. Returns titles, URLs, snippets and publication dates. Cite the sources you use.',
  inputSchema: z.object({
    query: z.string().max(200).describe('What to search for, 200 characters or fewer'),
    maxResults: z.number().int().min(1).max(25).optional().describe('How many results to return, 1 to 25'),
    // ...includeDomains, excludeDomains, publishedAfter, publishedBefore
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
```

`getWebSearchClient()` builds a `WebSearchClient` from `AGENTCORE_GATEWAY_WEB_SEARCH_ARN` or
`AGENTCORE_GATEWAY_WEB_SEARCH_URL`. `agentcore deploy` sets those on the runtime. `ToolLoopAgent` keeps no history,
so `messages` holds the conversation. Each `tool` event shows the query the agent searched.

→ [Full source](./app/agent/main.ts)

## Run Locally

The Gateway is an AWS resource, so deploy the sample first (see Deploy). Copy the Gateway URL and ARN from the stack
outputs into `agentcore/.env.local`:

```bash
AGENTCORE_GATEWAY_WEB_SEARCH_URL=<gateway-url>
AGENTCORE_GATEWAY_WEB_SEARCH_ARN=<gateway-arn>
```

Your local credentials need `bedrock-agentcore:InvokeGateway` on that Gateway. Then:

```bash
agentcore dev
```

The first run installs the agent's dependencies. In a second terminal:

```bash
agentcore invoke --runtime agent --local --payload '{"prompt": "What is the latest Node.js LTS release? Cite your sources."}'
```

The stream includes a `tool` event for the search, then `message` events for the answer.

Prefer a chat UI? `agentcore dev --mode browser` opens the Agent Inspector.

## Deploy

```bash
npm install --prefix app/agent
npm install --prefix agentcore/cdk
agentcore deploy
agentcore invoke --runtime agent --payload '{"prompt": "What is the latest Node.js LTS release? Cite your sources."}'
```

`agentcore deploy` creates the runtime, the Gateway and the web search connector. The runtime role can invoke the
Gateway; the Gateway's role can call Web Search.

## Clean Up

```bash
agentcore remove all --yes
agentcore deploy --yes
```

This deletes the deployed stack. Run `git checkout -- agentcore` to restore the configuration and deploy again.
