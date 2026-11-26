import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { setAuthTokenReader } from "@/services/api/authToken";
import type { AccountRole } from "@/types/domain";

export type Session = {
  token: string;
  expiresAt: number;
  personId: string;
  role: AccountRole;
  name: string;
  phone: string;
};

type SessionState = {
  hydrated: boolean;
  session: Session | null;
  /** vms://trip/{tripId} opened before sign-in. */
  pendingTripId: string | null;
  /** Trip this passenger joined with a cabin code. */
  joinedTripId: string | null;
  setSession: (session: Session) => void;
  clearSession: () => void;
  setPendingTripId: (tripId: string | null) => void;
  setJoinedTripId: (tripId: string | null) => void;
};

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      hydrated: false,
      session: null,
      pendingTripId: null,
      joinedTripId: null,
      setSession: (session) =>
        set((state) => ({
          session,
          joinedTripId: state.session?.personId === session.personId ? state.joinedTripId : null,
        })),
      clearSession: () => set({ session: null, joinedTripId: null }),
      setPendingTripId: (pendingTripId) => set({ pendingTripId }),
      setJoinedTripId: (joinedTripId) => set({ joinedTripId }),
    }),
    {
      name: "vms-session",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        session: state.session,
        pendingTripId: state.pendingTripId,
        joinedTripId: state.joinedTripId,
      }),
      onRehydrateStorage: () => () => {
        useSessionStore.setState({ hydrated: true });
      },
    },
  ),
);

setAuthTokenReader(() => useSessionStore.getState().session?.token ?? null);
