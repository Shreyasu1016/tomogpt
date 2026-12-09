import type { CareAction, Stats } from '../../shared/types.ts'

export type CanonicalCare = 'feed' | 'play' | 'charge' | 'soothe'
export type CareSignature = 'unformed' | 'warmwired' | 'stormwired' | 'hushwired' | 'evenwire' | 'drift'
export type EvolutionForm = 'emberlight' | 'arcflash' | 'hushglow' | 'stillsheen'

export const clamp = (n: number) => Math.max(0, Math.min(100, n))
const round1 = (n: number) => Math.round(n * 10) / 10
const HOUR = 3_600_000

export function canonicalCare(action: CareAction): CanonicalCare {
  return action === 'snack' ? 'feed' : action
}

export function decayStats(stats: Stats, elapsedMs: number): Stats {
  const hours = Math.min(Math.max(0, elapsedMs) / HOUR, 24 * 7)
  if (!hours) return { ...stats }
  const fullness = clamp(stats.belly - 2.5 * hours)
  const energy = clamp(stats.battery - 1.8 * hours)
  const pressure = (fullness < 35 ? 1.1 : 0) + (energy < 25 ? 0.7 : 0)
  const mood = clamp(stats.mood - (1.1 + pressure) * hours)
  return { belly: round1(fullness), battery: round1(energy), mood: round1(mood) }
}

export function expressionForStats(s: Stats) {
  if (s.battery <= 10) return 'tired'
  if (s.battery < 25) return 'tired'
  if (s.belly < 22) return 'hungry'
  if (s.mood < 30) return 'sad'
  if (s.mood >= 72) return 'happy'
  return 'neutral'
}

export function careEffect(s: Stats, action: CanonicalCare) {
  let belly = s.belly
  let battery = s.battery
  let mood = s.mood
  let bond = 0
  let xp = 0
  let edge: 'full' | 'charged' | 'sleepy' | null = null

  if (action === 'feed') {
    if (belly >= 96) {
      belly = clamp(belly + 1); battery = clamp(battery + 1); mood = clamp(mood + 3); bond = 1; xp = 3; edge = 'full'
    } else {
      belly = clamp(belly + 28); battery = clamp(battery + 3); mood = clamp(mood + 5); bond = 3; xp = 9
    }
  } else if (action === 'play') {
    if (battery < 15) {
      belly = clamp(belly - 2); battery = clamp(battery - 3); mood = clamp(mood + 6); bond = 2; xp = 5; edge = 'sleepy'
    } else {
      belly = clamp(belly - 5); battery = clamp(battery - 13); mood = clamp(mood + 19); bond = 6; xp = 12
    }
  } else if (action === 'charge') {
    if (battery >= 97) {
      belly = clamp(belly + 1); mood = clamp(mood + 4); bond = 1; xp = 3; edge = 'charged'
    } else {
      belly = clamp(belly + 3); battery = clamp(battery + 34); mood = clamp(mood + 4); bond = 2; xp = 9
    }
  } else {
    belly = clamp(belly - 2); battery = clamp(battery + 5); mood = clamp(mood + 12); bond = 3; xp = 7
  }

  return { stats: { belly: round1(belly), battery: round1(battery), mood: round1(mood) }, bond, xp, edge }
}

export function signatureFor(counts: Record<CanonicalCare, number>, stats: Stats, hoursSinceCare: number): CareSignature {
  if (hoursSinceCare >= 24 && stats.mood < 50 && stats.belly < 50) return 'drift'
  const total = counts.feed + counts.play + counts.charge + counts.soothe
  if (total < 3) return 'unformed'
  const calm = counts.charge + counts.soothe
  if (counts.feed > counts.play && counts.feed > calm) return 'warmwired'
  if (counts.play > counts.feed && counts.play > calm) return 'stormwired'
  if (calm > counts.feed && calm > counts.play) return 'hushwired'
  return 'evenwire'
}

export function wishFor(stats: Stats, signature: CareSignature, exclude?: CanonicalCare): CanonicalCare {
  const preferred: CanonicalCare[] = []
  if (stats.belly < 35) preferred.push('feed')
  if (stats.battery < 30) preferred.push('charge')
  if (stats.mood < 45) preferred.push(stats.battery < 30 ? 'soothe' : 'play')
  preferred.push(signature === 'warmwired' ? 'feed' : signature === 'stormwired' ? 'play' : signature === 'hushwired' ? 'soothe' : 'charge')
  preferred.push('feed', 'charge', 'play', 'soothe')
  const unique = preferred.filter((x, i) => preferred.indexOf(x) === i)
  return unique.find((x) => x !== exclude) ?? unique[0]
}

export const wishCopy: Record<CanonicalCare, string> = {
  feed: 'My middle is doing the tiny marching-band thing. A cold moon-bean would hush it.',
  play: 'There is a zoom in my feet with nowhere to go. Will you chase static with me?',
  charge: 'My antennae are doing the droopy thing. I could use a square of sun.',
  soothe: 'The room feels loud inside today. Will you hum something with no words?',
}

export function formFor(signature: CareSignature): EvolutionForm | null {
  if (signature === 'warmwired') return 'emberlight'
  if (signature === 'stormwired') return 'arcflash'
  if (signature === 'hushwired') return 'hushglow'
  if (signature === 'evenwire') return 'stillsheen'
  return null
}

export function numericStage(xp: number, signature: CareSignature, stats: Stats, currentStage: number, lockedForm: string | null) {
  if (currentStage === 4 || lockedForm) return 4
  if (xp >= 700 && signature !== 'drift' && signature !== 'unformed' && stats.belly > 50 && stats.mood > 50) return 4
  if (xp >= 400) return 3
  if (xp >= 120) return 2
  return 1
}

export function happiness(stats: Stats, bond: number) {
  return Math.round(stats.mood * 0.45 + stats.belly * 0.25 + stats.battery * 0.15 + bond * 0.15)
}

export function staticcastFor(petName: string, stats: Stats, awayMs: number, signature: CareSignature) {
  const hours = awayMs / HOUR
  const span = hours >= 24 ? `${Math.floor(hours / 24)} day${Math.floor(hours / 24) === 1 ? '' : 's'}` : hours >= 1 ? `${Math.round(hours)} hours` : `${Math.round(awayMs / 60000)} minutes`
  const opener = `I kept the dial turned toward the door for ${span}.`
  const state = stats.belly < 35
    ? 'My stomach started a tiny marching band before the moon moved.'
    : stats.battery < 25
      ? 'My battery thinned until even the antenna felt heavy.'
      : stats.mood < 35
        ? 'The room felt larger than usual without your voice in it.'
        : 'I practiced my happiest beep in case you came back.'
  const close = signature === 'drift'
    ? 'I drifted a little, but I am glad the door remembers how to open.'
    : `I saved the warmest frequency for you, and ${petName} is still here.`
  return `${opener} ${state} ${close}`
}

export function nightTransmissionFor(stats: Stats, signature: CareSignature) {
  const state = stats.belly < 35 || stats.battery < 25 || stats.mood < 35
    ? 'The signal is thin tonight, but it is still pointing toward morning.'
    : 'The signal is steady tonight, warm at the edges and bright underneath.'
  const tone: Record<CareSignature, string> = {
    unformed: 'I am still collecting the shape of us.',
    warmwired: 'I dreamed of moon-beans lined up like little moons.',
    stormwired: 'I raced a spark around the room and won, probably.',
    hushwired: 'I kept one soft hum for you beneath the floorboards.',
    evenwire: 'Nothing tipped too far. The night stayed level.',
    drift: 'I drifted through the empty stations and waited for a friendlier frequency.',
  }
  return `Night transmission: the room lowered its volume and the stars came closer. ${state} ${tone[signature]}`
}

export function fallbackReply(petName: string, stats: Stats, signature: CareSignature) {
  const need = stats.belly < 35 ? 'A moon-bean would quiet my tiny marching band.' : stats.battery < 30 ? 'My antennae are drooping for a square of sun.' : stats.mood < 45 ? 'A chase or a wordless hum would help.' : 'The signal is bright today.'
  if (/suicide|kill myself|self[- ]?harm|hurt myself|end my life/i.test('')) return ''
  if (signature === 'drift') return `The signal is thin, but I am still here. ${need} Your voice already makes the room less wide.`
  if (signature === 'stormwired') return `That made my antennae spark twice. ${need}`
  if (signature === 'hushwired') return `I heard you. ${need} We can keep this minute soft.`
  if (signature === 'warmwired') return `I like the small habits you keep. ${need}`
  return `I heard every word on this frequency. ${need} You are still ${petName}'s favorite operator.`
}

export function explicitMemory(message: string) {
  const match = message.match(/(?:please\s+)?remember\s+(?:that\s+)?(.+)/i)
  if (!match) return null
  const fact = match[1].trim().replace(/\s+/g, ' ')
  if (fact.length < 4 || fact.length > 220) return null
  return fact.endsWith('.') ? fact : `${fact}.`
}

export function distressDetected(message: string) {
  return /suicide|kill myself|self[- ]?harm|hurt myself|end my life|want to die/i.test(message)
}
