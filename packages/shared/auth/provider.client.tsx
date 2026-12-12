"use client"
import React, { createContext } from "react"

export interface Participant {
  userId?: string
  loggedIn: boolean
}

export const ParticipantContext = createContext<Participant>({
  userId: undefined,
  loggedIn: false,
})

export default function ParticipantProvider({
  participant,
  children,
}: {
  participant: Participant
  children: React.ReactNode
}) {
  return (
    <ParticipantContext.Provider value={participant}>
      {children}
    </ParticipantContext.Provider>
  )
}
