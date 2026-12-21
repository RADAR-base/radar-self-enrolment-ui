"use client"
import { withBasePath } from "@radar/shared/util/links"
import { Button } from "@mui/material"
import { useState, useEffect } from "react"

interface LogoutProps {
  onLogout?: () => void
  label?: string
  fullWidth?: boolean
}

export function LogoutButton(props: LogoutProps) {
  const onLogout = props.onLogout ? props.onLogout : () => window.location.reload();

  const logout = async(): Promise<Response> => {
    const flowResponse = await fetch(withBasePath('/auth/api/ory/logout/browser'))
    if (flowResponse.ok) {
      const flowData = await flowResponse.json()
      const logoutResponse = await fetch(withBasePath('/auth/api/ory/logout?') + 
        new URLSearchParams({
          logout_token: flowData['logout_token']
        })
      )
      return logoutResponse
    } else {
      return flowResponse
    }

  }

  return <Button
    variant="outlined"
    size="large"
    fullWidth={props.fullWidth}
    onClick={() => {
      logout().then(
        (res) => {
          if (res.status==204) {
            onLogout()
          }
        }
      )
    }}
  >
    {props.label ?? 'Sign out'}
  </Button>
}