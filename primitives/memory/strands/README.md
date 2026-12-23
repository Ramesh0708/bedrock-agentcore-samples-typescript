# Long-term Memory (Strands)

A [Strands Agents](https://strandsagents.com/) agent on AgentCore Runtime that remembers facts about a user across
sessions with AgentCore Memory.

→ See the [parent README](../README.md) for how AgentCore Memory works.

## Prerequisites

- Node.js 22+
- AWS credentials with access to Amazon Bedrock and AgentCore
- The [AgentCore CLI](https://github.com/aws/agentcore-cli):

```bash
npm install -g @aws/agentcore
```

## Project Structure

```
strands/
├── app/agent/          # The agent: main.ts, package.json
└── agentcore/
    ├── agentcore.json  # Runtime and memory configuration read by the AgentCore CLI
    └── cdk/            # CDK app the CLI deploys
```

`agentcore.json` declares a memory named `agentMemory` with a semantic strategy. Deploying the project creates that
memory and injects its ID into the runtime as `MEMORY_AGENTMEMORY_ID`.

## The Agent

```typescript
const store = new AgentCoreMemoryStore({
  memoryId,
  actorId,
  sessionId,
  namespace: '/users/{actorId}/facts',
  writable: true,
  extraction: true,
  region,
})

const agent = new Agent({
  model: new BedrockModel({
    modelId: 'global.anthropic.claude-haiku-5-5',
    region,
    maxTokens: 8192,
  }),
  systemPrompt:
    'You are a travel assistant. Use what you remember about the user, including seat preferences, when you answer.',
  memoryManager: new MemoryManager({ stores: [store] }),
})
```

The store writes each turn to AgentCore Memory. A semantic strategy extracts facts such as "prefers window seats" into
`/users/{actorId}/facts`. A later session for the same actor recalls those facts. `flush()` at the end of the request
waits for the write; extraction still runs afterwards, so a fact may take a minute or two to become searchable.

The request may include `actorId`. When it is omitted, the sample uses `default`. Session IDs come from the runtime and
must be at least 33 characters.

→ [Full source](./app/agent/main.ts)

## Run Locally

AgentCore Memory is a managed AWS resource, so deploy once before running the agent locally:

```bash
npm install --prefix app/agent
npm install --prefix agentcore/cdk
agentcore deploy
agentcore status --json
```

Copy the `agentMemory` ID from the status output into `agentcore/.env.local`:

```bash
MEMORY_AGENTMEMORY_ID=<memory-id>
```

Then start the local server:

```bash
agentcore dev
```

The first run installs the agent's dependencies. In a second terminal, tell the agent a preference in one session:

```bash
agentcore invoke --runtime agent --local --session-id memory-session-prefer-seats-000000000001 \
  --payload '{"prompt": "I prefer window seats"}'
```

Wait a minute or two for extraction, then ask in a new session:

```bash
agentcore invoke --runtime agent --local --session-id memory-session-book-flight-000000000002 \
  --payload '{"prompt": "Book me a flight"}'
```

The second session has no conversation history, so a reply that mentions a window seat is coming from long-term memory.
If the preference is missing, wait and invoke the second session again.

Prefer a chat UI? `agentcore dev --mode browser` opens the Agent Inspector. Use a new session ID for the second prompt.

## Deploy

```bash
npm install --prefix app/agent
npm install --prefix agentcore/cdk
agentcore deploy
agentcore invoke --runtime agent --session-id memory-session-prefer-seats-000000000001 \
  --payload '{"prompt": "I prefer window seats"}'
```

Wait a minute or two for extraction, then start a new session:

```bash
agentcore invoke --runtime agent --session-id memory-session-book-flight-000000000002 \
  --payload '{"prompt": "Book me a flight"}'
```

`agentcore deploy` bundles `app/agent/main.ts`, creates the memory and the runtime, and grants the runtime permission to
read and write that memory. Each runtime session runs in its own microVM with its own agent.

## Clean Up

```bash
agentcore remove all --yes
agentcore deploy --yes
```

This deletes the deployed stack, including the memory. Run `git checkout -- agentcore` to restore the configuration and
deploy again.
