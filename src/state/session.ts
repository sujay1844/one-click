import { create } from 'zustand'
import { shakeHands, type Handshake } from '../engine/seal'

/** The secret agreed in one chapter is the one that seals the order in the next. */
export const useSession = create<{ handshake: Handshake | null; renew: () => Promise<void> }>((set) => ({
  handshake: null,
  renew: async () => set({ handshake: await shakeHands() }),
}))

void useSession.getState().renew()
