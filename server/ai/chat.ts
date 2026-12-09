import { GoogleGenAI, ThinkingLevel } from '@google/genai'
import { textPersona } from './persona.ts'
import { logChat, promptFacts, recentChat, type PetRow } from '../pet/store.ts'

export const CHAT_MODEL = process.env.CHAT_MODEL || 'gemini-3.8-flash'

let client: GoogleGenAI | null = null
export function genai(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) throw new Error('GEMINI_API_KEY is not set')
  client ??= new GoogleGenAI({ apiKey, apiVersion: 'v1beta' })
  return client
}

/** Error text that is safe to log: never the raw object, which can carry the request URL with the key. */
export function safeErr(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e)
  return msg.replace(/key=[^&\s'"]+/gi, 'key=REDACTED').slice(0, 300)
}

export async function chatWithPet(p: PetRow, message: string): Promise<string> {
  const { view, trait } = await promptFacts(p)
  const history = await recentChat(p.id, 10)
  const contents = [
    ...history.map((m) => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.text }] })),
    { role: 'user', parts: [{ text: message }] },
  ]
  const res = await genai().models.generateContent({
    model: CHAT_MODEL,
    contents,
    config: { systemInstruction: textPersona(view, trait), maxOutputTokens: 2048, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
  })
  const reply = (res.text ?? '').trim()
  if (!reply) throw new Error('Empty reply from model')
  await logChat(p.id, 'user', message)
  await logChat(p.id, 'pet', reply)
  return reply
}
