"use client"
import { Box, Container, Typography, Alert, AlertTitle } from "@mui/material"
import Grid from '@mui/material/Grid2';
import { ArmtMetadataInbuilt, ConnectDeviceConfirmation } from "@/lib/study/protocol";
import { usePathname, useSearchParams } from 'next/navigation'
import React, { useContext, useEffect, useState } from "react";
import { RadarDeviceCard } from "@/_ui/components/portal/deviceCard";
import { RadarCard } from "@radar/shared/ui/card";
import { MarkdownContainer } from "../components/base/markdown";
import { withBasePath } from "@radar/shared/util/links";
import { useRouter } from "next/navigation";
import NextButton from "@radar/shared/ui/nextButton";
import { DeviceConnectedBanner, GoogleHealthConnectedBanner } from "../components/device_connect/successBanner";
import { ProtocolContext } from "@/lib/study/protocol/provider.client";
import { connectedDeviceId, devicesConnectedWith, isConnected } from "@/lib/study/devices";


interface DevicePanelProps {
  deviceStatuses?: { [key: string]: boolean }
}

export function DevicesPanel(props: DevicePanelProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const deviceConnected = searchParams.get('success')
  const errorParam = searchParams.get('error')
  const [errorMsg, setErrorMsg] = useState<string | undefined>(undefined)
  const [device, setDevice] = useState<string | undefined>(deviceConnected ? connectedDeviceId(deviceConnected) : undefined)
  const pathname = usePathname()

  useEffect(() => {
    if (errorParam) {
      setErrorMsg(errorParam)
      if (deviceConnected) {
        setDevice(connectedDeviceId(deviceConnected))
      }
      router.replace(pathname)
      return
    }
    if (deviceConnected) {
      const deviceId = connectedDeviceId(deviceConnected)
      setDevice(deviceId)
      // e.g. logging in to the aRMT app connects Apple Health too
      markDevicesConnected(devicesConnectedWith(deviceId, devices.map((d) => d.id))).then(
        () => {
          router.replace(pathname)
        }
      )
    }
  }, [])

  async function markDevicesConnected(deviceIds: string[]) {
    const body = Object.fromEntries(deviceIds.map((id) => [id, true]))
    let resp = await fetch(
      withBasePath('/api/study/' + protocol.studyId + '/tasks/connect'),
      {
        method: 'PUT',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(body)
      }
    )
    return resp
  }

  async function onSubmit() {
    markDevicesConnected([]).then(
      () => {
        router.push(withBasePath('/' + protocol.studyId + '/portal'))
      }
    )
  }

  const protocol = useContext(ProtocolContext)
  const projectId = protocol.studyId
  const task = (protocol.protocols
    .find((p) => ((p.metadata.type == 'inbuilt') && (p.metadata.inbuiltId == 'connect')))
    ?.metadata as ArmtMetadataInbuilt)
  let devices = (task.options.devices as {id: string, title: string, logo_src: string, description: string, confirmation?: ConnectDeviceConfirmation, enabled?: boolean}[])
    .filter(d => d.enabled !== false)

  let deviceConnectedName: string = ""
  if (device) {
    deviceConnectedName = devices.find(d => d.id == device)?.title ?? device
  }
  const isGoogleHealth = (device ?? '').replace(/[_\s]/g, '').toLowerCase() == 'googlehealth'
  const confirmation = isGoogleHealth ? devices.find(d => d.id == 'google_health')?.confirmation : undefined

  const title: string = task.options.title ?? "Connect Your Device"
  const description: string = task.options.description ?? "Please click on the device below which you would like to connect"
  
  return (
    <Container maxWidth="lg" disableGutters>
    {errorMsg ? (
      <Box mb={2}>
        <Alert severity="error">
          <AlertTitle>Could not connect {deviceConnectedName || 'device'}</AlertTitle>
          {errorMsg}
        </Alert>
      </Box>
    ) : null}
    {(device != undefined && !errorMsg) ? (
      confirmation
        ? <GoogleHealthConnectedBanner confirmation={confirmation} onFinish={onSubmit} />
        : <DeviceConnectedBanner device={deviceConnectedName} onFinish={onSubmit} />
    ) : null}
    <Grid container spacing={2} gridAutoColumns={'3lf'} gridAutoFlow={"column"}>
      <Grid size={12}>
        <RadarCard>
          <Box display={'flex'} flexDirection={'column'}
              textAlign={'left'} alignContent={'flex-start'}
              alignItems={'flex-start'}
              padding={3}>
            <Typography variant="h2">{title}</Typography>
            <MarkdownContainer>{description}</MarkdownContainer>
            <Box display='flex' flexDirection='row' justifyContent={'space-between'} width={'100%'} paddingTop={2}>
              <NextButton href={`/${projectId}/portal`} variant='contained'>Back</NextButton>
            </Box>
          </Box>
        </RadarCard>
      </Grid>
      {devices.map((d, i) => {
        const status = isConnected(d.id, props.deviceStatuses) ? "done" as const : "todo" as const
        return  <Grid size={{xs: 12, sm: 6, md: 4}} key={'task.'+i}>
                  <RadarDeviceCard deviceId={d.id} title={d.title} description={d.description} status={status}/>
                </Grid>
      })
    }
    </Grid>
    </Container>)
}