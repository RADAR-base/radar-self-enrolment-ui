"use client"
import { Alert, Box, IconButton, Button, CircularProgress, Container, Divider, List, ListItem, Stack, Typography, useMediaQuery, useTheme, Link } from "@mui/material"
import Grid from '@mui/material/Grid2';
import React, { useContext, useEffect, useState } from "react";
import { withBasePath } from "@radar/shared/util/links";
import { useRouter} from "next/navigation";
import { RadarCard } from "@radar/shared/ui/card";
import {QRCodeSVG} from 'qrcode.react'
import Image from 'next/image'
import { ProtocolContext } from "@/lib/study/protocol/provider.client";
import { offeredDeviceIds } from "@/lib/study/devices";
import { getAuthLink } from "@/lib/connect/armt/authLink";
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import { useMobilePlatform, MobileLoginButton, CollapsibleManualLogin } from "./mobileLogin";

const SCOPES = [
  'SOURCETYPE.READ',
  'PROJECT.READ',
  'SUBJECT.READ',
  'SUBJECT.UPDATE',
  'MEASUREMENT.CREATE',
  'offline_access'
]

const DEFAULT_APP_STORE_URL = 'https://apps.apple.com/us/app/radar-active-rmt/id1483953055?itscg=30200&itsct=apps_box_badge&mttnsubad=1483953055'
const DEFAULT_PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=org.phidatalab.radar_armt'

function AppStoreBadge({ url }: { url: string }) {
  return (
    <a href={url} target='_blank'>
      <Image
        src={withBasePath('/devices/apple_download_app.svg')}
        height={80}
        width={200}
        alt={"Download the RADAR App on the App Store"}
        style={{cursor: 'pointer'}}
      />
    </a>
  )
}

function PlayStoreBadge({ url }: { url: string }) {
  return (
    <a href={url} target='_blank'>
      <Image
        src={'/devices/playstore_download_app.webp'}
        height={80}
        width={200}
        alt={"Download the RADAR App on the Play Store"}
        style={{cursor: 'pointer'}}
      />
    </a>
  )
}

function DownloadAppStep({ platform, appStoreUrl, playStoreUrl }: { platform: 'ios' | 'android' | 'other', appStoreUrl: string, playStoreUrl?: string }) {
  const theme = useTheme()
  return (
    <React.Fragment>
      <Grid size={{xs: 12, sm: 5.5}} textAlign={'left'} >
        <Typography variant="body1" fontWeight={700}>
          If you're on a computer or tablet:
        </Typography>
        <List  sx={{listStyle: 'lower-alpha'}}>
          <ListItem sx={{display: 'list-item'}}>
            <Typography>On your phone, open the App Store or Play Store.</Typography>
          </ListItem>
          <ListItem sx={{display: 'list-item'}}>
            <Typography>Search for <Typography color='primary' fontWeight={700} component={'span'}>RADAR active RMT</Typography></Typography>
          </ListItem>
        </List>
        <Image
          src={'/radar/app_store_armt.png'}
          width={254}
          height={291}
          alt={"RADAR Active RMT app in app store"}
          style={{ borderRadius: 16, boxShadow: '0 4px 4px 0 rgba(0, 0, 0, 0.15)', alignSelf: 'center' }}
        />
      </Grid>
      <Grid size={{xs: 12, sm: 1}} >
        <Divider orientation={useMediaQuery(theme.breakpoints.down("sm")) ? "horizontal" : "vertical"}>OR</Divider>
      </Grid>
      <Grid size={{xs: 12, sm: 5.5}} textAlign={'left'}>
        <Typography variant="body1" fontWeight={700}>
          If you're on your phone:
        </Typography>
        <Typography>Tap below to download directly:</Typography>
        <Box display={'flex'} flexDirection={'column'} gap={2} alignItems={'flex-start'} paddingTop={1}>
          {platform !== 'android' && <AppStoreBadge url={appStoreUrl} />}
          {platform !== 'ios' && (
            playStoreUrl
              ? <PlayStoreBadge url={playStoreUrl} />
              : (platform === 'android' && <Typography fontStyle={'italic'}>Android app coming soon</Typography>)
          )}
        </Box>
      </Grid>
    </React.Fragment>
  )
}

function QRContent({armtAuthUrl}: {armtAuthUrl?: string}): React.ReactNode {
  return (<Box>
    <Typography variant="body1" fontWeight={700}>If you're on a computer or tablet</Typography>
    <Typography>When prompted, scan this QR code to log in:</Typography>
    <Box margin={'auto'} textAlign={'center'} padding={2}>
        <QRCodeSVG value={armtAuthUrl ?? ''} size={200} />
    </Box>
    </Box>
    )
}

function LoginInfoContent({studyId, studyName}: {studyId: string, studyName: string}): React.ReactNode {
return (<div>
          <Typography variant="body1" fontWeight={700}>If you're using your phone to view this page:</Typography>
            <Typography>Log in manually using:</Typography>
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
                <Typography>
                  Email address: the one you used for your {studyName} account.
                </Typography>
              </ListItem>
              <ListItem sx={{display: 'list-item'}}>
              <Typography>
                Password: the one you used for your {studyName} account.
                </Typography>
              </ListItem>
              <Typography fontStyle={'italic'}>Note: Use your study account email and password (the same as this portal).</Typography>
            </List>
        </div>)
}

function LoginStep({armtAuthUrl, isMobile, studyId, studyName}: {armtAuthUrl?: string, isMobile: boolean, studyId: string, studyName: string}): React.ReactNode {
  const theme = useTheme()
  const isSmallScreen = useMediaQuery(theme.breakpoints.down("sm"))
  if (isMobile) {
    return (
      <Grid size={12} textAlign={'left'}>
        <Typography variant="body1" fontWeight={700}>Tap below to log in directly:</Typography>
        <MobileLoginButton authUrl={armtAuthUrl} />
        <CollapsibleManualLogin>
          <LoginInfoContent studyId={studyId} studyName={studyName} />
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
        <LoginInfoContent studyId={studyId} studyName={studyName} />
      </Grid>
    </React.Fragment>
  )
}

function ArmtContent({armtAuthUrl, guideUrl, videoUrl, appStoreUrl, playStoreUrl}: {armtAuthUrl?: string, guideUrl?: string, videoUrl?: string, appStoreUrl?: string, playStoreUrl?: string}): React.ReactNode {
  const protocol = useContext(ProtocolContext);
  const { platform, isMobile } = useMobilePlatform()
  return (
    <React.Fragment>
      <Grid size={12} textAlign={'left'}>
        <Typography variant="h2">How to Connect with the RADAR aRMT App</Typography>
        <Typography>
          You can share data with us by downloading the RADAR aRMT app on your phone.
        </Typography>
        <Typography>
          The RADAR aRMT app lets you send us your wearable device and questionnaire data.
        </Typography>
        {offeredDeviceIds(protocol).includes('apple_health') && (
          <Alert severity="info" sx={{ my: 1 }}>
            On an iPhone, the app also sends your Apple Health data: logging in here connects Apple Health too.
          </Alert>
        )}
        <Typography variant="h3" padding={2} textAlign={'center'}>
          Before you start please read through all the steps below.
        </Typography>
        {(guideUrl || videoUrl) && (
          <Typography>
            {guideUrl && <>Read our <Link href={withBasePath(guideUrl)} target="_blank">Guide</Link>{videoUrl ? ' or view our ' : ''}</>}
            {videoUrl && <><Link href={withBasePath(videoUrl!)} target="_blank">Video</Link></>}
            {' for more detailed instructions on how to connect with the aRMT app.'}
          </Typography>
        )}
      </Grid>
      <Grid size={12} textAlign={'left'}>
        <Typography  variant="h3">
          Step 1: Download the App
        </Typography>
      </Grid>

      <DownloadAppStep platform={platform} appStoreUrl={appStoreUrl ?? DEFAULT_APP_STORE_URL} playStoreUrl={playStoreUrl ?? DEFAULT_PLAY_STORE_URL} />

      <Grid size={{ xs: 12, sm: 8 }} textAlign={'left'}>
        <Typography variant="h3">Step 2: Log into the app</Typography>
        <Typography variant="body1" fontWeight={700}>
          There are two ways to log into the app once it's installed
        </Typography>
      </Grid>
      <LoginStep armtAuthUrl={armtAuthUrl} isMobile={isMobile} studyId={protocol.studyId} studyName={protocol.name} />
      <Grid size={12} textAlign={'left'}>
        <Typography  variant="h3">
          Step 3
        </Typography>
        <Typography>After you've logged into the aRMT app and shared your data:</Typography>
        <List sx={{listStyle: 'disc'}}>
          <ListItem sx={{display: 'list-item'}}>
            <Typography>Return to this website</Typography>
          </ListItem>
          <ListItem sx={{display: 'list-item'}}>
            <Typography>Click the 'Mark as complete' button.</Typography>
          </ListItem>
          <ListItem sx={{display: 'list-item'}}>
            <Typography>You’ll then be asked if you want to connect another device.</Typography>
            <div>
            <List sx={{listStyle: 'circle'}}>
              <ListItem sx={{display: 'list-item'}}>
                <Typography>If not, just click 'Done'</Typography>
              </ListItem>
            </List>
            </div>
          </ListItem>
        </List>
        <Typography>If you have any questions, please find our contact details at the bottom of the page.</Typography>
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
                    router.push(withBasePath(`/${protocol.studyId}/portal/connect?success=radar_armt`))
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


interface ArmtPageProps {
  guideUrl?: string
  videoUrl?: string
  appStoreUrl?: string
  playStoreUrl?: string
}

export function ArmtPage({ guideUrl, videoUrl, appStoreUrl, playStoreUrl }: ArmtPageProps) {
  const [armtAuthUrl, setArmtAuthUrl] = useState<string | undefined>(undefined)
  const [error, setError] = useState(false)

  useEffect(() => {
    const authorize = async () => {
      try {
        const scopes = SCOPES.join(',')
        const res = await fetch(
          withBasePath(`/api/oauth/authorize?client=armt&scopes=${encodeURIComponent(scopes)}`),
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
              <ArmtContent armtAuthUrl={armtAuthUrl} guideUrl={guideUrl} videoUrl={videoUrl} appStoreUrl={appStoreUrl} playStoreUrl={playStoreUrl} />
            </Grid>
            <br />
          </Box>
        )}
      </Container>
    </RadarCard>
  </Container>
  )
}
