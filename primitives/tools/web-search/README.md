# Web Search

Build agents that search the web with AgentCore Web Search, reached through an AgentCore Gateway connector target.

→ See the [parent README](../README.md) for how the tools samples run.

## Samples

| Sample                    | What it shows                                                      |
| ------------------------- | ------------------------------------------------------------------ |
| [strands](./strands/)     | A Strands agent that searches the web with `WebSearchClient`       |
| [vercel-ai](./vercel-ai/) | A Vercel AI SDK agent that searches the web with `WebSearchClient` |

## How It Works

```typescript
import { WebSearchClient } from 'bedrock-agentcore/web-search'

const gatewayArn = process.env['AGENTCORE_GATEWAY_WEB_SEARCH_ARN']
const client = new WebSearchClient({ gatewayArn, targetName: 'amazon-web-search' })

const response = await client.search('what shipped in Node.js 24', { maxResults: 5 })
```

`WebSearchClient` calls a Gateway that has a web search connector target, signs each request with IAM, and returns
plain results: `title`, `url`, `text` and `publishedDate`. `search()` also accepts `maxResults`, `includeDomains`,
`excludeDomains`, `publishedAfter` and `publishedBefore`. Domain and date filters need connector version 1.2.0 or later.

Each sample wraps `search()` as a `webSearch` tool. The agent uses the results to answer and cites the sources.

Web Search is offered in `us-east-1`, `eu-west-1` and `ap-northeast-1`. Deploy the sample in one of those regions.

## Gateway

The AgentCore CLI adds the Gateway and its connector to the project:

```bash
agentcore add gateway --name web-search --protocol-type MCP --authorizer-type AWS_IAM
agentcore add gateway-connector --gateway web-search --connector web-search --name amazon-web-search
```

`agentcore deploy` creates the Gateway, grants its service role `bedrock-agentcore:InvokeWebSearch`, grants the
runtime `bedrock-agentcore:InvokeGateway`, and sets `AGENTCORE_GATEWAY_WEB_SEARCH_URL` and
`AGENTCORE_GATEWAY_WEB_SEARCH_ARN` on the runtime. There is no web search API key.
