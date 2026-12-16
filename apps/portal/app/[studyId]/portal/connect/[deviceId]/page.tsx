"use server";
import { HealthKitPage } from '@/_ui/components/device_connect/appleHealth';
import { FitbitPage } from '@/_ui/components/device_connect/fitbit';
import { GoogleHealthPage } from '@/_ui/components/device_connect/googleHealth';
import { HuaweiPage } from '@/_ui/components/device_connect/huawei';
import { GarminPage } from '@/_ui/components/device_connect/garmin';
import { OuraPage } from '@/_ui/components/device_connect/oura';
import { ArmtPage } from '@/_ui/components/device_connect/radarArmt';
import { PrmtPage } from '@/_ui/components/device_connect/radarPrmt';
import { ConnectDeviceConfig } from '@/lib/study/protocol';
import StudyProtocolRepository from '@/lib/study/protocol/repository';
import { Box } from '@mui/material';
import { notFound } from 'next/navigation';

import type { JSX } from "react";

export default async function Page(props: { params: Promise<{ studyId: string, deviceId: string}> }) {
  const params = await props.params;

  const registry = new StudyProtocolRepository()
  const protocol = await registry.getStudyProtocol(params.studyId)
  const connectTask = protocol?.protocols.find(p => p.id === 'connect')
  const deviceConfig = (connectTask?.metadata.options.devices as ConnectDeviceConfig[] | undefined)
    ?.find(d => d.id === params.deviceId)

  if (!deviceConfig || deviceConfig.enabled === false) {
    return notFound()
  }

  var content: JSX.Element

  switch (params.deviceId) {
    case "fitbit":
      content = <FitbitPage studyId={params.studyId} guideUrl={deviceConfig?.guideUrl} videoUrl={deviceConfig?.videoUrl} />
      break
    case "google_health":
      content = <GoogleHealthPage studyId={params.studyId} guideUrl={deviceConfig?.guideUrl} videoUrl={deviceConfig?.videoUrl} />
      break
    case "huawei":
      content = <HuaweiPage studyId={params.studyId} guideUrl={deviceConfig?.guideUrl} videoUrl={deviceConfig?.videoUrl} />
      break
    case "apple_health":
      content = <HealthKitPage guideUrl={deviceConfig?.guideUrl} videoUrl={deviceConfig?.videoUrl} />
      break
    case "garmin":
      content = <GarminPage studyId={params.studyId} guideUrl={deviceConfig?.guideUrl} videoUrl={deviceConfig?.videoUrl} />
      break
    case "oura":
      content = <OuraPage studyId={params.studyId} guideUrl={deviceConfig?.guideUrl} videoUrl={deviceConfig?.videoUrl} />
      break
    case "radar_armt":
      content = <ArmtPage guideUrl={deviceConfig?.guideUrl} videoUrl={deviceConfig?.videoUrl} appStoreUrl={deviceConfig?.appStoreUrl} playStoreUrl={deviceConfig?.playStoreUrl} />
      break
    case "radar_prmt":
      content = <PrmtPage guideUrl={deviceConfig?.guideUrl} videoUrl={deviceConfig?.videoUrl} />
      break
    default:
      return notFound()
    }
  return (
    <main>
      <Box sx={{ flexGrow: 1, margin: {xs: 0, sm: 2}}} 
            style={{marginLeft: "min(4, calc(100vw - 100%))"}}
            display="flex"
            justifyContent="center"
            alignItems="center">
        {content}
      </Box>
    </main>
  )
}