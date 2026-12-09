import { GoogleGenAI, ThinkingLevel } from '@google/genai'
import { textPersona } from './persona.ts'
import { addMemory, logChat, promptFacts, type PetRow } from '../pet/store.ts'
import { distressDetected, explicitMemory, fallbackReply } from '../pet/tomo.ts'
import { sql } from '../db/client.ts'

export const CHAT_MODEL = process.env.AI_MODEL || process.env.CHAT_MODEL || 'gemini-3.8-flash'

let client: GoogleGenAI | null = null
export function genai(): GoogleGenAI {
  const apiKey = process.env.AI_API_KEY || process.env.GEMINI_API_KEY
  if (!apiKey) throw new Error('AI_API_KEY is not set')
  client ??= new GoogleGenAI({ apiKey, apiVersion: 'v1beta' })
  return client
}

/** Error text that is safe to log: never the raw object, which can carry the request URL with the key. */
export function safeErr(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e)
  return msg.replace(/key=[^&\s'"]+/gi, 'key=REDACTED').slice(0, 300)
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error('AI request timed out')), ms)
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}


async function openAICompatible(system: string, history: { role: 'user' | 'pet'; text: string }[], message: string) {
  const base = process.env.AI_BASE_URL?.replace(/\/$/, '')
  const key = process.env.AI_API_KEY
  if (!base || !key) return null
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 20_000)
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: process.env.AI_MODEL || CHAT_MODEL,
        max_tokens: 220,
        messages: [
          { role: 'system', content: system },
          ...history.map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text })),
          { role: 'user', content: message },
        ],
      }),
    })
    if (!res.ok) throw new Error(`AI provider returned ${res.status}`)
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] }
    return data.choices?.[0]?.message?.content?.trim() ?? ''
  } finally {
    clearTimeout(timer)
  }
}

function fallbackFor(petName: string, stats: { belly: number; battery: number; mood: number }, signature: string, message: string) {
  if (distressDetected(message)) {
    return 'I am only a small signal creature, but I am really glad you told me. Please reach out to a trusted person or local crisis or emergency support right now; you deserve real human care beside you.'
  }
  return fallbackReply(petName, stats, signature as never)
}

export async function chatWithPet(p: PetRow, message: string): Promise<{ reply: string; memoryAdded: boolean }> {
  const { view, trait, memories, history } = await promptFacts(p)
  let memoryAdded = false
  const explicit = explicitMemory(message)
  if (explicit) memoryAdded = !!(await addMemory(p.id, explicit))

  let reply = ''
  const fallback = fallbackFor(view.name, view.stats, view.careSignature ?? 'unformed', message)
  try {
    const contents = [
      ...history.map((m) => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.text }] })),
      { role: 'user', parts: [{ text: message }] },
    ]
    const system = textPersona(view, trait, memories)
    reply = (await openAICompatible(system, history, message)) ?? ''
    if (!reply) {
      const res = await withTimeout(
        genai().models.generateContent({
          model: CHAT_MODEL,
          contents,
          config: { systemInstruction: system, maxOutputTokens: 300, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
        }),
        20_000,
      )
      reply = (res.text ?? '').trim()
    }
  } catch {
    reply = ''
  }
  if (!reply) reply = memoryAdded ? `I folded that memory into the jar. ${fallback}` : fallback
  if (memoryAdded && !/memory|remember|jar|keep/i.test(reply)) reply = `I folded that memory into the jar. ${reply}`
  await logChat(p.id, 'user', message)
  await logChat(p.id, 'pet', reply)
  return { reply: reply.slice(0, 700), memoryAdded }
}

export async function chatCountToday(petId: number) {
  const [row] = await sql<{ n: number }[]>`
    select count(*)::int as n from chat_messages
    where pet_id = ${petId} and role = 'user' and created_at > now() - interval '24 hours'`
  return row?.n ?? 0
}
