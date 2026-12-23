# AgentCore Memory

Amazon Bedrock AgentCore Memory stores conversation events and extracts long-term records an agent can recall later.

## What is AgentCore Memory?

A memory resource keeps two tiers of data:

- **Short-term events** — each turn of a conversation, scoped to an actor and a session
- **Long-term records** — facts, preferences, summaries or episodes that strategies extract from those events

Strategies decide what is extracted and where it is stored. A semantic strategy is enough to remember durable facts
about a user, such as a seat preference, across sessions.

The TypeScript SDK plugs AgentCore Memory into Strands as a `MemoryStore`. With one namespace, construct the store
directly:

```typescript
import { Agent, MemoryManager } from '@strands-agents/sdk'
import { AgentCoreMemoryStore } from 'bedrock-agentcore/memory/strands'

const store = new AgentCoreMemoryStore({
  memoryId,
  actorId,
  sessionId,
  namespace: '/users/{actorId}/facts',
  writable: true,
  extraction: true,
})

const agent = new Agent({ model, memoryManager: new MemoryManager({ stores: [store] }) })
```

For several namespaces, `createAgentCoreMemoryStores` builds one store per namespace and keeps a single writer:

```typescript
import { createAgentCoreMemoryStores } from 'bedrock-agentcore/memory/strands'

const stores = createAgentCoreMemoryStores({
  memoryId,
  actorId,
  sessionId,
  namespaces: [{ namespace: '/users/{actorId}/facts', writable: true }],
  extraction: true,
})
```

Query the same namespace template the memory was created with. The AgentCore CLI provisions semantic records under
`/users/{actorId}/facts`. `{sessionId}` namespaces stay per session, so cross-session recall needs an `{actorId}`-only
path.

`actorId` identifies the user. The runtime supplies `sessionId`; the sample reads `actorId` from the request and
defaults to `default`.

Extraction is asynchronous. `MemoryManager.flush()` waits for the conversation write, then the strategy extracts
records in the background.

## Samples

| Sample                | What it shows                                                                     |
| --------------------- | --------------------------------------------------------------------------------- |
| [strands](./strands/) | A Strands agent that remembers a user's seat preference across AgentCore sessions |

## How the Samples Run

Each sample is an agent on AgentCore Runtime, built with the [AgentCore CLI](https://github.com/aws/agentcore-cli).
`agentcore.json` declares the memory; `agentcore deploy` creates it and injects `MEMORY_<NAME>_ID` into the runtime.
Locally, `agentcore dev` reads that ID from `agentcore/.env.local` after the memory exists.
