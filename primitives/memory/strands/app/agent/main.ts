import { Agent, BedrockModel, MemoryManager } from '@strands-agents/sdk'
import { AgentCoreMemoryStore } from 'bedrock-agentcore/memory/strands'
import { BedrockAgentCoreApp } from 'bedrock-agentcore/runtime'
import { z } from 'zod'

const region = process.env['AWS_REGION'] ?? 'us-east-1'
// `agentcore deploy` injects MEMORY_AGENTMEMORY_ID. For `agentcore dev`, set it in agentcore/.env.local.
const memoryId = process.env['MEMORY_AGENTMEMORY_ID']

// One agent per (actor, session): a new session starts with an empty conversation, so recall has to come from memory
const agentsBySession = new Map<string, Agent>()

function getAgent(sessionId: string, actorId: string): Agent {
  const cacheKey = `${actorId}:${sessionId}`
  let agent = agentsBySession.get(cacheKey)
  if (!agent) {
    if (!memoryId) {
      throw new Error('MEMORY_AGENTMEMORY_ID is not set')
    }
    const store = new AgentCoreMemoryStore({
      memoryId,
      actorId,
      sessionId,
      namespace: '/users/{actorId}/facts',
      writable: true,
      extraction: true,
      region,
    })
    agent = new Agent({
      model: new BedrockModel({
        modelId: 'global.anthropic.claude-haiku-5-5',
        region,
        maxTokens: 8192,
      }),
      systemPrompt:
        'You are a travel assistant. Use what you remember about the user, including seat preferences, when you answer.',
      memoryManager: new MemoryManager({ stores: [store] }),
    })
    agentsBySession.set(cacheKey, agent)
  }
  return agent
}

const app = new BedrockAgentCoreApp({
  invocationHandler: {
    requestSchema: z.object({
      prompt: z.string(),
      actorId: z.string().min(1).default('default'),
    }),
    process: async function* (request, context) {
      if (!memoryId) {
        yield {
          event: 'error',
          data: {
            error:
              'MEMORY_AGENTMEMORY_ID is not set. Deploy the sample, then put the memory ID in agentcore/.env.local.',
          },
        }
        return
      }

      const agent = getAgent(context.sessionId, request.actorId)
      try {
        for await (const event of agent.stream(request.prompt)) {
          if (event.type === 'beforeToolCallEvent') {
            yield { event: 'tool', data: { name: event.toolUse.name, input: event.toolUse.input } }
          }
          if (
            event.type === 'modelStreamUpdateEvent' &&
            event.event.type === 'modelContentBlockDeltaEvent' &&
            event.event.delta.type === 'textDelta'
          ) {
            yield { event: 'message', data: { text: event.event.delta.text } }
          }
        }
      } finally {
        // flush() waits for in-flight createEvent writes; extraction into long-term records still happens afterwards
        await agent.memoryManager?.flush()
      }
    },
  },
})

app.run({ port: parseInt(process.env['PORT'] ?? '8080') })
