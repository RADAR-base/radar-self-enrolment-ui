"use client"
import { Box, IconButton, Button, CircularProgress, Container, Divider, List, ListItem, Stack, Typography, useMediaQuery, useTheme, Link } from "@mui/material"
import Grid from '@mui/material/Grid2';
import React, { useContext, useEffect, useState } from "react";
import { withBasePath } from "@radar/shared/util/links";
import { useRouter} from "next/navigation";
import { RadarCard } from "@radar/shared/ui/card";
import {QRCodeSVG} from 'qrcode.react'
import Image from 'next/image'
import { ProtocolContext } from "@/lib/study/protocol/provider.client";
import { getAuthLink } from "@/lib/connect/prmt/authLink";
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import NextLink from 'next/link'
import { useMobilePlatform, MobileLoginButton, CollapsibleManualLogin } from "./mobileLogin";

const SCOPES = [
  'SUBJECT.READ',
  'SUBJECT.UPDATE',
  'MEASUREMENT.CREATE',
  'offline_access'
]

function AppStoreDownloadModalContent() {
  const link = 'https://play.google.com/store/apps/details?id=org.radarcns.detail&hl=en_IN&pli=1'
  return (
    <React.Fragment>
      <a href={link} target='_blank'>
        <Image
          src={'/devices/playstore_download_app.webp'}
          height={80}
          width={200}
          alt={"Download the RADAR Passive RMT App on the App Store"}
          style={{cursor: 'pointer'}}
        />
    </a>
    </React.Fragment>
  )
}

function QRContent({armtAuthUrl}: {armtAuthUrl?: string}): React.ReactNode {
  return (
    <Box display={'flex'} flexDirection={'column'} gap={2}>
      <Typography variant="body1">1] If you arrived at the website on your computer or tablet <Typography color="primary" component={'span'} fontWeight={700}>scan this QR code</Typography> when prompted.</Typography>
      <Box margin={'auto'} textAlign={'center'}>
          <QRCodeSVG value={armtAuthUrl ?? ''} size={200} />
      </Box>
      <Typography variant="body1" fontStyle={'italic'}>To use the QR code you must be looking at it on a computer screen/iPad, scan the code using your phone.</Typography>
    </Box>
  )
}

function ManualCredentialsList({studyId, studyName}: {studyId: string, studyName: string}): React.ReactNode {
  return (
    <List sx={{listStyle: 'lower-roman'}}>
      <ListItem sx={{display: 'list-item'}}>
        <Typography>
          Study name:
          <Typography color="primary" component={'span'} fontWeight={700} letterSpacing={2}>
            {" " + studyId}
          </Typography>
          <IconButton onClick={() =>navigator.clipboard.writeText(studyId)}
            color='primary'
            >
            <ContentCopyIcon />
          </IconButton>
        </Typography>
      </ListItem>
      <ListItem sx={{display: 'list-item'}}>
        <Typography>The
            <Typography color="primary" component={'span'} fontWeight={700}> email address </Typography>
            you used to set up your {studyName} study account.
          </Typography>
      </ListItem>
      <ListItem sx={{display: 'list-item'}}>
      <Typography>The
          <Typography color="primary" component={'span'} fontWeight={700}> password </Typography>
          you used to set up your {studyName} study account.
        </Typography>
      </ListItem>
    </List>
  )
}

function LoginStep({armtAuthUrl, isAndroid, studyId, studyName}: {armtAuthUrl?: string, isAndroid: boolean, studyId: string, studyName: string}): React.ReactNode {
  const theme = useTheme()
  const isSmallScreen = useMediaQuery(theme.breakpoints.down("sm"))
  if (isAndroid) {
    return (
      <Grid size={12} textAlign={'left'}>
        <Typography variant="body1">Tap below to open the pRMT app and enrol directly:</Typography>
        <MobileLoginButton authUrl={armtAuthUrl} />
        <CollapsibleManualLogin toggleLabel="Having trouble? Show manual enrolment details">
          <ManualCredentialsList studyId={studyId} studyName={studyName} />
        </CollapsibleManualLogin>
      </Grid>
    )
  }
  return (
    <React.Fragment>
      <Grid size={{xs: 12, sm: 5.5}} textAlign={'left'} >
        <QRContent armtAuthUrl={armtAuthUrl ?? ""} />
      </Grid>
      <Grid size={{xs: 12, sm: 1}} >
        <Divider orientation={isSmallScreen ? "horizontal" : "vertical"}>OR</Divider>
      </Grid>
      <Grid size={{xs: 12, sm: 5.5}} textAlign={'left'}>
        <div>
          <Typography variant="body1">2] If you are enrolling manually, use the following details:</Typography>
          <ManualCredentialsList studyId={studyId} studyName={studyName} />
        </div>
      </Grid>
    </React.Fragment>
  )
}

function PrmtContent({armtAuthUrl, guideUrl, videoUrl}: {armtAuthUrl?: string, guideUrl?: string, videoUrl?: string}): React.ReactNode {
  const protocol = useContext(ProtocolContext);
  const { platform } = useMobilePlatform()

  return (
    <React.Fragment>
      <Grid size={12} textAlign={'left'}>
        <Typography variant="h2">Connect your Android phone</Typography>
        <Typography>
          Please read the three steps before you connect the RADAR Passive RMT app to your study.
        </Typography>
        <Typography>
          Learn more about pRMT in the official documentation: <Link component={NextLink} href={'https://www.radar-base.org/docs/prmt/'} target="_blank">pRMT (Passive App)</Link>.
        </Typography>
        {(guideUrl || videoUrl) && (
          <Typography>
            {guideUrl && <>Read our <Link href={withBasePath(guideUrl)} target="_blank">Guide</Link>{videoUrl ? ' or view our ' : ''}</>}
            {videoUrl && <><Link href={withBasePath(videoUrl!)} target="_blank">Video</Link></>}
            {' for more detailed instructions on how to connect with the pRMT app.'}
          </Typography>
        )}
      </Grid>
      <Grid size={12} textAlign={'left'}>
        <Typography variant="h3">
          Connect your Android phone
        </Typography>
        <Typography variant="body1">
          You can take part with any compatible Android phone. To allow us to collect phone sensor data, you will need to install the 
          study app on your phone and enrol using a QR code.
          <strong> Please read step 1 and 2 before you start.</strong>
        </Typography>
      </Grid>
      <Grid size={12} textAlign={'left'}>
      <Typography variant="h3">Step 1: About the study app</Typography>
        <Typography  variant="body1">
          The study app is called <Typography fontWeight={700} color="primary" display={'inline'} component={'span'}>RADAR Passive RMT</Typography>.
          <br />
          To download the study app, <strong>you will need your Android phone.</strong>
        </Typography>
      </Grid>
      <Grid size={{ xs: 12, sm: 8 }} textAlign={'left'}>
        <Typography variant="h3">Step 2: Enrol in the app</Typography>
      </Grid>
      <LoginStep armtAuthUrl={armtAuthUrl} isAndroid={platform === 'android'} studyId={protocol.studyId} studyName={protocol.name} />
      <Grid size={12} textAlign={'left'}>
        <Typography  variant="h3">
          Step 3: Install the app 
        </Typography>
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }} textAlign={'left'}>
        <Typography variant="body1">
          If you arrived at the website on your computer or tablet – take 
          your phone and search on the Play Store for the study 
          app <Typography color='primary' fontWeight={700} component={'span'}>RADAR Passive RMT</Typography>
        </Typography>
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }} alignContent={'center'}>
        <Image
          src={'/radar/playstore_prmt.png'}
          width={254}
          height={291}
          alt={"RADAR Passive RMT app in Play Store"}
          style={{ borderRadius: 16, boxShadow: '0 4px 4px 0 rgba(0, 0, 0, 0.15)', alignSelf: 'center' }}
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }} textAlign={'left'}>
        <Typography variant="body1">
          If you arrived at the website on your Android device, click on:
        </Typography>
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }} alignContent={'center'}>
        <AppStoreDownloadModalContent />
      </Grid>
      <Grid size={12}>
        <SubmitButton disabled={armtAuthUrl == undefined} />
      </Grid>
    </React.Fragment>
)}

interface SubmitButtonProps {
  disabled?: boolean
}

function SubmitButton(props: SubmitButtonProps) {
  const router = useRouter();
  const protocol = useContext(ProtocolContext);
  return  <Button color="primary" variant="contained" 
                  disabled={props.disabled}
                  onClick={() => {
                    router.push(withBasePath(`/${protocol.studyId}/portal/connect?success=apple_health`))
                  }}
                  >
            Mark as Complete
          </Button>
}


function createShortToken(token: any) {
  if (token?.access_token && token?.expires_in) {
    token['iat'] =  Math.floor(Date.now() / 1000)
    const shortToken = { 
      iat: token.iat, 
      expires_in: token.expires_in, 
      refresh_token: token.refresh_token, 
      scope: token.scope, 
      token_type: token.token_type 
    }
    return shortToken
  }
}


interface PrmtPageProps {
  guideUrl?: string
  videoUrl?: string
}

export function PrmtPage({ guideUrl, videoUrl }: PrmtPageProps) {
  const [armtAuthUrl, setArmtAuthUrl] = useState<string | undefined>(undefined)
  const [error, setError] = useState(false)

  useEffect(() => {
    const authorize = async () => {
      try {
        const scopes = SCOPES.join(',')
        const res = await fetch(
          withBasePath(`/api/oauth/authorize?client=prmt&scopes=${encodeURIComponent(scopes)}`),
          { method: 'POST' }
        )
        if (!res.ok) throw new Error('Authorization failed')
        const token = await res.json()
        const url = await getAuthLink(createShortToken(token))
        setArmtAuthUrl(url)
      } catch {
        setError(true)
      }
    }
    authorize()
  }, [])

  return (
  <Container maxWidth="lg" disableGutters >
    <RadarCard>
      <Container sx={{ pl: 4, pr: 4}}>
        {error ? (
          <Typography m={4}>There was a problem connecting to RADAR-base. Please try again later.</Typography>
        ) : armtAuthUrl == undefined ? (
          <Box sx={{ alignSelf: 'center', margin: 'auto', pt: 16, pb: 16 }}>
            <Stack alignContent='center' alignItems='center' justifyContent='center' textAlign='center' gap={2}>
              <CircularProgress />
              <Typography>Authenticating with RADAR-base</Typography>
            </Stack>
          </Box>
        ) : (
          <Box display={'inline'} gap={2} aria-live="polite" paddingLeft={4}>
            <Grid container spacing={2} gap={2} rowGap={4}>
              <PrmtContent armtAuthUrl={armtAuthUrl} guideUrl={guideUrl} videoUrl={videoUrl} />
            </Grid>
            <br />
          </Box>
        )}
      </Container>
    </RadarCard>
  </Container>
  )
}